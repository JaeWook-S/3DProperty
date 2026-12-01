from dataclasses import replace
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest import mock
import uuid

from fastapi.testclient import TestClient
from PIL import Image

from services.furniture_pipeline.api import main as api_main
from services.furniture_pipeline.api.main import create_app
from services.furniture_pipeline.config import MAX_UPLOAD_BYTES
from services.furniture_pipeline.tests.test_measurement import settings_for


def post(client, data=None, **form):
    return client.post("/api/furniture/measure", files={"image": ("chair.png", data or image_bytes(), "image/png")}, data=form)


def image_bytes():
    data = io.BytesIO()
    Image.new("RGB", (64, 48), "white").save(data, format="PNG")
    return data.getvalue()


def avif_bytes(size=(40, 20), orientation=None):
    image, data, exif = Image.new("RGBA", size, (200, 40, 40, 128)), io.BytesIO(), Image.Exif()
    if orientation:
        exif[0x0112] = orientation
    image.save(data, format="AVIF", exif=exif.tobytes())
    return data.getvalue()


class ApiTests(unittest.TestCase):
    def test_uploaded_bytes_saved_and_completed_job_remains_available_after_restart(self):
        with tempfile.TemporaryDirectory() as directory:
            data = image_bytes()
            def runner(settings, image, output, progress):
                self.assertEqual(image.read_bytes(), data)
                self.assertEqual(image.name, "upload.png")
                progress("sam3")
                return {"outcome": "measured", "objects": [{"status": "ok", "width_m": 0.8, "depth_m": 0.6, "height_m": 0.75}]}
            settings = settings_for(directory)
            with TestClient(create_app(settings, runner)) as client:
                response = client.post("/api/furniture/measure", files={"image": ("../../chair.png", data, "image/png")})
                self.assertEqual(response.status_code, 202)
                job = response.json()
                self.assertEqual(job["input"]["filename"], "chair.png")
                self.assertEqual((job["status"], job["mode"]), ("queued", "measure"))
                self.assertTrue(client.app.state.queue.drain(5))
                saved = client.get(job["status_url"]).json()
                self.assertEqual(saved["status"], "completed")
                self.assertEqual(saved["result"]["objects"][0]["width_m"], 0.8)
            with TestClient(create_app(settings, runner)) as restarted:
                self.assertEqual(restarted.get(job["status_url"]).json()["status"], "completed")

    def test_rejects_invalid_empty_oversized_and_unknown_files(self):
        with tempfile.TemporaryDirectory() as directory, TestClient(create_app(settings_for(directory))) as client:
            for payload, expected in ((b"", 400), (b"not really png", 415)):
                response = client.post("/api/furniture/measure", files={"image": ("chair.png", payload, "image/png")})
                self.assertEqual(response.status_code, expected)
            response = client.post("/api/furniture/measure", content=b"too large", headers={"Content-Length": str(MAX_UPLOAD_BYTES + 65537)})
            self.assertEqual(response.status_code, 413)
            self.assertEqual(client.get("/api/furniture/jobs/not-an-id").status_code, 404)
            self.assertEqual(client.get("/api/furniture/jobs/" + "a" * 32).status_code, 404)
            self.assertFalse(client.get("/health").json()["busy"])

    def test_avif_is_accepted_and_kept_as_an_upright_jpeg_for_the_pipeline(self):
        seen = {}
        def runner(settings, image, output, progress):
            with Image.open(image) as saved:
                seen.update(name=image.name, format=saved.format, mode=saved.mode, size=saved.size)
            return {"outcome": "measured", "objects": [{"status": "ok", "width_m": 0.8, "depth_m": 0.6, "height_m": 0.75}]}
        with tempfile.TemporaryDirectory() as directory, TestClient(create_app(settings_for(directory), runner)) as client:
            # 40×20 with EXIF orientation 6 (phone held upright): the pipeline must get it upright, 20×40.
            response = client.post("/api/furniture/measure", files={"image": ("sofa.avif", avif_bytes(orientation=6), "image/avif")})
            self.assertEqual(response.status_code, 202, response.text)
            job = response.json()
            self.assertEqual((job["input"]["filename"], job["input"]["format"], job["input"]["stored_as"]), ("sofa.avif", "AVIF", "JPEG"))
            self.assertTrue(client.app.state.queue.drain(5))
            self.assertEqual(seen, {"name": "upload.jpg", "format": "JPEG", "mode": "RGB", "size": (20, 40)})
            picture = client.get(f"/api/furniture/jobs/{job['job_id']}/image")
            self.assertEqual((picture.status_code, picture.headers["content-type"]), (200, "image/jpeg"))

    def test_avif_on_a_server_whose_pillow_cannot_read_it_says_so(self):
        with tempfile.TemporaryDirectory() as directory, TestClient(create_app(settings_for(directory))) as client, \
                mock.patch.object(api_main.features, "check", return_value=False):
            response = client.post("/api/furniture/measure", files={"image": ("sofa.avif", avif_bytes(), "image/avif")})
            self.assertEqual(response.status_code, 415)
            self.assertIn("AVIF", response.json()["detail"])
            self.assertEqual(list(Path(directory).rglob("upload.*")), [])

    def test_worker_failure_frees_gpu_slot_for_next_image(self):
        with tempfile.TemporaryDirectory() as directory:
            def fail(*args, **kwargs):
                raise RuntimeError("CUDA test failure")
            with TestClient(create_app(settings_for(directory), fail)) as client, self.assertLogs("uvicorn.error", level="ERROR"):
                for _ in range(2):
                    response = client.post("/api/furniture/measure", files={"image": ("chair.png", image_bytes(), "image/png")})
                    self.assertEqual(response.status_code, 202)
                    self.assertTrue(client.app.state.queue.drain(5))
                    job = client.get(response.json()["status_url"]).json()
                    self.assertEqual(job["status"], "failed")
                    self.assertIn("CUDA test failure", job["error"])
                    self.assertFalse(client.get("/health").json()["busy"])

    def blocking_runner(self):
        """A runner whose jobs wait for `release`, recording the order they ran in."""
        entered, release, order = threading.Event(), threading.Event(), []
        def wait(settings, image, output, progress):
            order.append(output.name)
            progress("sam3")
            entered.set()
            release.wait(5)
            return {"outcome": "no_detection", "objects": []}
        return wait, entered, release, order

    def test_upload_while_running_is_queued_not_rejected(self):
        wait, entered, release, order = self.blocking_runner()
        with tempfile.TemporaryDirectory() as directory, TestClient(create_app(settings_for(directory), wait)) as client:
            try:
                first = post(client).json()
                self.assertTrue(entered.wait(5))
                self.assertEqual(client.get(first["status_url"]).json()["stage"], "sam3")
                second = post(client)
                self.assertEqual(second.status_code, 202)
                self.assertEqual((second.json()["status"], second.json()["position"]), ("queued", 1))
                self.assertEqual(client.get("/health").json()["queued"], 1)
            finally:
                release.set()
            self.assertTrue(client.app.state.queue.drain(5))
            for job in (first, second.json()):
                self.assertEqual(client.get(job["status_url"]).json()["status"], "completed")
            self.assertEqual(order, [first["job_id"], second.json()["job_id"]])
            self.assertFalse(client.get("/health").json()["busy"])

    def test_queue_limit_returns_429(self):
        wait, entered, release, _ = self.blocking_runner()
        with tempfile.TemporaryDirectory() as directory, TestClient(create_app(settings_for(directory), wait, queue_limit=2)) as client:
            try:
                self.assertEqual(post(client).status_code, 202)
                self.assertTrue(entered.wait(5))
                for _ in range(2):
                    self.assertEqual(post(client).status_code, 202)
                rejected = post(client)
                self.assertEqual(rejected.status_code, 429)
                self.assertIn("처리할 가구가 많아요", rejected.json()["detail"])
            finally:
                release.set()
            self.assertTrue(client.app.state.queue.drain(5))
            self.assertEqual(len(list(Path(directory).glob("*/job.json"))), 3)

    def test_job_list_shows_active_and_failed_until_dismissed(self):
        wait, entered, release, _ = self.blocking_runner()
        calls = []
        def runner(settings, image, output, progress):
            calls.append(output.name)
            if len(calls) == 1:
                raise RuntimeError("SAM3 crashed")
            if len(calls) <= 3:
                return {"outcome": "measured", "objects": []}
            return wait(settings, image, output, progress)
        def builder(settings, image, directory, result, progress=lambda stage: None, **kwargs):
            if directory.name == calls[1]:
                return {"status": "completed", "assets": [{"asset_id": f"{directory.name}-000"}], "errors": []}
            return {"status": "failed", "assets": [], "errors": [], "message": "Blender failed"}
        settings = replace(settings_for(tempfile.mkdtemp()), generate_3d=True)
        with TestClient(create_app(settings, runner, builder)) as client, self.assertLogs("uvicorn.error", level="ERROR"):
            try:
                crashed, done, empty = (post(client).json() for _ in range(3))
                self.assertTrue(client.app.state.queue.drain(5))
                running, waiting = post(client, image_bytes()).json(), post(client).json()
                self.assertTrue(entered.wait(5))
                jobs = client.get("/api/furniture/jobs").json()["jobs"]
                by_id = {job["job_id"]: job for job in jobs}
                self.assertEqual([job["job_id"] for job in jobs], [crashed["job_id"], empty["job_id"], running["job_id"], waiting["job_id"]])
                self.assertNotIn(done["job_id"], by_id)
                self.assertEqual((by_id[crashed["job_id"]]["status"], by_id[crashed["job_id"]]["error"]), ("failed", "SAM3 crashed"))
                self.assertEqual(by_id[empty["job_id"]]["status"], "failed")
                self.assertIn("Blender failed", by_id[empty["job_id"]]["error"])
                self.assertEqual((by_id[running["job_id"]]["status"], by_id[running["job_id"]]["position"]), ("running", 0))
                self.assertEqual((by_id[waiting["job_id"]]["status"], by_id[waiting["job_id"]]["position"]), ("queued", 1))
                self.assertEqual(by_id[waiting["job_id"]]["filename"], "chair.png")
                picture = client.get(by_id[waiting["job_id"]]["image_url"])
                self.assertEqual((picture.status_code, picture.content), (200, image_bytes()))
                self.assertEqual(client.post(f"/api/furniture/jobs/{crashed['job_id']}/dismiss").json(), {"ok": True})
                self.assertNotIn(crashed["job_id"], [job["job_id"] for job in client.get("/api/furniture/jobs").json()["jobs"]])
                self.assertEqual(client.post(f"/api/furniture/jobs/{'b' * 32}/dismiss").status_code, 404)
            finally:
                release.set()
            self.assertTrue(client.app.state.queue.drain(5))

    def test_jobs_cut_by_restart_report_failed(self):
        with tempfile.TemporaryDirectory() as directory:
            for status in ("queued", "running"):
                folder = Path(directory) / uuid.uuid4().hex
                folder.mkdir()
                (folder / "upload.png").write_bytes(image_bytes())
                (folder / "job.json").write_text(json.dumps({"job_id": folder.name, "status": status, "stage": "sam3", "mode": "measure",
                    "input": {"filename": "chair.png"}, "created_at": datetime.now(timezone.utc).isoformat()}), encoding="utf-8")
            with TestClient(create_app(settings_for(directory))) as client:
                jobs = client.get("/api/furniture/jobs").json()["jobs"]
                self.assertEqual(len(jobs), 2)
                for job in jobs:
                    self.assertEqual((job["status"], job["error"]), ("failed", "서버가 다시 시작돼 처리가 중단됐어요. 다시 등록해 주세요."))
                    self.assertEqual(client.get(f"/api/furniture/jobs/{job['job_id']}").json()["status"], "failed")

    def test_typed_dimensions_skip_measurement_and_reach_the_builder_with_the_file_name(self):
        calls = []
        def runner(settings, image, output, progress):
            calls.append("measure")
            return {"outcome": "no_detection", "objects": []}
        def text_runner(settings, image, output, text, progress):
            calls.append(("text", text))
            return {"outcome": "dimensions_text", "objects": [{"index": 0, "status": "ok", "label": None, "dimensions_text": text}]}
        def builder(settings, image, directory, result, progress=lambda stage: None, source_filename=None):
            calls.append(("build", result["outcome"], source_filename))
            return {"status": "failed", "assets": [], "errors": [], "message": "test"}
        settings = replace(settings_for(tempfile.mkdtemp()), generate_3d=True)
        with TestClient(create_app(settings, runner, builder, text_runner=text_runner)) as client:
            client.post("/api/furniture/measure", files={"image": ("bed photo.png", image_bytes(), "image/png")}, data={"dimensions_text": "폭 194 cm"})
            post(client)
            self.assertTrue(client.app.state.queue.drain(5))
        self.assertEqual(calls, [("text", "폭 194 cm"), ("build", "dimensions_text", "bed photo.png"),
                                 "measure", ("build", "no_detection", "chair.png")])

    def test_a_job_that_raises_does_not_stop_the_queue(self):
        from services.furniture_pipeline.api.jobs import JobQueue
        ran = []
        def process(job, directory, image):
            ran.append(job["job_id"])
            if job["job_id"] == "a":
                raise OSError("disk full while writing job.json")
        queue = JobQueue(process)
        with self.assertLogs("uvicorn.error", level="ERROR"):
            queue.submit({"job_id": "a"}, None, None)
            queue.submit({"job_id": "b"}, None, None)
            self.assertTrue(queue.drain(5))
        self.assertEqual(ran, ["a", "b"])
        queue.submit({"job_id": "c"}, None, None)
        self.assertTrue(queue.drain(5))
        self.assertEqual(ran, ["a", "b", "c"])

    def test_a_job_finishing_or_just_queued_is_never_reported_as_interrupted(self):
        """Only jobs from an earlier server process count as cut off by a restart."""
        with tempfile.TemporaryDirectory() as directory, TestClient(create_app(settings_for(directory))) as client:
            folder = Path(directory) / ("f" * 32)
            folder.mkdir()
            (folder / "upload.png").write_bytes(image_bytes())
            # Written by this process but not (yet / any more) in its queue: e.g. between job.json and submit.
            (folder / "job.json").write_text(json.dumps({"job_id": folder.name, "status": "queued", "stage": "queued", "mode": "measure",
                "boot": client.app.state.boot, "input": {"filename": "chair.png"}, "created_at": datetime.now(timezone.utc).isoformat()}), encoding="utf-8")
            self.assertEqual(client.get(f"/api/furniture/jobs/{folder.name}").json()["status"], "queued")
            self.assertEqual(client.get("/api/furniture/jobs").json()["jobs"][0]["status"], "queued")

    def test_one_broken_job_file_does_not_break_the_list(self):
        with tempfile.TemporaryDirectory() as directory, TestClient(create_app(settings_for(directory))) as client:
            for name, text in (("1" * 32, "[1, 2]"), ("2" * 32, "{not json"), ("3" * 32, json.dumps({"job_id": "3" * 32}))):
                (Path(directory) / name).mkdir()
                (Path(directory) / name / "job.json").write_text(text, encoding="utf-8")
            response = client.get("/api/furniture/jobs")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["jobs"], [])

    def test_dimensions_text_is_trimmed_limited_and_recorded(self):
        wait, _, release, _ = self.blocking_runner()
        release.set()
        with tempfile.TemporaryDirectory() as directory, TestClient(create_app(settings_for(directory), wait)) as client:
            blank = post(client, dimensions_text="  \n ").json()
            self.assertEqual(blank["mode"], "measure")
            self.assertNotIn("dimensions_text", blank["input"])
            text = "침대 발판 높이\n43 cm\n폭\n194 cm"
            given = post(client, dimensions_text="\n" + text + "  ").json()
            self.assertEqual((given["mode"], given["input"]["dimensions_text"]), ("dimensions_text", text))
            browser_sent = post(client, dimensions_text="폭\r\n194 cm\r\n").json()  # form data uses CRLF line breaks
            self.assertEqual(browser_sent["input"]["dimensions_text"], "폭\n194 cm")
            self.assertEqual(post(client, dimensions_text="가" * 2001).status_code, 400)
            self.assertEqual(post(client, dimensions_text="가" * 2000).status_code, 202)
            self.assertTrue(client.app.state.queue.drain(5))
            saved = json.loads((Path(directory) / given["job_id"] / "job.json").read_text(encoding="utf-8"))
            self.assertEqual(saved["input"]["dimensions_text"], text)


if __name__ == "__main__":
    unittest.main()
