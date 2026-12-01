"""Material handoff and trusted Blender export tests; no GPU or GPT calls."""
import contextlib
from dataclasses import replace
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import struct
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from services.furniture_pipeline.api.main import create_app
from services.furniture_pipeline.pipeline.build_assets import STUB_TEXT_DIMENSIONS, build_assets, dimensions_for, validate_glb
from services.furniture_pipeline.tests.test_api import image_bytes
from services.furniture_pipeline.tests.test_measurement import settings_for

RECORD = {"status": "ok", "label": "chair", "width_m": 0.8, "depth_m": 0.6, "height_m": 0.75}
JOB_ID = 'b' * 32


def tiny_glb():
    doc = json.dumps({"asset": {"version": "2.0"}, "meshes": [{"primitives": []}], "buffers": [{"byteLength": 4}]}).encode()
    doc += b' ' * (-len(doc) % 4)
    return struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(doc) + 12) + struct.pack('<II', len(doc), 0x4E4F534A) + doc + struct.pack('<II', 4, 0x004E4942) + b'\0' * 4


def fake_export(command, settings, timeout):
    model = Path(command[command.index('--output') + 1])
    model.write_bytes(tiny_glb())
    Path(command[command.index('--report') + 1]).write_text(json.dumps({"blender_version": "test-only"}))


def fake_material(settings, image, directory, record, index, dimensions, measurement, progress=lambda stage: None):
    """Keep export tests independent of model inference and PNG statistics."""
    prompt = "Measured furniture material prompt; create_model(dimensions)."
    return {"image_path": str(image), "mask_path": str(Path(directory) / f"mask_{index:03d}.png"),
        "maps": {name: str(Path(directory) / "supermat" / f"{name}.png") for name in ("albedo", "roughness", "metallic")},
        "summary_path": str(Path(directory) / "material_summary.json"),
        "prompt_path": str(Path(directory) / "blender_prompt.txt"), "prompt": prompt}


BED_TEXT = "침대 발판 높이\n43 cm\n폭\n194 cm\n길이\n210 cm"
SEEN_HANDOFFS = []


def recording_provider(handoff):
    """A non-stub code provider for tests: records the handoff, returns minimal valid source."""
    SEEN_HANDOFFS.append(handoff)
    return "def create_model(dimensions):\n    return None\n"


def text_material(settings, image, directory, record, index, dimensions, measurement, progress=lambda stage: None, dimensions_text=None):
    return fake_material(settings, image, directory, record, index, dimensions, measurement, progress) | {"dimensions_text_seen": dimensions_text}


class GenerationTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))
        self.enterContext(patch.dict(os.environ, {'PIPELINE_CODE_PROVIDER': 'stub'}))

    def run_text_build(self, temporary, provider, measured=None, source_filename="bed-photo.jpg"):
        directory = Path(temporary) / JOB_ID
        directory.mkdir()
        image = directory / "upload.png"
        image.write_bytes(image_bytes())
        settings = replace(settings_for(temporary), generate_3d=True, blender_executable=Path(shutil.which("true")))
        inputs = []
        def export(command, settings, timeout):
            inputs.append(json.loads(Path(command[command.index("--input") + 1]).read_text()))
            fake_export(command, settings, timeout)
            report = {"blender_version": "test-only"} | ({"dimensions_m": measured} if measured else {})
            Path(command[command.index("--report") + 1]).write_text(json.dumps(report))
        record = {"index": 0, "status": "ok", "label": None, "dimensions_text": BED_TEXT, "mask_path": str(directory / "mask_000.png")}
        with patch.dict(os.environ, {"PIPELINE_CODE_PROVIDER": provider}), \
                patch("services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt", side_effect=text_material) as material, \
                patch("services.furniture_pipeline.pipeline.build_assets.run_worker", side_effect=export):
            result = build_assets(settings, image, directory, {"outcome": "dimensions_text", "objects": [record]}, source_filename=source_filename)
        return directory, result, inputs, material

    def test_text_mode_handoff_keeps_text_and_uses_measured_size(self):
        measured = {"width": 1.94, "depth": 2.1, "height": 1.0}
        SEEN_HANDOFFS.clear()
        with tempfile.TemporaryDirectory() as temporary:
            directory, result, inputs, material = self.run_text_build(temporary, f"{__name__}:recording_provider", measured)
            handoff = json.loads((directory / "gpt_input.json").read_text())
            self.assertIsNone(handoff["dimensions_m"])
            self.assertEqual(handoff["dimensions_text"], BED_TEXT)
            self.assertEqual(handoff["objects"][0]["dimensions_text"], BED_TEXT)
            self.assertEqual(SEEN_HANDOFFS[0]["dimensions_text"], BED_TEXT)
            self.assertEqual(material.call_args.kwargs["dimensions_text"], BED_TEXT)
            self.assertIsNone(material.call_args.args[5])
            self.assertEqual(inputs, [{"dimensions_m": None}])
            [asset] = result["assets"]
            self.assertEqual((asset["dimension_basis"], asset["scale_status"]), ("manual", "manual"))
            self.assertEqual(asset["dimensions_m"], measured)
            self.assertEqual((asset["title"], asset["source_filename"]), ("내 가구 · bed-photo", "bed-photo.jpg"))
            self.assertEqual(asset["provenance"]["weights_id"], "SuperMat")
            self.assertIn("user dimensions text", asset["provenance"]["method"])

    def test_text_mode_with_stub_builds_default_test_table(self):
        with tempfile.TemporaryDirectory() as temporary:
            _, result, inputs, _ = self.run_text_build(temporary, "stub")
            self.assertEqual(STUB_TEXT_DIMENSIONS, {"width": 1.2, "depth": 0.6, "height": 0.75})
            self.assertEqual(inputs, [{"dimensions_m": STUB_TEXT_DIMENSIONS}])
            [asset] = result["assets"]
            self.assertEqual(asset["dimensions_m"], STUB_TEXT_DIMENSIONS)
            self.assertTrue(asset["title"].startswith("테스트 테이블"))

    def test_measure_path_asset_unchanged_except_title_fields(self):
        expected_keys = {"schema_version", "asset_id", "revision", "units", "coordinate_space", "front_axis", "pivot", "dimensions_m",
            "dimension_basis", "scale_status", "confidence", "geometry_kind", "model_uri", "model_sha256", "manifest_uri", "object_index",
            "title", "generation_provider", "provenance", "export"}
        for provider, title in (("stub", "테스트 테이블 · chair"), (f"{__name__}:recording_provider", "내 가구 · chair-photo")):
            with tempfile.TemporaryDirectory() as temporary:
                directory = Path(temporary) / JOB_ID
                directory.mkdir()
                image = directory / "upload.png"
                image.write_bytes(image_bytes())
                settings = replace(settings_for(temporary), generate_3d=True, blender_executable=Path(shutil.which("true")))
                with patch.dict(os.environ, {"PIPELINE_CODE_PROVIDER": provider}), \
                        patch("services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt", side_effect=fake_material), \
                        patch("services.furniture_pipeline.pipeline.build_assets.run_worker", side_effect=fake_export):
                    result = build_assets(settings, image, directory, {"objects": [RECORD]}, source_filename="chair-photo.png")
                [asset] = result["assets"]
                self.assertEqual(set(asset), expected_keys | {"source_filename"})
                self.assertEqual((asset["title"], asset["source_filename"]), (title, "chair-photo.png"))
                self.assertEqual(asset["dimensions_m"], {"width": .8, "depth": .6, "height": .75})
                self.assertEqual((asset["dimension_basis"], asset["scale_status"]), ("estimated", "metric-estimated"))
                self.assertTrue(asset["provenance"]["method"].startswith("SAM3+MoGe-3 dimensions / "))
                handoff = json.loads((directory / "gpt_input.json").read_text())
                self.assertNotIn("dimensions_text", handoff)
                self.assertEqual(handoff["dimensions_m"], {"width": .8, "depth": .6, "height": .75})

    def test_failed_null_or_invalid_dimensions_are_not_fabricated(self):
        self.assertEqual(dimensions_for(RECORD), {"width": .8, "depth": .6, "height": .75})
        for update in ({"status": "insufficient_geometry"}, {"width_m": None}, {"height_m": False}, {"depth_m": float('nan')}, {"width_m": 51}):
            self.assertIsNone(dimensions_for(RECORD | update))

    def test_stub_receives_material_prompt_and_dimensions_and_exports_one_test_asset(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / JOB_ID
            directory.mkdir()
            image = directory / 'upload.png'
            image.write_bytes(image_bytes())
            settings = replace(settings_for(temporary), generate_3d=True, blender_executable=Path(shutil.which('true')))
            with patch('services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt', side_effect=fake_material) as material, \
                    patch('services.furniture_pipeline.pipeline.build_assets.run_worker', side_effect=fake_export) as worker:
                result = build_assets(settings, image, directory, {"objects": [RECORD | {"status": "insufficient_geometry"}, RECORD, RECORD]})
            handoff = json.loads((directory / 'gpt_input.json').read_text())
            self.assertEqual(handoff['image_path'], str(image))
            self.assertEqual(handoff['image_sha256'], hashlib.sha256(image_bytes()).hexdigest())
            self.assertEqual(len(handoff['objects']), 1)
            self.assertEqual(handoff['objects'][0]['object_index'], 1)
            self.assertEqual(handoff['objects'][0]['dimensions_m']['height'], .75)
            self.assertEqual(handoff['prompt'], 'Measured furniture material prompt; create_model(dimensions).')
            self.assertEqual(material.call_count, 1)
            self.assertEqual(worker.call_count, 1)
            self.assertEqual(result['status'], 'completed')
            self.assertEqual(len(result['assets']), 1)
            self.assertEqual(result['assets'][0]['revision'], 'stub-blender-v1')
            self.assertTrue((directory / 'assets/001/generated_model.py').is_file())
            self.assertEqual(result['assets'][0], json.loads((directory / 'assets/001/asset.json').read_text()))

    def test_no_detection_skips_blender_and_failed_exports_publish_no_assets(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / JOB_ID
            directory.mkdir()
            image = directory / 'upload.png'
            image.write_bytes(image_bytes())
            settings = replace(settings_for(temporary), generate_3d=True, blender_executable=Path(shutil.which('true')))
            with patch('services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt') as material, \
                    patch('services.furniture_pipeline.pipeline.build_assets.run_worker') as worker:
                self.assertEqual(build_assets(settings, image, directory, {"objects": []})['status'], 'skipped')
                material.assert_not_called()
                worker.assert_not_called()
            with patch('services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt', side_effect=fake_material), \
                    patch('services.furniture_pipeline.pipeline.build_assets.run_worker', side_effect=RuntimeError('export timeout')):
                result = build_assets(settings, image, directory, {"objects": [RECORD]})
            self.assertEqual(result['status'], 'failed')
            self.assertEqual(result['assets'], [])
            self.assertFalse((directory / 'assets/000/asset.json').exists())

    def test_external_provider_can_replace_stub_without_pipeline_changes(self):
        provider = types.ModuleType('test_furniture_provider')
        received = []
        source = 'def create_model(dimensions):\n    return None\n'
        def provide(handoff):
            received.append(handoff)
            return source
        provider.provide = provide
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / JOB_ID
            directory.mkdir()
            image = directory / 'upload.png'
            image.write_bytes(image_bytes())
            settings = replace(settings_for(temporary), generate_3d=True, blender_executable=Path(shutil.which('true')))
            with patch.dict(sys.modules, {'test_furniture_provider': provider}), \
                    patch.dict(os.environ, {'PIPELINE_CODE_PROVIDER': 'test_furniture_provider:provide'}), \
                    patch('services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt', side_effect=fake_material), \
                    patch('services.furniture_pipeline.pipeline.build_assets.run_worker', side_effect=fake_export):
                result = build_assets(settings, image, directory, {"objects": [RECORD]})
            self.assertEqual(result['status'], 'completed')
            self.assertEqual(len(received), 1)
            self.assertEqual(received[0]['dimensions_m'], {"width": .8, "depth": .6, "height": .75})
            self.assertIn('create_model(dimensions)', received[0]['prompt'])
            self.assertEqual((directory / 'assets/000/generated_model.py').read_text(), source)
            self.assertEqual(result['assets'][0]['generation_provider'], 'test_furniture_provider:provide')

    def test_bad_or_external_resource_glb_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / 'bad.glb'
            for data in (b'bad', tiny_glb()[:-1], tiny_glb().replace(b'"buffers"', b'"bufferr"')):
                path.write_bytes(data)
                with self.assertRaises(ValueError): validate_glb(path)

    def test_api_preserves_measurement_when_blender_fails(self):
        with tempfile.TemporaryDirectory() as temporary:
            settings = replace(settings_for(temporary), generate_3d=True)
            def runner(*args, **kwargs): return {"outcome": "measured", "objects": [RECORD]}
            def builder(*args, **kwargs): raise RuntimeError('Blender missing')
            with TestClient(create_app(settings, runner, builder)) as client, self.assertLogs('uvicorn.error', level='ERROR'):
                accepted = client.post('/api/furniture/measure', files={'image': ('chair.png', image_bytes(), 'image/png')}).json()
                self.assertTrue(client.app.state.queue.drain(30))  # uploads queue; wait for the worker
                job = client.get(accepted['status_url']).json()
                self.assertEqual(job['status'], 'completed')
                self.assertEqual(job['result']['objects'][0]['width_m'], .8)
                self.assertEqual(job['result']['generation']['status'], 'failed')
                self.assertEqual(client.get('/api/furniture/assets').json()['assets'], [])

    def test_api_preserves_dimensions_and_releases_slot_when_supermat_fails(self):
        with tempfile.TemporaryDirectory() as temporary:
            settings = replace(settings_for(temporary), generate_3d=True)
            def runner(*args, **kwargs): return {"outcome": "measured", "objects": [RECORD]}
            with patch('services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt', side_effect=RuntimeError('SuperMat unavailable')), \
                    patch('services.furniture_pipeline.pipeline.build_assets.run_worker') as blender, \
                    TestClient(create_app(settings, runner)) as client, self.assertLogs('uvicorn.error', level='ERROR'):
                for _ in range(2):
                    response = client.post('/api/furniture/measure', files={'image': ('chair.png', image_bytes(), 'image/png')})
                    self.assertTrue(client.app.state.queue.drain(30))  # uploads queue; wait for the worker
                    self.assertEqual(response.status_code, 202)
                    job = client.get(response.json()['status_url']).json()
                    self.assertEqual(job['status'], 'completed')
                    self.assertEqual(job['result']['objects'][0]['width_m'], .8)
                    self.assertEqual(job['result']['generation']['status'], 'failed')
                    self.assertIn('SuperMat unavailable', job['result']['generation']['message'])
                    self.assertFalse(client.get('/health').json()['busy'])
                blender.assert_not_called()
                self.assertEqual(client.get('/api/furniture/assets').json()['assets'], [])

    def test_api_serves_only_published_glb_and_manifest_and_survives_restart(self):
        with tempfile.TemporaryDirectory() as temporary:
            settings = replace(settings_for(temporary), generate_3d=True, blender_executable=Path(shutil.which('true')))
            def runner(*args, **kwargs): return {"outcome": "measured", "objects": [RECORD]}
            with patch('services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt', side_effect=fake_material), \
                    patch('services.furniture_pipeline.pipeline.build_assets.run_worker', side_effect=fake_export), \
                    TestClient(create_app(settings, runner)) as client:
                accepted = client.post('/api/furniture/measure', files={'image': ('chair.png', image_bytes(), 'image/png')}).json()
                self.assertTrue(client.app.state.queue.drain(30))  # uploads queue; wait for the worker
                assets = client.get('/api/furniture/assets').json()['assets']
                self.assertEqual(len(assets), 1)
                asset = assets[0]
                self.assertEqual(client.get(asset['model_uri']).content, tiny_glb())
                self.assertEqual(client.get(asset['manifest_uri']).json(), asset)
                for filename in ('upload.png', 'generated_model.py', 'generation_input.json', '%2e%2e', 'job.json'):
                    self.assertEqual(client.get(f"/api/furniture/assets/{asset['asset_id']}/{filename}").status_code, 404)
                self.assertEqual(client.get('/api/furniture/assets/' + 'c' * 32 + '-000/model.glb').status_code, 404)
            with TestClient(create_app(settings, runner)) as restarted:
                self.assertEqual(restarted.get(asset['model_uri']).status_code, 200)

    def test_real_headless_blender_exports_metric_embedded_glb(self):
        executable = os.getenv('BLENDER_TEST_EXECUTABLE') or shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender'
        if not Path(executable).is_file(): self.skipTest('Install Blender to run the real export test')
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / JOB_ID
            directory.mkdir()
            image = directory / 'upload.png'
            Image.new('RGB', (40, 32), 'white').save(image)
            settings = replace(settings_for(temporary), generate_3d=True, blender_executable=Path(executable))
            with patch('services.furniture_pipeline.pipeline.build_assets.prepare_material_prompt', side_effect=fake_material):
                result = build_assets(settings, image, directory, {"objects": [RECORD]})
            self.assertEqual(result['status'], 'completed', result)
            report = result['assets'][0]['export']
            self.assertEqual(report['mesh_count'], 5)
            self.assertEqual(result['assets'][0]['model_sha256'], validate_glb(directory / 'assets/000/model.glb'))
            for value, expected in zip(report['bounds_blender'][1], [.4, .3, .75]): self.assertAlmostEqual(value, expected, places=5)


if __name__ == '__main__': unittest.main()
