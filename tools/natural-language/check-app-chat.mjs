// Cortex AI 앱 확인: 켜 둔 3D 뷰어의 대화창에 실제로 문장을 보내고 답과 화면을 확인한다.
// 앱은 실제 모델로 떠 있어야 한다(start.sh에서 "[Cortex AI] LLM 서버에 연결됐습니다" 또는 VITE_NL_PROVIDER=local).
//
// 사용: node tools/natural-language/check-app-chat.mjs [앱 주소]
//   앱 주소 기본값 http://127.0.0.1:5173
//   처음 한 번 npx playwright install chromium 이 필요하다.
//   화면 캡처는 runtime/nl-check/<시각>/ 에 남는다(커밋하지 않는 폴더).
//
// 대화를 더하려면 아래 flows에 [평형, [[문장, 기대하는 답(정규식)], ...]]를 추가한다.
// 문장은 순서대로 이어지는 한 대화다("1번", "적용"처럼 앞 문장에 대한 답도 넣을 수 있다).
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const flows = [
  ['168c-expanded-archisketch', [
    ['거실과 주방 사이 벽 허물어줘', /이미 한 공간/],
    ['침실 1과 침실 2 사이 벽 허물어줘', /번호로 골라/],
    ['1번', /적용했어요: .*허물기/],
    ['소파를 창가로 옮겨줘', /적용했어요: 소파 (거실 )?창가/],
    ['거실 벽을 마이크로시멘트로 하면 어때?', /마이크로시멘트.*미리 보여/],
    ['적용', /적용했어요: .*마이크로시멘트/],
    ['견적 얼마야?', /견적은 약 .*원/],
    ['방금 거 되돌려', /되돌리기/],
  ]],
  // 2026-12-14: 실제 모델로 51문장을 보내 본 뒤 고친 경우(docs/natural-language-check.md).
  ['168c-expanded-archisketch', [
    ['거실에 러그 깔아줘', /적용했어요: 거실에 .*러그.* 추가/],
    ['소파 45도 돌려줘', /적용했어요: 소파 시계 방향 45° 회전/],
    ['공사 기간 얼마나 걸려?', /공사/],
    ['화장실 바닥 바꿔줘', /^(?!적용했어요).*마감/],
    ['집 전체 바닥 타일로 바꿔줘', /적용했어요: 집 전체 바닥 (포세린|대리석|트래버틴|헥사곤|헤링본 세이지|테라조)/],
  ]],
  ['114f-basic-catalog', [
    ['어떤 방들이 있어?', /위층 안방/],
    ['안방 바닥을 헤링본으로 바꿔줘', /적용했어요: .*안방 바닥 헤링본/],
    ['거실에 소파 하나 놔줘', /적용했어요: .*소파 추가/],
  ]],
];

const base = (process.argv[2] ?? 'http://127.0.0.1:5173').replace(/\/$/, '');
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const out = fileURLToPath(new URL(`../../runtime/nl-check/${stamp}/`, import.meta.url));
mkdirSync(out, { recursive: true });

// Mac에서 Playwright 브라우저를 받지 않았으면 PLAYWRIGHT_CHANNEL=chrome으로 설치된 Chrome을 쓴다(테스트 설정과 같음).
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
let pass = 0, total = 0, problems = 0;
for (const [variant, lines] of flows) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [], calls = [];
  page.on('pageerror', (error) => errors.push(error.message.slice(0, 160)));
  page.on('response', (response) => { if (response.url().includes('/nl-llm/')) calls.push(response.status()); });
  await page.goto(`${base}/?studio=1&entry=overview&variant=${variant}&quality=light&test=1`);
  await page.waitForFunction(() => document.body.dataset.studioMode === 'overview', null, { timeout: 120000 });
  await page.locator('#mode-cortex').click();
  await page.locator('.nl-input').waitFor({ state: 'visible' });
  console.log(`\n== ${variant}`);
  for (const [text, expected] of lines) {
    const before = await page.locator('.nl-log .nl-ai').count();
    const started = Date.now();
    await page.locator('.nl-input').fill(text);
    await page.locator('.nl-send').click();
    await page.waitForFunction((n) => document.querySelectorAll('.nl-log .nl-ai').length > n, before, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(300);
    const answer = (await page.locator('.nl-log .nl-ai').allInnerTexts()).slice(before).join(' / ').replace(/\n/g, ' | ');
    const ms = Date.now() - started;
    const ok = expected.test(answer);
    total += 1;
    pass += ok;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${text}  (${(ms / 1000).toFixed(1)}초${ms > 15000 ? ', 느림' : ''})\n     ${answer || '(답 없음)'}`);
  }
  await page.screenshot({ path: `${out}/${variant}-cortex.png` });
  if (!calls.length) {
    problems += 1;
    console.log('LLM 호출이 없습니다. 앱이 가짜 모델로 떠 있습니다. start.sh의 [Cortex AI] 줄이나 VITE_NL_PROVIDER=local을 확인하세요.');
  } else {
    console.log(`LLM 호출 ${calls.length}회 (상태 ${[...new Set(calls)].join(', ')})`);
  }
  if (errors.length) {
    problems += 1;
    console.log(`페이지 오류 ${errors.length}개: ${errors.join(' ; ')}`);
  }
  await page.close();
}
await browser.close();
console.log(`\n${pass}/${total} 통과${problems ? `, 확인할 문제 ${problems}개` : ''}. 화면 캡처: ${out}`);
process.exitCode = pass === total && !problems ? 0 : 1;
