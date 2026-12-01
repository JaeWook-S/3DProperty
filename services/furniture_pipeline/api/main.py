"""Single-GPU upload API. Uploads queue up and one worker runs them in order; no database."""
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import io
import json
import logging
import os
from pathlib import Path
import re
import shutil
import uuid

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError, features
from starlette.responses import FileResponse, JSONResponse

from services.furniture_pipeline.api.jobs import JobQueue, QueueFull
from services.furniture_pipeline.config import MAX_UPLOAD_BYTES, Settings
from services.furniture_pipeline.pipeline.run_measurement import measure_from_text, run_measurement, stop_active_workers
from services.furniture_pipeline.pipeline.build_assets import ASSET_ID, build_assets

LOG = logging.getLogger("uvicorn.error")
FORMATS = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}
MEDIA_TYPES = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
# AVIF is read here (Pillow 11.3+) and kept as an upright JPEG, so SAM3, MoGe-3, SuperMat
# and GPT, which take JPG/PNG/WebP, never see an AVIF file.
CONVERTED = {"AVIF": "JPEG"}
UNSUPPORTED = "JPG, PNG, WebP, AVIF 이미지만 사용할 수 있습니다."
AVIF_UNREADABLE = "서버가 AVIF를 읽을 수 없어요(Pillow 11.3 이상 필요). JPG, PNG, WebP로 올려 주세요."
MAX_DIMENSIONS_TEXT = 2000
INTERRUPTED = "서버가 다시 시작돼 처리가 중단됐어요. 다시 등록해 주세요."
FAILED_LISTED_FOR = timedelta(hours=24)


def looks_like_avif(data):
    """An ISO-BMFF file whose ftyp box names an AVIF brand (avif still image, avis sequence)."""
    if bytes(data[4:8]) != b"ftyp":
        return False
    brands = bytes(data[8:min(int.from_bytes(data[:4], "big"), 64)])
    return b"avif" in brands or b"avis" in brands


def inspect_image(data):
    if looks_like_avif(data) and not features.check("avif"):
        LOG.warning("AVIF upload refused: this Pillow cannot read AVIF; reinstall requirements/api.txt")
        raise HTTPException(415, AVIF_UNREADABLE)
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.format not in FORMATS and image.format not in CONVERTED:
                raise HTTPException(415, UNSUPPORTED)
            if image.width * image.height > 24_000_000:
                raise HTTPException(413, "이미지 해상도는 2400만 픽셀 이하로 선택해 주세요.")
            info = {"format": image.format, "size_wh": list(image.size)}
            image.verify()
        # verify() checks structure; load() additionally verifies the pixels.
        with Image.open(io.BytesIO(data)) as image:
            image.load()
        return info
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as error:
        raise HTTPException(415, "이미지 내용을 읽지 못했습니다.") from error


def stored_upload(data, image_format):
    """(bytes, suffix) to keep as upload.*: AVIF becomes an upright RGB JPEG, the rest stay as sent."""
    if image_format not in CONVERTED:
        return bytes(data), FORMATS[image_format]
    with Image.open(io.BytesIO(data)) as image:
        upright = ImageOps.exif_transpose(image).convert("RGB")  # what the pipeline would do on reading it
    output = io.BytesIO()
    upright.save(output, format=CONVERTED[image_format], quality=95)
    return output.getvalue(), FORMATS[CONVERTED[image_format]]


def write_job(directory, payload):
    temporary = directory / "job.json.tmp"
    temporary.write_text(json.dumps(payload, ensure_ascii=False, allow_nan=False), encoding="utf-8")
    temporary.replace(directory / "job.json")


def created_at(job, path):
    """When the job was registered; jobs written before created_at existed use the file time."""
    try:
        return datetime.fromisoformat(job["created_at"])
    except (KeyError, TypeError, ValueError):
        return datetime.fromtimestamp(path.stat().st_mtime, timezone.utc)


def create_app(settings=None, runner=None, asset_builder=None, queue_limit=20, text_runner=None):
    settings = settings or Settings.from_env()
    runner = runner or run_measurement
    text_runner = text_runner or measure_from_text
    asset_builder = asset_builder or build_assets

    def execute(job, directory, image):
        def progress(stage):
            job.update(status="running", stage=stage)
            write_job(directory, job)
            LOG.info("[measurement %s] stage=%s", job["job_id"], stage)
        try:
            progress("preprocessing")
            text = job.get("input", {}).get("dimensions_text")
            if job.get("mode") == "dimensions_text" and text:  # typed dimensions: no SAM3 or MoGe-3
                result = text_runner(settings, image, directory, text, progress=progress)
            else:
                result = runner(settings, image, directory, progress=progress)
            if settings.generate_3d:
                try:
                    result["generation"] = asset_builder(settings, image, directory, result, progress=progress,
                                                         source_filename=job.get("input", {}).get("filename"))
                except Exception as error:
                    LOG.exception("[generation %s] failed; measurement preserved", job["job_id"])
                    provider = os.getenv("PIPELINE_CODE_PROVIDER", "stub").strip()
                    result["generation"] = {"status": "failed", "provider": "stub-no-api" if provider == "stub" else provider,
                        "assets": [], "errors": [], "message": str(error)}
            (directory / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
            job.update(status="completed", stage="completed", result=result)
        except Exception as error:
            LOG.exception("[measurement %s] failed", job["job_id"])
            job.update(status="failed", stage="failed", error=str(error))
        finally:
            write_job(directory, job)

    queue = JobQueue(execute, queue_limit)
    # Jobs record the server process that took them: queued/running jobs of an earlier process were
    # cut off by a restart. (Asking the queue instead would misreport a job finishing right now.)
    boot = uuid.uuid4().hex

    @asynccontextmanager
    async def lifespan(app):
        yield
        queue.stop()
        stop_active_workers()

    app = FastAPI(title="3DProperty furniture measurement", version="0.2.0", lifespan=lifespan)
    app.state.queue = queue
    app.state.boot = boot
    app.add_middleware(CORSMiddleware, allow_origins=list(settings.cors_origins), allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

    @app.middleware("http")
    async def limit_body(request, call_next):
        if request.method == "POST":
            try:
                length = int(request.headers.get("content-length", "0"))
            except ValueError:
                return JSONResponse({"detail": "Invalid Content-Length"}, status_code=400)
            if length > MAX_UPLOAD_BYTES + 65536:
                return JSONResponse({"detail": "이미지는 20MB 이하로 선택해 주세요."}, status_code=413)
        return await call_next(request)

    @app.get("/health")
    def health():
        missing = settings.missing_environments()
        return {"status": "ok", "ready": not missing, "busy": queue.running is not None, "queued": queue.waiting,
            "missing_environments": missing, "generate_3d": settings.generate_3d, "supermat_enabled": settings.supermat_enabled,
            "blender_ready": settings.blender_executable.is_file() and os.access(settings.blender_executable, os.X_OK)}

    def job_directory(job_id):
        if not re.fullmatch(r"[a-f0-9]{32}", job_id) or not (settings.runtime_dir / job_id / "job.json").is_file():
            raise HTTPException(404, "작업을 찾을 수 없습니다.")
        return settings.runtime_dir / job_id

    def current(job):
        """A queued or running job from an earlier server process was cut off by a restart."""
        if job.get("status") in {"accepted", "queued", "running"} and job.get("boot") != boot:
            return {**job, "status": "failed", "stage": "failed", "error": INTERRUPTED}
        return job

    @app.post("/api/furniture/measure", status_code=202)
    async def upload(image: UploadFile = File(...), dimensions_text: str | None = Form(None)):
        directory = None
        try:
            text = (dimensions_text or "").replace("\r\n", "\n").replace("\r", "\n").strip()
            if len(text) > MAX_DIMENSIONS_TEXT:
                raise HTTPException(400, f"치수는 {MAX_DIMENSIONS_TEXT:,}자 이하로 입력해 주세요.")
            if missing := settings.missing_environments():
                raise HTTPException(503, "서버 모델 환경 설치가 필요합니다: " + ", ".join(missing))
            data = bytearray()
            while chunk := await image.read(1024 * 1024):
                data.extend(chunk)
                if len(data) > MAX_UPLOAD_BYTES:
                    raise HTTPException(413, "이미지는 20MB 이하로 선택해 주세요.")
            if not data:
                raise HTTPException(400, "빈 이미지 파일입니다.")
            info = await asyncio.to_thread(inspect_image, data)
            stored, suffix = await asyncio.to_thread(stored_upload, data, info["format"])
            if info["format"] in CONVERTED:
                info["stored_as"] = CONVERTED[info["format"]]
            job_id = uuid.uuid4().hex
            directory = settings.runtime_dir / job_id
            directory.mkdir(parents=True, exist_ok=False)
            # Never use a client-supplied name as a filesystem path.
            target = directory / ("upload" + suffix)
            target.write_bytes(stored)
            job = {"job_id": job_id, "status": "queued", "stage": "queued", "mode": "dimensions_text" if text else "measure", "boot": boot,
                "created_at": datetime.now(timezone.utc).isoformat(), "input": {
                "filename": Path((image.filename or "image").replace("\\", "/")).name,
                "mime_type": image.content_type, "bytes": len(data), **info, **({"dimensions_text": text} if text else {}),
            }}
            write_job(directory, job)
            try:
                position = queue.submit(job, directory, target)
            except QueueFull:
                raise HTTPException(429, "처리할 가구가 많아요. 잠시 뒤 다시 등록해 주세요.") from None
            LOG.info("[upload %s] %s", job_id, json.dumps(job["input"], ensure_ascii=False))
            directory = None  # The queue now owns the job folder.
            return {**job, "status_url": f"/api/furniture/jobs/{job_id}", "position": position}
        finally:
            await image.close()
            if directory is not None:
                shutil.rmtree(directory)

    def listed_job(job, path, now):
        """(registered, list entry) for a job the list shows, else None."""
        job = current(job)
        registered = created_at(job, path)
        generation = job.get("result", {}).get("generation", {})
        if job.get("dismissed") or (job["status"] == "completed" and generation.get("assets")):
            return None
        status, error = job["status"], job.get("error")
        if status == "completed":  # finished without a furniture model
            status, error = "failed", generation.get("message") or "가구 3D를 만들지 못했어요."
        if status == "failed" and now - registered > FAILED_LISTED_FOR:
            return None
        return (registered, {"job_id": job["job_id"], "status": status, "stage": job.get("stage"),
            "mode": job.get("mode", "measure"), "position": queue.position(job["job_id"]),
            "filename": job.get("input", {}).get("filename"), "created_at": registered.isoformat(), "error": error,
            "image_url": f"/api/furniture/jobs/{job['job_id']}/image"})

    @app.get("/api/furniture/jobs")
    def list_jobs():
        """Jobs still waiting or running, then failures of the last day nobody dismissed; oldest first."""
        listed, now = [], datetime.now(timezone.utc)
        for path in settings.runtime_dir.glob("*/job.json"):
            name = path.parent.name
            if not re.fullmatch(r"[a-f0-9]{32}", name):
                continue
            try:
                # Records untouched for a day are finished or interrupted: never listed, so not read.
                if queue.position(name) is None and now - datetime.fromtimestamp(path.stat().st_mtime, timezone.utc) > FAILED_LISTED_FOR:
                    continue
                entry = listed_job(json.loads(path.read_text(encoding="utf-8")), path, now)
            except (OSError, ValueError, KeyError, TypeError, AttributeError):
                continue  # one unreadable record never hides the others
            if entry:
                listed.append(entry)
        return {"jobs": [entry for _, entry in sorted(listed, key=lambda item: item[0])]}

    @app.get("/api/furniture/jobs/{job_id}")
    def job_status(job_id: str):
        # Saved results remain readable after restart. Unfinished work cannot resume.
        return current(json.loads((job_directory(job_id) / "job.json").read_text(encoding="utf-8")))

    @app.get("/api/furniture/jobs/{job_id}/image")
    def job_image(job_id: str):
        upload = next(job_directory(job_id).glob("upload.*"), None)
        if upload is None or upload.suffix not in MEDIA_TYPES:
            raise HTTPException(404, "등록한 사진이 없습니다.")
        return FileResponse(upload, media_type=MEDIA_TYPES[upload.suffix], headers={"Cache-Control": "private, max-age=86400"})

    @app.post("/api/furniture/jobs/{job_id}/dismiss")
    def dismiss_job(job_id: str):
        directory = job_directory(job_id)
        job = json.loads((directory / "job.json").read_text(encoding="utf-8"))
        if current(job)["status"] in {"queued", "running"}:
            raise HTTPException(409, "처리 중인 가구는 지울 수 없어요.")
        job["dismissed"] = True
        write_job(directory, job)
        return {"ok": True}

    def published_asset(asset_id):
        match = ASSET_ID.fullmatch(asset_id)
        if not match:
            raise HTTPException(404, "가구 모델을 찾을 수 없습니다.")
        directory = settings.runtime_dir / match[1]
        try:
            job = json.loads((directory / "job.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            raise HTTPException(404, "가구 모델을 찾을 수 없습니다.")
        assets = job.get("result", {}).get("generation", {}).get("assets", [])
        if job.get("status") != "completed" or not any(asset.get("asset_id") == asset_id for asset in assets):
            raise HTTPException(404, "생성이 완료된 가구 모델이 아닙니다.")
        return directory / "assets" / match[2]

    @app.get("/api/furniture/assets")
    def list_assets():
        assets = []
        # Job records are the catalogue; no DB or separate service is needed.
        directories = sorted(settings.runtime_dir.glob("*/job.json"), key=lambda path: path.stat().st_mtime, reverse=True)
        for path in directories:
            if not re.fullmatch(r"[a-f0-9]{32}", path.parent.name):
                continue
            try:
                job = json.loads(path.read_text(encoding="utf-8"))
                if job.get("status") == "completed":
                    assets.extend(job.get("result", {}).get("generation", {}).get("assets", []))
            except (OSError, ValueError):
                continue
            if len(assets) >= 100:
                break
        return {"assets": assets[:100]}

    @app.get("/api/furniture/assets/{asset_id}/{filename}")
    def asset_file(asset_id: str, filename: str):
        if filename not in {"model.glb", "asset.json"}:
            raise HTTPException(404, "이 파일은 제공하지 않습니다.")
        path = published_asset(asset_id) / filename
        if not path.is_file() or not path.resolve().is_relative_to(settings.runtime_dir.resolve()):
            raise HTTPException(404, "가구 모델 파일이 없습니다.")
        return FileResponse(path, media_type="model/gltf-binary" if filename == "model.glb" else "application/json",
            headers={"Cache-Control": "private, max-age=31536000, immutable"})

    return app


app = create_app()
