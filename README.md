# Claude Code + Army of Qwen4: 3 Local Agents on One 16GB GPU

![Tested on](https://img.shields.io/badge/TESTED%20ON-RTX%205060%20Ti%2016GB-76b900?style=for-the-badge&logo=nvidia&logoColor=white)
![Model](https://img.shields.io/badge/MODEL-Qwen4%2035B--A3B-6f42c1?style=for-the-badge)
![Engine](https://img.shields.io/badge/ENGINE-Basalt-2ea44f?style=for-the-badge)
![Workers](https://img.shields.io/badge/WORKERS-Pi%20%C3%973-1f6feb?style=for-the-badge)
![Orchestrator](https://img.shields.io/badge/ORCHESTRATOR-Claude%20Code-D97757?style=for-the-badge)
[![Subscribe](https://img.shields.io/badge/SUBSCRIBE-NETWORK%20CODER-ff0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/@networkcoder)

Claude Code plans the work. Three Qwen4 agents write the code at the same time, on one 16GB card. A judge checks every result.

**Result: two working apps, 0 lines of project code from Claude, all three workers writing in parallel.**

This repo has everything from the video: the delegate script, the rule files, both contracts, both judges, the real task files Claude wrote, and the finished apps exactly as the local workers built them. The video shows how it all runs together, including the gridlock bug and how the team fixed it, so watch it first.

[![Video](https://img.shields.io/badge/WATCH%20THE%20VIDEO-NetworkCoder-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/watch?v=_WzUqLoM_MQ)

---

## How it works

```
Claude Code (cloud orchestrator)     reads the project, writes task files, runs the judge, never writes code
        │  common/delegate.sh + tasks/*.md
        ▼
Pi coding agents  w1  w2  w3          each a separate process, own files, own log
        │  OpenAI-compatible API
        ▼
Basalt engine (--max-running 3)       one model, three requests served at once, 64K context each
        │
        ▼
Qwen4-35B-A3B on RTX 5060 Ti 16GB     mixture-of-experts, ~3B parameters active per token
```

| Piece | File | Job |
|---|---|---|
| Orchestrator rules | `CLAUDE.md` | Never write code. Split the work, start all workers at once, run the judge, send failures back to the file owner, at most 3 fix rounds, log decisions in `NOTES.md`. |
| Worker rules | `AGENTS.md` | Only touch your own files. Stay inside the project folder. |
| Contract | `CONTRACT.md` | Every file, every function, and who owns which file. |
| Judge | `judge/` | Fixed checks with real answers. A worker can't just say "done". |
| Bridge | `common/delegate.sh` | Starts one worker in the background and returns straight away. |

The key trick is one engine setting: Basalt serves several requests at once. With the default single slot, workers wait in line. With three slots, all three write together.

---

## Repo layout

```
common/
├── delegate.sh        starts one Pi worker in the background, logs to logs/
├── view.py            turns Pi's JSON output into readable live lines
├── status.sh          which workers are running + last lines of each log
└── layout.sh          the tmux layout from the video (Claude left, 3 workers right)
round1-agent-monitor/  live dashboard of the AI team (GPU, speed, worker cards, events)
round2-traffic-city/   6x6 traffic simulator with lights, cars, routing and a HUD
examples/
├── round1_task_files/ the three task files Claude wrote in round 1
└── round2_task_files/ round 2 tasks, plus w2-fix1-gridlock.md (the fix task)
```

Each round folder has `PROJECT_BRIEF.md`, `CONTRACT.md`, `CLAUDE.md`, `AGENTS.md`, `judge/`, and the app code written by the workers.

▶ Want to try it yourself? Delete the app code in a round folder, keep the brief, contract, rules and judge, and let your own team build it.

---

## Setup

### 1. Basalt (the engine)

Get Basalt from its [GitHub page](https://github.com/jesdga95/basalt) and load Qwen4-35B-A3B (NVFP4). Basalt targets NVIDIA Blackwell cards (RTX 50 series). Settings used in the video:

- `--max-running 3`: three requests at once
- 64K context per request: the round 2 simulation worker used almost all of it
- int8 KV cache, so the model plus three full contexts fit in 16GB

Follow the Basalt README for the exact launch command for your version. About 32GB of system RAM was in use, so plan for 64GB in a home PC.

### 2. Pi (the workers)

Install the [Pi coding agent](https://github.com/earendil-works/pi) and add Basalt as an OpenAI-compatible provider (see Pi's docs). Then tell the delegate script how to start it:

```bash
export PI_CMD='pi --session-dir logs/sessions --provider basalt --model Qwen4-35B-A3B'
export BASALT_URL='http://127.0.0.1:8080/v1'   # your Basalt endpoint
```

Set a git name on the machine, or the workers' commits will fail:

```bash
git config --global user.name "worker" && git config --global user.email "worker@local"
```

### 3. Judges

Node 22 and Python 3, plus Playwright for the page checks:

```bash
pip install playwright && playwright install --with-deps chromium
```

### 4. Run a round

```bash
cd round2-traffic-city
cp -r ../common .            # delegate.sh needs to sit in the project folder
git init && git add -A && git commit -m "start"
claude                       # start Claude Code in this folder
```

Give Claude one message, for example: *"Read CLAUDE.md, CONTRACT.md and PROJECT_BRIEF.md, then build the project with three workers."* Then take your hands off the keyboard.

Watch the workers live:

```bash
bash common/layout.sh        # tmux: Claude + three worker panes + GPU + events
bash common/status.sh        # quick check of who is running
```

---

## Results from the video

| | Round 1: Agent Monitor | Round 2: Traffic City |
|---|---|---|
| Judge | **41/41**, first try | 43/47 first pass, **47/47** after one fix |
| Workers finished | 1:46 / 2:07 / 2:24 | 1:32 / 3:00 / 6:44 |
| Fix round | none | 69 s (gridlock fix) |
| Code by Claude | 0 lines | 0 lines |
| Extra | | 200 cars at 60 fps, no errors |

**Speed on one RTX 5060 Ti 16GB** (same prompt, median of 3 runs): one request alone about 280 tok/s, three at once about 297 tok/s in total. On the live dashboard, three workers writing together peaked at **416.6 tok/s** with the GPU at 99%.

**Honest note:** each worker is slower when all three run. The win is that the team gets more done and nobody waits in line, so this pays off on bigger jobs, not on one quick question.

---

## Gotchas

- **16GB = 3 workers.** The model plus three full contexts fill the card.
- **Give it enough context.** The round 2 simulation worker reached 57K tokens. A short default context would have failed.
- **Stream worker output** (`view.py`) so you can spot a stuck worker early.
- **Make the judge fail loudly**, so a missing file is a clear fail, not a crash.
- **Keep secrets out of the project folder.** The coding runs locally, but Claude reads the project, the tasks and the results.

---

## Notes

- Results are from one machine. Your card, RAM and engine version will change the numbers.
- Engines and agents in this space update often; check each project's latest docs.
- Tried it on your own card? Open an issue with your GPU, how many workers you ran, and your judge score.

**If this saved you time, a ⭐ on the repo and a sub on [Network Coder](https://www.youtube.com/@networkcoder) help a lot.**
