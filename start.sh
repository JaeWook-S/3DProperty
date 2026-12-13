#!/usr/bin/env bash
# Mac launcher. The GPU machine and start_api.sh are managed separately.
# Compatible with macOS /bin/bash 3.2; no GNU utilities are required.
set -euo pipefail

TASK_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$TASK_ROOT"
# Real path, so a server started from this folder is recognised even through a symlink.
TASK_REAL_ROOT="$(pwd -P)"

# The process listening on a port, and the folder it was started from (empty when unknown).
port_pid() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -n 1 || true; }
pid_folder() {
  [[ "$1" =~ ^[0-9]+$ ]] || return 0
  # lsof writes non-ASCII names (this checkout's Korean folders) as \xNN escapes unless the locale is UTF-8.
  # On network drives lsof appends the mount, e.g. "/path (host:/)".
  LC_ALL=en_US.UTF-8 lsof -a -p "$1" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | sed 's/ ([^()]*)$//' | head -n 1 || true
}
# Compared as files (device and inode), not as text: macOS stores a Korean folder name in one Unicode
# form (NFD) while a path typed in Terminal is often the other (NFC), and both open the same folder.
in_this_folder() {
  local TASK_CANDIDATE="$1"
  [[ -n "$TASK_CANDIDATE" ]] || return 1
  while true; do
    [[ "$TASK_CANDIDATE" -ef "$TASK_REAL_ROOT" ]] && return 0
    [[ "$TASK_CANDIDATE" == / || "$TASK_CANDIDATE" == . ]] && return 1
    TASK_CANDIDATE="$(dirname -- "$TASK_CANDIDATE")"
  done
}
# Whether a port's listener accepts other devices (*:port or 0.0.0.0:port) rather than only this Mac.
port_open_to_lan() {
  # Read lsof fully first: under pipefail an early-exiting grep -q could fail the pipe with SIGPIPE.
  TASK_LISTEN="$(lsof -nP -a -iTCP:"$1" -sTCP:LISTEN -Fn 2>/dev/null || true)"
  grep -Eq '^n(\*|0\.0\.0\.0|\[::\]):[0-9]+$' <<<"$TASK_LISTEN"
}
# The Mac's address on the Wi-Fi (or wired LAN), for the tablet.
lan_address() {
  for TASK_INTERFACE in en0 en1 en2 en3 en4 en5 en6 en7 en8; do
    TASK_ADDRESS="$(ipconfig getifaddr "$TASK_INTERFACE" 2>/dev/null || true)"
    if [[ -n "$TASK_ADDRESS" ]]; then echo "$TASK_ADDRESS"; return; fi
  done
}

stop_servers() {
  for TASK_PORT in 5173 5185; do
    TASK_PID="$(port_pid "$TASK_PORT")"
    if [[ -z "$TASK_PID" ]]; then echo "[포트 $TASK_PORT] 켜진 서버가 없습니다."; continue; fi
    TASK_FOLDER="$(pid_folder "$TASK_PID")"
    if [[ -n "$TASK_FOLDER" ]] && in_this_folder "$TASK_FOLDER"; then
      kill -TERM "$TASK_PID" 2>/dev/null || true
      echo "[포트 $TASK_PORT] 이 폴더에서 띄운 서버를 껐습니다."
    else
      echo "[포트 $TASK_PORT] 다른 곳(${TASK_FOLDER:-확인 불가})에서 띄운 서버라 끄지 않습니다. 그 터미널에서 Ctrl+C로 끄세요."
    fi
  done
}

if [[ "${1:-}" == --help ]]; then
  echo '사용법: bash start.sh [--mobile | --stop]'
  echo 'GPU 서버 API를 확인해 SSH 터널(선택) + 3D(5173) + 웹(5185)을 실행합니다.'
  echo '기본은 이 Mac에서만 접속됩니다. --mobile은 같은 Wi-Fi의 태블릿·휴대폰도 접속하게 열고 그 주소를 알려 줍니다.'
  echo 'runyour.env에 RUNYOUR_LLM_HOST가 있으면 LLM 서버도 연결해 Cortex AI가 실제 모델로 답합니다.'
  echo '서버 API가 없으면 이미지 미리보기·JSON·3D는 유지하고 모델 측정만 건너뜁니다.'
  echo '설정: services/furniture_pipeline/runyour.env / 종료: Ctrl+C 또는 bash start.sh --stop'
  exit 0
fi
if [[ "$#" == 1 && "$1" == --stop ]]; then stop_servers; exit 0; fi
# --mobile: the same launcher, with both webs also open to other devices on the Wi-Fi.
TASK_MOBILE=0
if [[ "$#" == 1 && "$1" == --mobile ]]; then TASK_MOBILE=1; shift; fi
[[ "$#" == 0 ]] || { echo '사용법: bash start.sh [--mobile | --stop]' >&2; exit 1; }
if [[ "$TASK_MOBILE" == 1 ]]; then TASK_DEV_SCRIPT='dev:mobile'; else TASK_DEV_SCRIPT='dev'; fi

# Which commit this folder runs, so the team can tell at a glance whether everyone is on the same version.
TASK_VERSION=''
if command -v git >/dev/null && git -C "$TASK_ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  TASK_VERSION="$(git -C "$TASK_ROOT" log -1 --format='%h (%cd) %s' --date=format:'%m/%d %H:%M' 2>/dev/null || true)"
  echo "[버전] $TASK_VERSION"
  echo '  최신인지 확인하려면 먼저 git pull 을 하세요.'
fi

for TASK_COMMAND in node npm; do
  command -v "$TASK_COMMAND" >/dev/null || {
    echo 'Node.js가 필요합니다. https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.' >&2
    exit 1
  }
done
for TASK_COMMAND in curl lsof; do
  command -v "$TASK_COMMAND" >/dev/null || { echo "$TASK_COMMAND 명령이 필요합니다." >&2; exit 1; }
done
# package.json engines: node >= 20.19
TASK_NODE_VERSION="$(node -p 'process.versions.node')"
TASK_NODE_MAJOR="${TASK_NODE_VERSION%%.*}"
TASK_NODE_MINOR="${TASK_NODE_VERSION#*.}"; TASK_NODE_MINOR="${TASK_NODE_MINOR%%.*}"
if (( TASK_NODE_MAJOR < 20 || ( TASK_NODE_MAJOR == 20 && TASK_NODE_MINOR < 19 ) )); then
  echo "Node.js $TASK_NODE_VERSION 은(는) 너무 오래됐습니다. 20.19 이상(LTS 권장)을 https://nodejs.org 에서 설치하세요." >&2
  exit 1
fi
# A fresh clone has no node_modules, and a pulled lockfile change makes the
# old install stale. Both cases install exactly what package-lock.json pins.
for TASK_DIRECTORY in "$TASK_ROOT" "$TASK_ROOT/apps/web"; do
  if [[ ! -x "$TASK_DIRECTORY/node_modules/.bin/vite" || \
        "$TASK_DIRECTORY/package-lock.json" -nt "$TASK_DIRECTORY/node_modules/.package-lock.json" ]]; then
    if [[ "$TASK_DIRECTORY" == "$TASK_ROOT" ]]; then TASK_LABEL='3D 뷰어'; else TASK_LABEL='지도 웹(apps/web)'; fi
    echo "[설치] $TASK_LABEL 패키지를 설치합니다. 처음 한 번만 1~2분 걸려요…"
    (cd "$TASK_DIRECTORY" && npm ci --no-audit --no-fund) || {
      echo "패키지 설치에 실패했습니다. 인터넷 연결을 확인한 뒤 다시 실행하세요." >&2
      exit 1
    }
  fi
done

# Each background service gets its own process group, including npm's Vite child.
# Cleanup never touches processes that were already running before this script.
set -m
TASK_OWNED_PIDS=''
TASK_TUNNEL_PID=''
TASK_LLM_TUNNEL_PID=''
TASK_VIEWER_PID=''
TASK_WEB_PID=''

cleanup() {
  TASK_EXIT_CODE=$?
  trap - EXIT INT TERM
  for TASK_PID in $TASK_OWNED_PIDS; do
    kill -TERM -- "-$TASK_PID" 2>/dev/null || true
  done
  # Bound shutdown even if a child ignores SIGTERM.
  for TASK_ATTEMPT in {1..20}; do
    TASK_REMAINING=0
    for TASK_PID in $TASK_OWNED_PIDS; do
      if kill -0 -- "-$TASK_PID" 2>/dev/null; then TASK_REMAINING=1; fi
    done
    [[ "$TASK_REMAINING" == 1 ]] || break
    sleep 0.1
  done
  for TASK_PID in $TASK_OWNED_PIDS; do
    kill -KILL -- "-$TASK_PID" 2>/dev/null || true
    wait "$TASK_PID" 2>/dev/null || true
  done
  exit "$TASK_EXIT_CODE"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

mkdir -p "$TASK_ROOT/runtime/dev"
TASK_LOG_DIR="$(mktemp -d "$TASK_ROOT/runtime/dev/run.XXXXXX")"
TASK_MEASUREMENT_ENABLED=0
TASK_LOCAL_API_PORT=8000
TASK_LLM_ENABLED=0
TASK_LOCAL_LLM_PORT=8001

listening() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

health_ready() {
  node -e 'try { const h = JSON.parse(process.argv[1]); process.exit(h.status === "ok" && h.ready === true ? 0 : 1); } catch { process.exit(1); }' "$1"
}

local_api_ready() {
  TASK_HEALTH="$(curl --fail --silent --show-error --noproxy '*' --max-time 2 \
    "http://127.0.0.1:$TASK_LOCAL_API_PORT/health" 2>/dev/null)" || return 1
  health_ready "$TASK_HEALTH"
}

valid_port() {
  [[ "$1" =~ ^[0-9]{1,5}$ ]] && (( 10#$1 > 0 && 10#$1 <= 65535 ))
}

retire_pid() {
  # Do not retain an exited PID for hours: the OS could reuse its process group.
  kill -TERM -- "-$1" 2>/dev/null || true
  for TASK_ATTEMPT in {1..20}; do
    kill -0 -- "-$1" 2>/dev/null || break
    sleep 0.1
  done
  kill -KILL -- "-$1" 2>/dev/null || true
  wait "$1" 2>/dev/null || true
  TASK_RETAINED_PIDS=''
  for TASK_PID in $TASK_OWNED_PIDS; do
    if [[ "$TASK_PID" != "$1" ]]; then TASK_RETAINED_PIDS="$TASK_RETAINED_PIDS $TASK_PID"; fi
  done
  TASK_OWNED_PIDS="$TASK_RETAINED_PIDS"
}
retire_tunnel() { retire_pid "$TASK_TUNNEL_PID"; TASK_TUNNEL_PID=''; }
retire_llm_tunnel() { retire_pid "$TASK_LLM_TUNNEL_PID"; TASK_LLM_TUNNEL_PID=''; }

# BatchMode never asks about host keys, so a newly rented server is refused until its key is accepted once.
host_key_hint() {
  if grep -q 'REMOTE HOST IDENTIFICATION HAS CHANGED' "$1" 2>/dev/null; then
    echo "  이 주소의 서버 키가 바뀌었습니다(서버를 새로 빌린 경우). 먼저 ssh-keygen -R $5 를 실행하세요."
  fi
  if grep -q 'Host key verification failed' "$1" 2>/dev/null; then
    echo "  처음 접속하는 서버면 터미널에서 한 번 접속해 yes를 입력한 뒤 다시 실행하세요: ssh -i \"$2\" -p $3 $4"
  fi
}

connect_measurement() {
  TASK_CONFIG="$TASK_ROOT/services/furniture_pipeline/runyour.env"
  if [[ ! -f "$TASK_CONFIG" ]] || ! command -v ssh >/dev/null; then
    echo '[웹 전용] SSH 설정이 없어 가구 모델 측정을 건너뜁니다.'
    return
  fi
  # This is the same user-owned shell configuration used by furniture:tunnel.
  source "$TASK_CONFIG"
  if [[ -z "${RUNYOUR_HOST:-}" || "${RUNYOUR_HOST:-}" == YOUR_SSH_HOST || \
        -z "${RUNYOUR_USER:-}" || ! -f "${RUNYOUR_PEM:-}" ]]; then
    echo '[웹 전용] runyour.env의 호스트·사용자·PEM 경로를 확인하세요.'
    return
  fi
  for TASK_PORT in "${RUNYOUR_SSH_PORT:-22}" "${RUNYOUR_LOCAL_API_PORT:-8000}" "${RUNYOUR_REMOTE_API_PORT:-8000}"; do
    if ! valid_port "$TASK_PORT"; then
      echo '[웹 전용] runyour.env의 포트는 1~65535여야 합니다.'
      return
    fi
  done
  TASK_LOCAL_API_PORT="$((10#${RUNYOUR_LOCAL_API_PORT:-8000}))"
  TASK_REMOTE_API_PORT="$((10#${RUNYOUR_REMOTE_API_PORT:-8000}))"
  TASK_SSH_PORT="$((10#${RUNYOUR_SSH_PORT:-22}))"
  if [[ "$TASK_LOCAL_API_PORT" == 5173 || "$TASK_LOCAL_API_PORT" == 5185 ]]; then
    echo '[웹 전용] API 터널 포트는 웹 포트(5173·5185)와 달라야 합니다.'
    TASK_LOCAL_API_PORT=8000
    return
  fi
  chmod 400 "$RUNYOUR_PEM"
  TASK_SSH_OPTIONS=(-i "$RUNYOUR_PEM" -p "$TASK_SSH_PORT"
    -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes
    -o ConnectTimeout=4 -o ConnectionAttempts=1
    -o ServerAliveInterval=3 -o ServerAliveCountMax=2)
  TASK_SSH_TARGET="$RUNYOUR_USER@$RUNYOUR_HOST"

  echo '[확인] GPU 서버 접속과 측정 API를 확인합니다…'
  if ! TASK_REMOTE_HEALTH="$(ssh "${TASK_SSH_OPTIONS[@]}" "$TASK_SSH_TARGET" \
    "curl --fail --silent --show-error --noproxy '*' --max-time 5 http://127.0.0.1:$TASK_REMOTE_API_PORT/health" \
    2>"$TASK_LOG_DIR/gpu-check.log")"; then
    echo '[웹 전용] GPU 서버에 접속할 수 없거나 API가 응답하지 않습니다. 터널을 켜지 않습니다.'
    host_key_hint "$TASK_LOG_DIR/gpu-check.log" "$RUNYOUR_PEM" "$TASK_SSH_PORT" "$TASK_SSH_TARGET" "$RUNYOUR_HOST"
    return
  fi
  if ! health_ready "$TASK_REMOTE_HEALTH"; then
    echo '[웹 전용] GPU 서버의 모델 환경이 준비되지 않았습니다. 터널을 켜지 않습니다.'
    return
  fi

  if listening "$TASK_LOCAL_API_PORT"; then
    if local_api_ready; then
      echo "[측정 연결] 기존 터널/API(포트 $TASK_LOCAL_API_PORT)를 재사용합니다."
      TASK_MEASUREMENT_ENABLED=1
    else
      echo "[웹 전용] API 포트 $TASK_LOCAL_API_PORT 를 다른 프로세스가 사용 중입니다. 기존 프로세스는 종료하지 않습니다."
    fi
    return
  fi

  ssh -N "${TASK_SSH_OPTIONS[@]}" -o ExitOnForwardFailure=yes \
    -L "127.0.0.1:$TASK_LOCAL_API_PORT:127.0.0.1:$TASK_REMOTE_API_PORT" \
    "$TASK_SSH_TARGET" >"$TASK_LOG_DIR/tunnel.log" 2>&1 &
  TASK_TUNNEL_PID=$!
  TASK_OWNED_PIDS="$TASK_OWNED_PIDS $TASK_TUNNEL_PID"
  for TASK_ATTEMPT in {1..20}; do
    if local_api_ready; then
      TASK_MEASUREMENT_ENABLED=1
      echo '[측정 연결] SSH 터널이 연결됐습니다. 가구 모델 측정을 사용할 수 있습니다.'
      return
    fi
    kill -0 "$TASK_TUNNEL_PID" 2>/dev/null || break
    sleep 0.25
  done
  retire_tunnel
  echo '[웹 전용] 터널 연결에 실패했습니다. 웹과 3D만 실행합니다.'
}

llm_ready() {
  TASK_MODELS="$(curl --fail --silent --show-error --noproxy '*' --max-time 3 \
    "http://127.0.0.1:$TASK_LOCAL_LLM_PORT/v1/models" 2>/dev/null)" || return 1
  [[ "$TASK_MODELS" == *'"object":"list"'* ]]
}

# Optional Cortex AI server (vLLM on port 8001). Without RUNYOUR_LLM_HOST the chat keeps its fake model.
connect_llm() {
  TASK_CONFIG="$TASK_ROOT/services/furniture_pipeline/runyour.env"
  [[ -f "$TASK_CONFIG" ]] && command -v ssh >/dev/null || return 0
  source "$TASK_CONFIG"
  [[ -n "${RUNYOUR_LLM_HOST:-}" ]] || return 0
  TASK_LLM_PEM="${RUNYOUR_LLM_PEM:-${RUNYOUR_PEM:-}}"
  if [[ -z "${RUNYOUR_USER:-}" || ! -f "$TASK_LLM_PEM" ]]; then
    echo '[Cortex AI] runyour.env의 사용자와 LLM PEM 경로를 확인하세요. 가짜 모델로 실행합니다.'
    return
  fi
  for TASK_PORT in "${RUNYOUR_SSH_PORT:-22}" "${RUNYOUR_LLM_LOCAL_PORT:-8001}" "${RUNYOUR_LLM_REMOTE_PORT:-8001}"; do
    if ! valid_port "$TASK_PORT"; then
      echo '[Cortex AI] runyour.env의 LLM 포트는 1~65535여야 합니다. 가짜 모델로 실행합니다.'
      return
    fi
  done
  TASK_LOCAL_LLM_PORT="$((10#${RUNYOUR_LLM_LOCAL_PORT:-8001}))"
  TASK_REMOTE_LLM_PORT="$((10#${RUNYOUR_LLM_REMOTE_PORT:-8001}))"
  TASK_LLM_SSH_PORT="$((10#${RUNYOUR_SSH_PORT:-22}))"
  if [[ "$TASK_LOCAL_LLM_PORT" == 5173 || "$TASK_LOCAL_LLM_PORT" == 5185 || "$TASK_LOCAL_LLM_PORT" == "$TASK_LOCAL_API_PORT" ]]; then
    echo '[Cortex AI] LLM 터널 포트는 웹 포트(5173, 5185)나 가구 API 포트와 달라야 합니다. 가짜 모델로 실행합니다.'
    return
  fi
  chmod 400 "$TASK_LLM_PEM"
  TASK_LLM_SSH_OPTIONS=(-i "$TASK_LLM_PEM" -p "$TASK_LLM_SSH_PORT"
    -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes
    -o ConnectTimeout=4 -o ConnectionAttempts=1
    -o ServerAliveInterval=3 -o ServerAliveCountMax=2)
  TASK_LLM_SSH_TARGET="$RUNYOUR_USER@$RUNYOUR_LLM_HOST"

  echo '[확인] Cortex AI(LLM) 서버를 확인합니다…'
  if ! TASK_REMOTE_MODELS="$(ssh "${TASK_LLM_SSH_OPTIONS[@]}" "$TASK_LLM_SSH_TARGET" \
    "curl --fail --silent --show-error --noproxy '*' --max-time 5 http://127.0.0.1:$TASK_REMOTE_LLM_PORT/v1/models" \
    2>"$TASK_LOG_DIR/llm-check.log")"; then
    echo '[Cortex AI] LLM 서버에 접속할 수 없거나 모델이 응답하지 않습니다. 가짜 모델로 실행합니다.'
    host_key_hint "$TASK_LOG_DIR/llm-check.log" "$TASK_LLM_PEM" "$TASK_LLM_SSH_PORT" "$TASK_LLM_SSH_TARGET" "$RUNYOUR_LLM_HOST"
    return
  fi
  if [[ "$TASK_REMOTE_MODELS" != *'"object":"list"'* ]]; then
    echo '[Cortex AI] LLM 서버의 모델이 아직 준비되지 않았습니다. 가짜 모델로 실행합니다.'
    return
  fi

  if listening "$TASK_LOCAL_LLM_PORT"; then
    if llm_ready; then
      echo "[Cortex AI] 기존 LLM 터널(포트 $TASK_LOCAL_LLM_PORT)을 재사용합니다."
      TASK_LLM_ENABLED=1
    else
      echo "[Cortex AI] 포트 $TASK_LOCAL_LLM_PORT 를 다른 프로세스가 사용 중입니다. 기존 프로세스는 종료하지 않고 가짜 모델로 실행합니다."
    fi
    return
  fi

  ssh -N "${TASK_LLM_SSH_OPTIONS[@]}" -o ExitOnForwardFailure=yes \
    -L "127.0.0.1:$TASK_LOCAL_LLM_PORT:127.0.0.1:$TASK_REMOTE_LLM_PORT" \
    "$TASK_LLM_SSH_TARGET" >"$TASK_LOG_DIR/llm-tunnel.log" 2>&1 &
  TASK_LLM_TUNNEL_PID=$!
  TASK_OWNED_PIDS="$TASK_OWNED_PIDS $TASK_LLM_TUNNEL_PID"
  for TASK_ATTEMPT in {1..20}; do
    if llm_ready; then
      TASK_LLM_ENABLED=1
      echo '[Cortex AI] LLM 서버에 연결됐습니다. 대화창이 실제 모델로 답합니다.'
      return
    fi
    kill -0 "$TASK_LLM_TUNNEL_PID" 2>/dev/null || break
    sleep 0.25
  done
  retire_llm_tunnel
  echo '[Cortex AI] LLM 터널 연결에 실패했습니다. 가짜 모델로 실행합니다.'
}

web_ready() {
  TASK_PAGE="$(curl --fail --silent --noproxy '*' --max-time 2 "http://127.0.0.1:$1/" 2>/dev/null)" || return 1
  [[ "$TASK_PAGE" == *"$2"* ]]
}

start_web() {
  TASK_NAME="$1" TASK_PORT="$2" TASK_DIRECTORY="$3" TASK_MARKER="$4" TASK_LOG_NAME="$5"
  TASK_LATEST_PID=''
  if listening "$TASK_PORT"; then
    # A server started from another folder (an older clone or the shared server copy) shows that folder's version.
    TASK_FOLDER="$(pid_folder "$(port_pid "$TASK_PORT")")"
    if [[ -n "$TASK_FOLDER" ]] && ! in_this_folder "$TASK_FOLDER"; then
      echo "[$TASK_NAME] 포트 $TASK_PORT 를 다른 폴더($TASK_FOLDER)에서 띄운 서버가 쓰고 있습니다." >&2
      echo '  그대로 쓰면 그 폴더의 예전 버전이 뜹니다. 그 서버를 끈 뒤 다시 실행하세요.' >&2
      exit 1
    fi
    if web_ready "$TASK_PORT" "$TASK_MARKER"; then
      # A reused server keeps the reach it was started with, so it must match this run's mode.
      if [[ "$TASK_MOBILE" == 1 ]] && ! port_open_to_lan "$TASK_PORT"; then
        echo "[$TASK_NAME] 이미 켜진 서버(포트 $TASK_PORT)가 이 Mac에서만 열려 있어 태블릿에서 접속할 수 없습니다." >&2
        echo '  bash start.sh --stop 으로(또는 그 터미널에서 Ctrl+C로) 끈 뒤 다시 실행하세요.' >&2
        exit 1
      fi
      if [[ "$TASK_MOBILE" == 0 ]] && port_open_to_lan "$TASK_PORT"; then
        echo "[$TASK_NAME] 이미 켜진 서버(포트 $TASK_PORT)가 Wi-Fi에도 열려 있습니다(--mobile로 띄운 서버)." >&2
        echo '  이 Mac에서만 쓰려면 bash start.sh --stop 으로 끈 뒤 다시 실행하고, 태블릿도 쓰려면 bash start.sh --mobile 로 실행하세요.' >&2
        exit 1
      fi
      echo "[$TASK_NAME] 기존 서버(포트 $TASK_PORT)를 재사용합니다."
      echo '  실행 모드·프록시 설정까지 반영하려면 기존 npm run dev를 종료한 뒤 이 스크립트를 다시 실행하세요.'
      return
    fi
    echo "포트 $TASK_PORT 를 다른 서버가 사용 중입니다. 해당 포트를 확인해 주세요." >&2
    exit 1
  fi
  npm --prefix "$TASK_DIRECTORY" run "$TASK_DEV_SCRIPT" >"$TASK_LOG_DIR/$TASK_LOG_NAME.log" 2>&1 &
  TASK_LATEST_PID=$!
  TASK_OWNED_PIDS="$TASK_OWNED_PIDS $TASK_LATEST_PID"
  for TASK_ATTEMPT in {1..40}; do
    if web_ready "$TASK_PORT" "$TASK_MARKER"; then
      echo "[$TASK_NAME] http://127.0.0.1:$TASK_PORT/"
      return
    fi
    kill -0 "$TASK_LATEST_PID" 2>/dev/null || break
    sleep 0.25
  done
  echo "$TASK_NAME 시작에 실패했습니다. 로그: $TASK_LOG_DIR/$TASK_LOG_NAME.log" >&2
  tail -n 12 "$TASK_LOG_DIR/$TASK_LOG_NAME.log" >&2
  exit 1
}

connect_measurement
connect_llm
export FURNITURE_API_TARGET="http://127.0.0.1:$TASK_LOCAL_API_PORT"
export VITE_FURNITURE_MEASUREMENT_ENABLED="$TASK_MEASUREMENT_ENABLED"
if [[ "$TASK_LLM_ENABLED" == 1 ]]; then
  export VITE_NL_PROVIDER=local
  export VITE_NL_PROXY_TARGET="http://127.0.0.1:$TASK_LOCAL_LLM_PORT"
fi
start_web '3D 뷰어' 5173 "$TASK_ROOT" 'id="viewport"' viewer
TASK_VIEWER_PID="$TASK_LATEST_PID"
start_web '기존 웹' 5185 "$TASK_ROOT/apps/web" 'id="map-service"' web
TASK_WEB_PID="$TASK_LATEST_PID"

echo
echo '시작 완료: http://127.0.0.1:5185/'
if [[ "$TASK_MOBILE" == 1 ]]; then
  TASK_LAN_ADDRESS="$(lan_address)"
  if [[ -n "$TASK_LAN_ADDRESS" ]]; then
    echo "태블릿(같은 Wi-Fi): http://$TASK_LAN_ADDRESS:5185/"
  else
    echo '태블릿: 이 Mac의 Wi-Fi 주소를 찾지 못했습니다. 시스템 설정 > Wi-Fi > 세부사항의 IP 주소로 http://<IP 주소>:5185/ 를 여세요.'
  fi
  echo '  처음 한 번 macOS가 node의 수신 연결 허용을 물으면 허용하세요. 태블릿의 요청도 이 Mac을 거쳐 GPU 서버로 갑니다.'
  echo '  같은 Wi-Fi의 다른 기기도 접속할 수 있으니 믿을 수 있는 네트워크에서만 쓰세요. 학교·공용 Wi-Fi는 기기 간 접속을 막기도 합니다.'
fi
[[ -z "$TASK_VERSION" ]] || echo "버전: $TASK_VERSION"
if [[ "$TASK_MEASUREMENT_ENABLED" == 0 ]]; then
  echo '웹 전용 모드: 공간·3D·JSON·이미지 미리보기 사용 가능 / 모델 측정 불가'
fi
if [[ "$TASK_LLM_ENABLED" == 1 ]]; then
  echo "Cortex AI: LLM 서버 연결됨 (${RUNYOUR_LLM_HOST:-기존 터널})"
elif [[ -n "${RUNYOUR_LLM_HOST:-}" ]]; then
  echo 'Cortex AI: LLM 서버 연결 실패, 가짜 모델로 동작합니다. 위의 [Cortex AI] 안내를 확인하세요.'
fi
echo "로그: $TASK_LOG_DIR"
echo '이 터미널을 켜두세요. Ctrl+C로 이번에 실행한 웹·3D·터널만 종료합니다.'
echo '터미널을 닫아 버렸다면 같은 폴더에서 bash start.sh --stop 으로 끕니다.'

while true; do
  for TASK_PID in "$TASK_VIEWER_PID" "$TASK_WEB_PID"; do
    if [[ -n "$TASK_PID" ]] && ! kill -0 "$TASK_PID" 2>/dev/null; then
      echo "웹 서버가 종료됐습니다. 로그를 확인하세요: $TASK_LOG_DIR" >&2
      exit 1
    fi
  done
  if [[ -n "$TASK_TUNNEL_PID" ]] && ! kill -0 "$TASK_TUNNEL_PID" 2>/dev/null; then
    echo '[연결 해제] SSH 터널이 종료됐습니다. 웹은 유지하지만 모델 측정은 불가능합니다.'
    retire_tunnel
  fi
  if [[ -n "$TASK_LLM_TUNNEL_PID" ]] && ! kill -0 "$TASK_LLM_TUNNEL_PID" 2>/dev/null; then
    echo '[연결 해제] LLM 터널이 종료됐습니다. 웹은 유지하지만 Cortex AI가 답하지 못합니다. Ctrl+C 후 다시 실행하세요.'
    retire_llm_tunnel
  fi
  sleep 1
done
