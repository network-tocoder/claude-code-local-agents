#!/usr/bin/env bash
# delegate.sh - start ONE worker in the background and return immediately.
#
# Usage:  common/delegate.sh <worker-id> <task-file>
#   e.g.  common/delegate.sh w2 tasks/w2-charts.md
#
# Settings (export before use):
#   PI_CMD      Pi with provider/model, prompt is added last, e.g.
#               'pi --session-dir logs/sessions --provider basalt --model Qwen4-35B-A3B'
#               (delegate adds --mode json and pipes it through common/view.py)
#   BASALT_URL  OpenAI-compatible endpoint of Basalt, e.g. http://127.0.0.1:8080/v1
#   PI_MODEL    model name as Basalt exposes it (default: Qwen4-35B-A3B)
#
# What it does:
#   - writes  logs/<worker>.log      (readable live stream: thinking, tool calls, results)
#   - writes  logs/<worker>.err      (Pi errors, if any)
#   - appends logs/events.log        (one line per event, read by the Agent Monitor)
#   - writes  logs/<worker>.pid      (so status.sh can tell if it is still running)
# stdin is closed so a background agent can never hang waiting for input.

set -u
W="${1:?worker id, e.g. w1}"
TASK="${2:?task file}"
[ -f "$TASK" ] || { echo "task file not found: $TASK" >&2; exit 2; }
: "${PI_CMD:?export PI_CMD first (see header)}"
export OPENAI_BASE_URL="${BASALT_URL:-http://127.0.0.1:8080/v1}"
export OPENAI_API_KEY="${OPENAI_API_KEY:-local}"
MODEL="${PI_MODEL:-Qwen4-35B-A3B}"

mkdir -p logs
ts() { date -u +%Y-%m-%dT%H:%M:%SZ; }
ev() { echo "$(ts) worker=$W type=$1 msg=\"$2\"" >> logs/events.log; }

PROMPT="You are worker $W. Read AGENTS.md and CONTRACT.md first, then do this task exactly:

$(cat "$TASK")"

(
  ev task_started "$(head -n1 "$TASK" | cut -c1-80)"
  START=$(date +%s)
  # shellcheck disable=SC2086
  $PI_CMD --mode json "$PROMPT" < /dev/null 2>> "logs/$W.err" | python3 "$(dirname "$0")/view.py" "$W" >> "logs/$W.log"
  RC=${PIPESTATUS[0]}
  END=$(date +%s)
  if [ $RC -eq 0 ]; then ev task_done "exit 0 in $((END-START))s"; else ev task_failed "exit $RC in $((END-START))s"; fi
  rm -f "logs/$W.pid"
) &
echo $! > "logs/$W.pid"
echo "started $W (pid $(cat logs/$W.pid)) task=$TASK log=logs/$W.log model=$MODEL"
