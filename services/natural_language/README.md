# Cortex AI (자연어 편집) LLM 서버

대화창 Cortex AI가 쓰는 LLM 서버를 띄우고 화면에 연결하는 방법입니다. 기준은 데모에 쓰는 runyour.ai T4 서버이고, 연구실 H200(yj-1)은 참고로 둡니다. 서비스 전체 구성은 [메인 README의 서비스 작동 방식](../../README.md#서비스-작동-방식-2026-12-13-기준)을 보세요.

## 1. 하는 일

- 대화창에 한국어로 말하면 LLM이 그 말을 정해진 JSON 명령으로 바꾸고, 앱 코드가 검사해서 통과한 것만 3D 집에 적용합니다.
- 가구 좌표, 창 위치, 허물 벽, 견적 금액은 LLM이 아니라 코드가 계산합니다.
- 여러 명령 중 하나라도 실패하면 처음 상태로 되돌립니다.
- 서버는 OpenAI 호환 API(`/v1/chat/completions`)입니다. 앱은 Qwen3의 생각(thinking) 모드를 끄고 부릅니다(`model-local.js`가 처리).
- 서버가 없으면 앱은 정해진 문장 규칙으로만 답하는 가짜 모델(`mock`)로 동작하므로, 화면과 흐름은 GPU 없이도 테스트됩니다.

## 2. 모델

| 용도 | 모델 (Hugging Face) | 가중치 | 비고 |
| --- | --- | --- | --- |
| 기본 | [`Qwen/Qwen3-4B-Instruct-2507`](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) | 7.6GB (fp16) | Apache 2.0. 앱 기본값(`VITE_NL_MODEL`) |
| 대체 | [`JunHowie/Qwen3-4B-Instruct-2507-GPTQ-Int4`](https://huggingface.co/JunHowie/Qwen3-4B-Instruct-2507-GPTQ-Int4) | 2.6GB (4비트) | 커뮤니티 양자화본. T4 1대에 가구와 같이 올릴 때만. "견적 얼마야?"를 거절하는 문제가 있어 고치기 전에는 쓰지 않음 |

Qwen3.5 이후 모델은 비전(image-text-to-text) 모델이라 이 텍스트 작업에는 쓰지 않습니다.

### GPU 메모리

T4 1장은 16GB이고 실제로 쓸 수 있는 건 약 15GB입니다. 8B는 올려 보지 않아 계산값입니다.

| 올리는 것 | GPU 메모리 | 근거 | T4 1장 |
| --- | --- | --- | --- |
| 4B 원본 | 약 11GB (가중치 7.6GB + 대화 메모리) | 실측 | 가능 |
| 4B 4비트 | 약 6GB | 실측 | 가능 |
| 8B 원본 | 약 20GB (가중치만 16.4GB) | 계산 | 불가, 24GB GPU 필요 |
| 8B 4비트 | 약 9GB | 계산 | LLM만 가능 |
| 4B 원본 + 가구 파이프라인 | 약 19GB | 실측(메모리 부족으로 실패) | 불가 |
| 4B 4비트 + 가구 파이프라인 | 최고 12.9GB | 실측 | 가능 |

vLLM은 시작할 때 `--gpu-memory-utilization` 비율만큼 GPU 메모리를 미리 잡습니다. `nvidia-smi`에 보이는 양은 이 설정값이고, 실제로 필요한 양은 위 표와 같습니다.

## 3. 서버 띄우기: runyour.ai T4 (데모 기준)

2026-12-12에 새로 빌린 T4 서버(Ubuntu 24.04, 사용자 root)에서 검증한 순서입니다. 설치부터 첫 응답까지 약 13분 걸리고, 그중 모델 다운로드가 약 5분입니다. 서버를 반환하면 디스크가 지워지므로 빌릴 때마다 다시 합니다.

```bash
# 1) 파이썬 가상환경 (서버 기본 파이썬 3.12)
apt-get update && apt-get install -y python3.12-venv python3.12-dev build-essential curl
python3.12 -m venv /root/nl-serve/venv
/root/nl-serve/venv/bin/pip install --upgrade pip

# 2) vLLM 0.11.0과 호환 버전 고정
/root/nl-serve/venv/bin/pip install vllm==0.11.0
/root/nl-serve/venv/bin/pip install transformers==4.57.6 tokenizers==0.22.2

# 3) 모델 받기 (파일 전체를 받아야 합니다)
HF_HOME=/root/nl-serve/hf /root/nl-serve/venv/bin/python -c \
  "from huggingface_hub import snapshot_download; snapshot_download('Qwen/Qwen3-4B-Instruct-2507')"

# 4) 서버 시작 (터미널을 닫아도 계속 돕니다)
cd /root/nl-serve
export HF_HOME=/root/nl-serve/hf HF_HUB_OFFLINE=1 PATH=/root/nl-serve/venv/bin:$PATH
setsid nohup python -m vllm.entrypoints.openai.api_server \
  --model Qwen/Qwen3-4B-Instruct-2507 --served-model-name Qwen/Qwen3-4B-Instruct-2507 \
  --host 127.0.0.1 --port 8001 --dtype half --max-model-len 8192 \
  --gpu-memory-utilization 0.80 --enforce-eager > qwen-serve.log 2>&1 < /dev/null &

# 5) 준비 확인 (1~2분). 모델 이름이 보이면 됩니다
curl -s http://127.0.0.1:8001/v1/models
```

T4에서 주의할 점:

- `--dtype half`: T4는 bf16을 지원하지 않습니다.
- transformers 5.x면 `Qwen2Tokenizer has no attribute all_special_tokens_extended`로 시작이 실패합니다. 4.57.6으로 고정합니다.
- 모델 파일을 일부만 받으면 `IncompleteSnapshotError`가 납니다. 3)처럼 전체를 받습니다.
- `--gpu-memory-utilization`: LLM 전용 T4에서는 0.80으로 씁니다(12/12 검증). 0.72까지는 되고, 0.65 이하는 대화 메모리가 모자라 시작이 실패합니다.
- `--host 127.0.0.1`: 서버 밖에서는 직접 접속되지 않고 SSH 터널로만 씁니다.
- 예열: 서버를 켠 직후 실제 크기의 첫 요청 1~2개는 24~60초 걸립니다. 시연 전에 앱 대화창에서 실제 문장 3개 이상을 미리 보내 둡니다. 짧은 인사 한 번으로는 부족합니다.
- 4비트 모델로 띄울 때는 `--model JunHowie/Qwen3-4B-Instruct-2507-GPTQ-Int4`로 바꾸고 `--served-model-name`은 그대로 둡니다. 가구와 같이 올리므로 `--gpu-memory-utilization 0.38`을 씁니다(0.35는 실패). compressed-tensors 형식(AWQ 등)의 양자화본은 Marlin 커널이 sm80 이상을 요구해 T4에서 돌지 않습니다.

## 4. 서버 띄우기: yj-1 H200 (참고, 김건우 연구실 서버)

연구실 서버 yj-1에는 vLLM 0.11.0이 설치된 `intern_nl-serve` conda 환경과 모델이 이미 있습니다.

```bash
gpustat   # 빈 GPU를 확인하고 번호를 직접 지정합니다
export PATH=<intern_nl-serve 환경>/bin:$PATH   # 빼면 ninja를 못 찾아 시작이 실패합니다
bash services/natural_language/serve_qwen.sh <GPU 번호> Qwen/Qwen3-4B-Instruct-2507 8001
curl -s http://127.0.0.1:8001/v1/models
```

- `serve_qwen.sh`의 기본 `--gpu-memory-utilization 0.45`는 H200에서 약 64GB를 미리 잡습니다. 4B는 0.2(약 29GB)로도 충분합니다.
- 웹은 yj-1에서 `VITE_NL_PROVIDER=local npm run dev`로 띄우고, 노트북에서는 `ssh -L 5173:localhost:5173 <yj-1 접속 이름>`으로 5173만 포워딩합니다. 8001 터널은 필요 없습니다.
- 응답 시간은 첫 문장 3~4초, 이후 0.5~1.4초입니다(12/7).
- 다른 서버에 conda로 새로 설치할 때도 `vllm==0.11.0`(CUDA 12 빌드)으로 고정합니다. 최신 vLLM은 CUDA 13 빌드라 드라이버가 낮으면 실패합니다.

## 5. 화면에 연결하기

### start.sh로 (권장)

`services/furniture_pipeline/runyour.env`에 LLM 서버 주소를 넣고 루트에서 `bash start.sh`를 실행합니다.

```bash
RUNYOUR_LLM_HOST=<LLM 서버 주소>               # 서버 1대에 가구와 LLM을 같이 올렸으면 RUNYOUR_HOST와 같은 값
RUNYOUR_LLM_PEM=/Users/<이름>/cortex/llm.pem   # 비우면 RUNYOUR_PEM을 씁니다
```

- 연결되면 `[Cortex AI] LLM 서버에 연결됐습니다`가 나오고 대화창이 실제 모델로 답합니다.
- 연결에 실패하면 가짜 모델로 켜지고, 이유를 `[Cortex AI]` 줄에 보여 줍니다.
- 새로 빌린 서버는 처음 한 번 `ssh -i <PEM 경로> root@<서버 주소>`로 접속해 yes를 입력해야 합니다.
- 실행 중 터널이 끊기면 `[연결 해제] LLM 터널이 종료됐습니다`가 나옵니다. Ctrl+C 후 다시 실행합니다.

### 직접 연결

```bash
# 터미널 1: LLM 터널 (켜 둡니다)
ssh -i <PEM 경로> -N -L 127.0.0.1:8001:127.0.0.1:8001 root@<LLM 서버 주소>
# 터미널 2: 3D 뷰어
VITE_NL_PROVIDER=local npm run dev
```

| 환경변수 | 기본값 | 뜻 |
| --- | --- | --- |
| `VITE_NL_PROVIDER` | `mock` | `local`이면 실제 LLM. 기본값은 가짜 모델 |
| `VITE_NL_BASE_URL` | `/nl-llm/v1` | 브라우저가 부르는 주소. 서버 절대주소도 됩니다 |
| `VITE_NL_MODEL` | `Qwen/Qwen3-4B-Instruct-2507` | 서버의 `--served-model-name`과 같아야 합니다 |
| `VITE_NL_PROXY_TARGET` | `http://127.0.0.1:8001` | Vite 프록시(`vite.config.js`)가 `/nl-llm` 요청을 넘길 주소 |

- `VITE_NL_PROVIDER=local`이 빠지면 화면은 똑같이 뜨지만 가짜 모델이 답합니다. 브라우저 개발자 도구 네트워크 탭에 `/nl-llm/v1/chat/completions` 호출이 보이면 실제 모델입니다.
- `/nl-llm` 프록시는 개발 서버 설정입니다. 빌드해서 다른 곳에 올리면 `/nl-llm`을 LLM 서버로 넘기는 설정이 따로 필요하고, `VITE_NL_*` 값은 빌드할 때 들어갑니다.
- 앱은 요청 하나를 30초까지 기다립니다(12/14에 20초에서 늘림). 시간을 넘기면 "답이 늦어져 멈췄어요", 서버에 닿지 않으면 "AI 서버에 연결하지 못했어요"라고 한국어로 알립니다.

## 6. 기능

화면에서는 우리 집 첫 화면(2D 평면과 3D)과 인테리어 화면의 오른쪽 아래 `Cortex AI` 버튼으로 엽니다.

| 기능 | 예시 문장 | 동작 |
| --- | --- | --- |
| 가구 옮기기 | 소파를 거실 가운데로 / 식탁 옆으로 / 창가로 / 주방으로 / 1미터 오른쪽으로 옮겨줘, 소파를 TV 맞은편에 놔줘 | 방 가운데, 다른 가구 옆, 맞은편, 방향 이동(거리), 창가(그 방에서 가장 넓은 창 앞, 필요하면 창과 나란히 돌림). 집 밖 좌표로는 옮기지 않습니다 |
| 자리 바꾸기 | 소파랑 식탁 자리 바꿔줘 | 두 가구의 위치를 맞바꿉니다 |
| 가구 돌리기 | 소파 45도 돌려줘 / 왼쪽으로 30도 / 반대로 돌려줘 | 아무 각도. 위에서 본 시계 방향이 양수, "왼쪽·반시계"는 음수. 각도를 말하지 않으면 90도 |
| 가구 추가 | 거실에 소파 하나 놔줘 / 의자 두 개 놔줘 | 놓을 수 있는 가구 목록에서 고릅니다. 한 번에 5개까지. 목록에 없는 가구는 다른 가구로 대신하지 않고 없다고 답합니다 |
| 가구 제거 | 의자 빼줘 / 의자 다 빼줘 | "다", "전부"면 같은 가구를 모두 뺍니다 |
| 벽, 바닥 마감 바꾸기 | 거실 벽을 마이크로시멘트로 바꿔줘 | 벽 전용 마감은 바닥에, 바닥 전용 마감은 벽에 쓰지 않습니다 |
| 마감 미리보기 | 안방 바닥 헤링본으로 하면 어때? | 화면에만 보여 주고 `적용` 또는 `취소`로 확정합니다 |
| 내부 벽 허물기 | 침실 1과 침실 2 사이 벽 허물어줘 | 후보가 여러 개면 번호로 되묻고 `1번`처럼 고릅니다. 이미 트인 공간이면 그렇다고 답합니다 |
| 견적 묻기 | 견적 얼마야? | 공사비, 가구비, 예상 공사 기간. 금액은 앱의 견적 계산을 그대로 씁니다 |
| 가구 개수 묻기 | 소파 몇 개 있어? | |
| 공간, 가구, 넓이, 가격, 기간 묻기 | 어떤 방들이 있어? / 거실에 뭐 있어? / 안방 몇 평이야? / 소파 가격 얼마야? / 공사 기간 얼마나 걸려? | 답은 코드가 만듭니다(LLM이 목록을 길게 쓰면 T4에서 20초를 넘겼습니다). 넓이는 평면 도형 기준 ㎡와 평 |
| 되돌리기, 다시 하기 | 방금 거 되돌려 | |

대화 규칙:

- 인사나 "뭘 할 수 있어?"에는 짧게 안내합니다. 날씨, 코딩처럼 인테리어와 무관한 말에는 "이 집 인테리어 편집을 도와드려요"라고 선을 긋습니다.
- "그거 돌려줘"처럼 대상을 빼면 직전에 다룬 가구를 씁니다.
- 대상이 모호하면(소파가 둘 등) 적용하지 않고 후보를 보여 줍니다.
- 질문(견적, 개수)과 편집을 한 문장에 섞으면 따로 말해 달라고 합니다. 미리보기는 한 번에 하나입니다.
- 짧은 "취소", "아니"는 편집으로 넘기지 않습니다. 직전 편집이 말없이 되돌려지는 것을 막기 위해서입니다.
- 복층 평형은 우리 집 첫 화면에서 쓸 수 있고, 방 이름의 아래층, 위층으로 구분해 적용합니다.
- 문장 규칙(`rules.js`, 12/14): 짧은 질문과 되돌리기·다시 하기("실행 취소", "원래대로 돌려줘", "다시 해줘")는 LLM을 부르지 않고 바로 처리합니다. LLM이 낸 명령은 사용자의 말에 맞춰 고칩니다. 재질("타일", "벽지", "원목")과 색, 방, 각도, 개수, "다", "자리 바꿔", "맞은편", 거리처럼 문장에 분명히 있는 것은 문장대로 따르고, 문장에 근거가 없는 좌표는 쓰지 않습니다.
- 마감 재질이나 색을 말하지 않은 요청("화장실 바닥 바꿔줘", "벽 밝게 해줘")은 적용하지 않고 예를 들어 묻습니다. 방을 말하지 않은 마감은 지금 보고 있는 장소에, 장소를 고르지 않았거나 "집 전체"라고 하면 집 전체에 적용합니다. 말한 방을 찾지 못하면 집 전체로 바꾸지 않고 방 이름 예를 들어 다시 묻습니다.

## 7. 확인 결과와 알려진 문제

2026-12-12, runyour.ai T4, 4B 원본 기준입니다.

- 테스트 문장 17개 중 16개 통과(실패 1개는 테스트 데이터 문제로, 앱에서는 정상), 앱 대화창 11문장 모두 정상. 응답 중앙값 3.1초.
- 가구 파이프라인과 같은 T4에 4비트로 올렸을 때는 17개 중 14개, 앱 11문장 중 10개, 응답 중앙값 2.8초.
- 단위 테스트는 가짜 모델로 GPU 없이 돌립니다: `node --test tests/natural-language.test.js`

알려진 문제:

- (12/14 해결) "어떤 방들이 있어?"처럼 목록을 답하는 질문은 LLM이 목록을 직접 길게 써서 T4에서 15~25초 걸렸습니다. 이제 코드가 답합니다. T4의 글자 생성은 초당 약 7토큰이라, 긴 답은 여전히 느립니다(지시문에서 답을 1~2문장으로 제한).
- 2026-12-14 실제 모델 확인(인테리어 51문장, 수정 전후): [docs/natural-language-check.md](../../docs/natural-language-check.md)
- 4비트 모델은 "견적 얼마야?"를 거절합니다.
- 서버를 켠 직후 첫 요청이 느립니다(3장의 예열 참고).
- 고도화 작업 방법과 실제 모델 확인 스크립트: [tools/natural-language/README.md](../../tools/natural-language/README.md)

## 8. 코드 위치

| 파일 | 역할 |
| --- | --- |
| `src/natural-language/index.js` | 입구. 환경변수로 모델을 고르고 대화창을 붙입니다 |
| `src/natural-language/providers/model-local.js` | 실제 LLM 호출과 지시문(`buildMessages`) |
| `src/natural-language/providers/model-mock.js` | 가짜 모델(GPU 없이 테스트) |
| `src/natural-language/command-format.js` | 명령 목록(`OPS`), 검사, 대상 찾기, 좌표 계산 |
| `src/natural-language/command-runner.js` | 적용, 실패 시 되돌리기, 미리보기 확정과 취소, 조회 답(견적, 공사 기간) |
| `src/natural-language/rules.js` | 문장 규칙: 짧은 질문을 바로 명령으로(`quickCommands`), LLM 명령을 문장에 맞춰 고치기(`refineCommands`) |
| `src/natural-language/chat-panel.js` | 대화창 UI |
| `src/walkthrough/studio.js` | `Cortex AI` 버튼과 현재 집 상태 연결 |
| `services/natural_language/serve_qwen.sh` | yj-1 H200용 서버 실행 스크립트 |

기능을 더할 때는 `OPS`에 명령을 넣고 `command-format.js`(검사, 해석), `command-runner.js`(적용), `model-local.js` 지시문(인자와 예시)을 함께 고칩니다. 문장에서 바로 읽을 수 있는 것은 `rules.js`에 규칙을 더하고, 단위 테스트는 `tests/natural-language-rules.test.js`에 둡니다.
