# Cortex AI 고도화 작업 안내 (팀원용)

Cortex AI(대화창 LLM)를 고치고 확인하는 방법입니다. 서버를 띄우고 화면에 연결하는 방법은 [Cortex AI 서버 문서](../../services/natural_language/README.md)를 먼저 보세요.

## 1. 할 일 (2026-12-13 기준)

| 할 일 | 내용 | 실제 모델 필요 |
| --- | --- | --- |
| 못 알아듣는 문장 모으기 | (12/14 완료) 인테리어 문장 51개를 실제 모델로 확인해 [docs/natural-language-check.md](../../docs/natural-language-check.md)에 정리하고, 모델 확인 스크립트를 33문장으로 늘림 | 아니요 |
| 목록 답변을 코드로 | (12/14 완료) 방 목록, 가구 목록, 넓이, 가구 가격, 공사 기간을 조회 명령으로 받아 코드가 답함 | 확인할 때만 |
| 지시문 보강 | (12/14 완료) 새 동작(자리 바꾸기, 임의 각도, 개수, 전부 빼기, 맞은편)과 방 이름, 재질, 되묻기 규칙을 지시문에 넣고, 문장 규칙(`rules.js`)이 모델 결과를 문장에 맞춰 고침 | 확인할 때만 |
| 4비트 모델 견적 거절 | 4비트 모델이 "견적 얼마야?"를 거절함. T4 1대 대체안(4비트 LLM과 가구를 한 서버에)을 살리는 작업 | 예 |
| 예열 단계 | 서버를 켠 직후 첫 요청이 24~60초 걸림. 설치 끝에 실제 문장 3개로 예열하는 단계 넣기 | 예 |

지시문과 명령은 12/14 리허설에서 고정할 예정이라, 그 전에 고친 것은 바로 공유해 주세요.

## 2. 어디를 고치나

| 고칠 것 | 파일 |
| --- | --- |
| LLM 지시문과 예시(`buildMessages`) | `src/natural-language/providers/model-local.js` |
| 명령 목록(`OPS`), 명령 검사, 대상 찾기 | `src/natural-language/command-format.js` |
| 명령 적용, 조회 답(견적, 개수) | `src/natural-language/command-runner.js` |
| 가짜 모델(GPU 없이 테스트) | `src/natural-language/providers/model-mock.js` |
| 문장 규칙(짧은 질문 바로 답하기, 모델 결과를 문장에 맞추기) | `src/natural-language/rules.js` |

새 기능은 `OPS`에 명령을 넣고 위 세 파일(검사, 적용, 지시문)을 함께 고칩니다. 목록 답변은 견적, 개수처럼 조회 명령을 하나 더 두고 `command-runner.js`에서 방 목록을 만들어 답하면 됩니다.

## 3. 확인하기

### GPU 없이 (먼저)

```bash
node --test tests/natural-language.test.js
```

가짜 모델로 명령 검사와 적용을 확인합니다. 명령이나 적용 로직을 고쳤으면 여기에 테스트를 더합니다.

### 실제 모델로

LLM 서버가 필요합니다. 둘 중 하나를 씁니다.

- runyour.ai T4 1대를 빌려 직접 띄우기(시간당 2,443원, 설치 약 13분). [서버 문서 3장](../../services/natural_language/README.md#3-서버-띄우기-runyourai-t4-데모-기준)
- 김건우에게 yj-1 H200 서버를 부탁하기

서버에 연결한 뒤(`start.sh`에서 `[Cortex AI] LLM 서버에 연결됐습니다`, 또는 `ssh -L 8001:127.0.0.1:8001`) 두 스크립트를 돌립니다.

```bash
# 1) 모델 확인: 문장 16개를 서버에 바로 보내 명령과 해석을 확인 (브라우저 없음, 약 1분)
node tools/natural-language/check-model.mjs

# 2) 앱 확인: 켜 둔 3D 뷰어(5173) 대화창에 대화 2개(11문장)를 보내 답과 화면을 확인
npx playwright install chromium   # 처음 한 번
node tools/natural-language/check-app-chat.mjs
```

- 모델 확인은 `PASS`/`FAIL`과 모델이 낸 명령을 보여 줍니다. 실패하면 모델 원문도 나옵니다.
- 앱 확인은 문장마다 앱의 답과 걸린 시간을 보여 주고, 15초가 넘으면 `느림`을 붙입니다. 화면 캡처는 `runtime/nl-check/<시각>/`에 남습니다.
- 앱이 가짜 모델로 떠 있으면 앱 확인이 "LLM 호출이 없습니다"로 알려 줍니다.

12/12 runyour T4, 4B 원본 기준 결과는 모델 확인 16/16, 앱 확인 11/11(응답 중앙값 약 3초, "어떤 방들이 있어?"만 약 18초)입니다. 고친 뒤에도 이 결과 아래로 떨어지지 않아야 합니다.

### 문장 더하기

- 모델 확인: `check-model.mjs`의 `cases`에 `[묶음, 문장, 통과 조건]`을 추가합니다. 통과 조건은 모델이 낸 명령(`commands`), 적용 결과(`result`), 답 문장(`reply`)을 받아 참, 거짓을 돌려주는 함수입니다.
- 앱 확인: `check-app-chat.mjs`의 `flows`에 `[평형, [[문장, 기대하는 답(정규식)], ...]]`을 추가합니다. 한 평형의 문장은 이어지는 한 대화입니다.
