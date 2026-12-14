// 12/14 데모: 미리 처리해 둔 가구 사진을 '가구 처리'에 등록하면, 서버 대신 그 사진을 실제로 처리한 결과
// (assets/demo/furniture/<id>/의 asset.json과 model.glb, 팀원이 GPU 서버에서 만든 것)로 같은 단계를 보여 준다.
// 다른 사진은 지금처럼 서버로 보낸다. 작업 목록과 완성 알림은 서버 작업과 같은 형식이라 화면 코드는 그대로 쓴다.
import { registerGeneratedModelUrl } from './generated-furniture.js';

const manifests = import.meta.glob('../../assets/demo/furniture/*/manifest.json', { eager: true, import: 'default' });
const files = import.meta.glob('../../assets/demo/furniture/*/*.{png,jpg,jpeg,webp,avif,glb}', { eager: true, query: '?url', import: 'default' });

export const FURNITURE_SAMPLES = Object.entries(manifests).map(([path, manifest]) => {
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  return { ...manifest, photoUrl: files[dir + manifest.photo], modelUrl: files[dir + manifest.model] };
}).filter((sample) => sample.photoUrl && sample.modelUrl && sample.asset);

// 서버 단계 이름(furniture-registration.js STAGE_GROUPS)과 시작 시각(ms).
const TIMELINE = [
  ['preprocessing', 0], ['sam3', 2500], ['moge3_postprocessing', 8000], ['supermat', 12000],
  ['material_prompt', 19000], ['code_generation', 22000], ['blender_export', 34000],
];
const DONE_MS = 38000;

async function sha256(file) {
  if (!globalThis.crypto?.subtle) return null;
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function matchFurniture(file, samples = FURNITURE_SAMPLES) {
  if (!samples.length) return null;
  const digest = await sha256(file);
  return samples.find((sample) => sample.uploads.some((upload) => (digest ? upload.sha256 === digest : upload.bytes === file.size))) ?? null;
}

const hex32 = () => [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');

export function createFurnitureDemoJobs({ now = () => Date.now(), samples = FURNITURE_SAMPLES } = {}) {
  const runs = new Map();
  function view(run) {
    const elapsed = now() - run.started;
    const done = elapsed >= DONE_MS;
    const stage = done ? 'completed' : [...TIMELINE].reverse().find(([, at]) => elapsed >= at)[0];
    const job = { job_id: run.id, status: done ? 'completed' : 'running', stage, mode: 'measure',
      filename: run.filename, image_url: run.imageUrl, created_at: new Date(run.started).toISOString() };
    if (done) job.result = { generation: { status: 'completed', assets: [run.asset] } };
    return job;
  }
  return {
    enabled: samples.length > 0,
    /** 미리 처리한 사진이면 작업을 시작하고 서버 응답과 같은 모양의 작업을 돌려준다. 아니면 null. */
    async submit(file) {
      const sample = await matchFurniture(file, samples);
      if (!sample) return null;
      // 같은 탭에서 다시 시연해도 완성 알림이 다시 뜨도록 실행마다 새 작업 ID를 쓴다(완성 알림은 asset_id당 한 번).
      const id = hex32(), assetId = `${id}-000`;
      const asset = { ...sample.asset, asset_id: assetId, object_index: 0, source_filename: file.name,
        model_uri: `/api/furniture/assets/${assetId}/model.glb`, manifest_uri: `/api/furniture/assets/${assetId}/asset.json` };
      registerGeneratedModelUrl(assetId, sample.modelUrl);
      const run = { id, started: now(), filename: file.name, imageUrl: sample.photoUrl, asset };
      runs.set(id, run);
      return view(run);
    },
    /** 처리 중인 작업만 목록에 둔다. 서버처럼 완성된 작업은 목록에서 빠지고 get으로 결과를 읽는다. */
    list() { return [...runs.values()].map(view).filter((job) => job.status !== 'completed'); },
    get(id) { const run = runs.get(id); return run ? view(run) : null; },
    get active() { return this.list().length > 0; },
  };
}
