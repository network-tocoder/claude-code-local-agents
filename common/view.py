#!/usr/bin/env python3
"""view.py - turn Pi's --mode json event stream into readable live lines.
Usage:  pi --mode json ... | python3 common/view.py w1 >> logs/w1.log
Thinking streams dim, answers stream white, tool calls cyan, results green/red."""
import sys, json
W = sys.argv[1] if len(sys.argv) > 1 else "w?"
DIM, CYAN, GRN, RED, YEL, BOLD, RST = "\033[2m", "\033[36m", "\033[32m", "\033[31m", "\033[33m", "\033[1m", "\033[0m"
out = sys.stdout
def w(s): out.write(s); out.flush()
def short(s, n=110):
    s = " ".join(str(s).split()); return s if len(s) <= n else s[:n - 1] + "…"
def tool_line(name, a):
    a = a or {}
    if name == "bash": arg = a.get("command", "")
    elif name in ("read", "write", "edit", "ls", "find", "grep"):
        arg = a.get("path") or a.get("file_path") or a.get("pattern") or ""
        if name == "grep" and a.get("pattern"): arg = f'"{a["pattern"]}" {a.get("path","")}'
    else: arg = json.dumps(a)
    return f"{CYAN}→ {name}{RST} {short(arg)}\n"
open_stream = None      # "thinking" | "text" | None
tokens_out = 0
w(f"{BOLD}{YEL}▶ {W} started{RST}\n")
for raw in sys.stdin:
    try: e = json.loads(raw)
    except Exception: continue
    t = e.get("type")
    if t == "message_update":
        ae = e.get("assistantMessageEvent", {}); at = ae.get("type", "")
        if at == "thinking_delta":
            if open_stream != "thinking": w(f"{DIM}💭 "); open_stream = "thinking"
            w(ae.get("delta", "").replace("\n", " "))
        elif at == "text_delta":
            if open_stream != "text":
                if open_stream: w(f"{RST}\n")
                open_stream = "text"
            w(ae.get("delta", ""))
        elif at.endswith("_end") and open_stream:
            w(f"{RST}\n"); open_stream = None
    elif t == "message_end":
        if open_stream: w(f"{RST}\n"); open_stream = None
        m = e.get("message", {}); role = m.get("role")
        if role == "assistant":
            for c in m.get("content", []):
                if c.get("type") == "toolCall": w(tool_line(c.get("name"), c.get("arguments")))
            tokens_out += (m.get("usage") or {}).get("output", 0)
        elif role == "toolResult":
            txt = " ".join(c.get("text", "") for c in m.get("content", []) if c.get("type") == "text")
            col, mark = (RED, "✗") if m.get("isError") else (GRN, "✓")
            w(f"  {col}{mark}{RST} {DIM}{short(txt or '(no output)', 100)}{RST}\n")
    elif t == "agent_end":
        if open_stream: w(f"{RST}\n"); open_stream = None
        w(f"{BOLD}{YEL}■ {W} finished · {tokens_out} tokens written{RST}\n")
if open_stream: w(f"{RST}\n")
