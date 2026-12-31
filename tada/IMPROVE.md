# Improve this skill

Keep two layers apart: SKILL.md decides what to prove and how to show it; the scripts
capture, mark and draw, and know nothing about the pull request.

**A new look**: settle it with the user on pictures first, then follow **The look**.

- Try it in a scratch copy of the skill, on a real app's screenshot inside a mock pull
  request page, in the page's light and dark theme.
- Start with a few clearly different directions. Once one is picked, change one thing a
  round, so you know what the user is choosing.
- Nothing you draw may look like part of the app's own UI.
- Keep the settled picture and its spec outside the repo. Once the look is in the skill, draw
  that spec again: it must match pixel by pixel.

**The look**: change `look.mjs`, or `draw.mjs` when a setting is not enough.

1. `node bench.mjs` redraws all samples and prints seconds a picture against the
   last run. Open the `compare.html` it names: approved beside now.
2. Show each changed picture alone to a fresh subagent: "What changed, what do the
   numbers mean, what is confusing?" Save its answer with
   `node bench.mjs score <sample> <0-10> <tokens> <why>`.
3. On the user's yes, `node bench.mjs approve`.

For clips, use `node bench-clips.mjs` the same way, without scores, after an edit to
any script.

**The decisions**: change the table in [SKILL.md](SKILL.md). Have a fresh subagent apply its part 1 to
the pull requests in `~/.tada/choices.md`, seeing neither the expected answers
nor the pull request's own evidence, then compare. The file is a table of pull
request, claim and format; when it is missing, draft one from ten merged pull
requests and let the user correct it.

**The making**: give a fresh subagent of the default model this skill without
`samples/*.json`, and three fixed changes on `samples/demo.html`: `#before` to
`#after`, `#tight` to `#roomy`, `#icon-before` to `#icon-after`. Tell it what each
change is, not what to mark or how many pictures. For clips: without `samples/clips`,
`#done-before` to `#done-after`, and say that a clip is wanted. Try the next model up
only where it fails. A fresh reader says what changed in each picture, and you check
that every note is true.

Add each run of these two to `~/.tada/runs.md`: date, skill commit, part, model,
passed of total, tokens, minutes, misses. A wrong claim or a false note is a fail.

Public samples use `samples/demo.html`. For a real app, copy a spec with its
`.png` and `.boxes.json` files to `~/.tada/samples`; it never enters the repo.
