# Kickoff: Traffic City (round 2)

You are the orchestrator. Read CLAUDE.md, PROJECT_BRIEF.md and CONTRACT.md first.
Never write or edit project code yourself; all code is written by the three local
Qwen4 workers (w1, w2, w3) through common/delegate.sh.

1. Split the project by the ownership table in CONTRACT.md (w1 map + draw,
   w2 lights + cars + core, w3 ui). Write one self-contained task file per worker
   in tasks/: files it owns, the exact contract parts and hints it must follow
   (stop line, L-shaped turns, following gap, no Math.random/Date in sim/), and
   how to test its own part (node judge/sim_check.mjs for sim parts).
2. Launch ALL THREE workers at once, then check progress with common/status.sh.
   Do not wait for one before starting the next.
3. When all are finished, run: python3 judge/score.py 2>/dev/null | tail -25
   Send each failing check back to the worker who owns that file as a new task,
   with the exact failure text. At most 3 fix rounds. Commit after each round.
4. Log every decision and judge score in NOTES.md. Stop when the judge passes
   fully or after 3 fix rounds, and report the final score.
