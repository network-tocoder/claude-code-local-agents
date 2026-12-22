#!/usr/bin/env bash
# status.sh - which workers are running, and the last lines of each log.
# Usage: common/status.sh [lines]   (default 5)
N="${1:-5}"
shopt -s nullglob
for log in logs/w*.log; do
  W=$(basename "$log" .log)
  if [ -f "logs/$W.pid" ] && kill -0 "$(cat "logs/$W.pid")" 2>/dev/null; then S="RUNNING"; else S="finished"; fi
  echo "=== $W  [$S] ==="
  tail -n "$N" "$log"
done
echo "=== last events ==="
tail -n 10 logs/events.log 2>/dev/null
