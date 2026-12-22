#!/usr/bin/env bash
# layout.sh - recording layout in a new tmux window, run from the project folder.
#   left:   Claude Code (orchestrator)      right: w1 / w2 / w3 live streams
#   bottom-left: GPU + engine + events
# Usage: bash common/layout.sh
P="$PWD"; mkdir -p logs; touch logs/w1.log logs/w2.log logs/w3.log logs/events.log
L=$(tmux new-window -P -F '#{pane_id}' -n team -c "$P")
R1=$(tmux split-window -h -P -F '#{pane_id}' -t "$L" -c "$P" "tail -n 30 -f logs/w1.log")
R2=$(tmux split-window -v -P -F '#{pane_id}' -t "$R1" -c "$P" "tail -n 30 -f logs/w2.log")
R3=$(tmux split-window -v -P -F '#{pane_id}' -t "$R2" -c "$P" "tail -n 30 -f logs/w3.log")
B=$(tmux split-window -v -l 9 -P -F '#{pane_id}' -t "$L" -c "$P" \
  "watch -t -n1 'nvidia-smi --query-gpu=memory.used,memory.total,utilization.gpu,power.draw --format=csv,noheader; echo; tail -n 5 logs/events.log | cut -c12-120'")
tmux select-layout -t "$L" -E 2>/dev/null
tmux set -t "$L" pane-border-status top
tmux select-pane -t "$L"  -T "orchestrator · Claude Code"
tmux select-pane -t "$R1" -T "w1 · Qwen4 (Pi)"; tmux select-pane -t "$R2" -T "w2 · Qwen4 (Pi)"
tmux select-pane -t "$R3" -T "w3 · Qwen4 (Pi)"; tmux select-pane -t "$B"  -T "GPU · events"
tmux resize-pane -t "$R1" -x 45% 2>/dev/null
tmux select-pane -t "$L"
tmux send-keys -t "$L" "IS_SANDBOX=1 claude --dangerously-skip-permissions" C-m
