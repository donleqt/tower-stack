# Improve this skill

- **The look**: change `edit.html`, run `node bench.mjs`, and open the `compare.html` it names.
  Give each contact sheet alone to a fresh subagent with the question of part 5 of [RECORD.md](RECORD.md). Score the answer: what
  it does 4, for whom 3, nothing unclear 3. Save it with `node bench.mjs score <video> <0-10> <tokens> <why>`,
  which also takes a real video. On the user's yes, `node bench.mjs approve`.
- **The story**: change part 1 of SKILL.md and the lines of its kind. A fresh subagent writes only the spoken lines for each product in
  `~/.film/choices.md`, without seeing that file's answers. Then compare.
- **The making**: give a fresh subagent only this skill and a project it doesn't know. Add date,
  project, model, tokens, minutes and what went wrong to `~/.film/runs.md`.

## Known limits of the launch ad

- One regular voice, copied from 7 seconds of a made-up man. Nobody has compared it with other voices since.
- The agent can't hear: pitch, movement and line ends are measured, a robotic or odd read is not.
- Every ad starts from one sample, so two ads can look and sound alike. There is one tempo, 120 beats.
- A product without its own screen gets drawn pictures, which show less than the real app.
- Nothing checks for empty moments, covered text or a missing "where to get it" but the agent's eye.
- The music's scenes are moved by hand after each change of timing.
- Tried on two products, Blip and Tower Stack. No fresh agent has tried the current steps yet.
