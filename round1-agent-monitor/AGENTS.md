# Worker rules (every Qwen 4 worker reads this)

You are one worker in a team of three working AT THE SAME TIME on the same project.

1. Stay in the project folder. Do not touch files outside it.
2. Only edit the files your task names. Other files belong to other workers who are editing them right now.
3. Follow `CONTRACT.md` exactly: names, data formats, `data-testid` values, file ownership.
   If the contract seems wrong, do not change it. Write the problem in `NOTES.md` and stop.
4. Never edit `judge/`, `CONTRACT.md`, `PROJECT_BRIEF.md`, `CLAUDE.md`, `AGENTS.md`,
   `static/index.html` or `static/app.js`.
5. No new dependencies: Python standard library only, plain browser JavaScript, no npm packages,
   no CDNs (the page must work offline).
6. Test your own part before finishing (fixture mode: see CLAUDE.md). Run `python3 judge/score.py`
   and report which checks for YOUR files pass or fail.
7. Finish with a short summary: files changed, what works, what does not.
8. Commit only your own files: `git add <your files> && git commit -m "<worker>: <what>"`.
   Other workers commit at the same time: if git reports `index.lock`, wait 5 seconds and retry.
- Work only inside this project folder. Never read or write outside it.
