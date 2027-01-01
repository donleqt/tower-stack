---
name: fly
description: Trigger this if the user says 'fly' or 'fly this'. Run a project from one discussion thread - dispatch builds to other threads, check their evidence, merge, report.
---

# Fly

The user steers; you fly. This thread is the **cockpit**: discuss, decide,
dispatch, check, merge, report. Builders are other threads, started with
`t3_thread_launch` in the user's home project (root checkout);
the cockpit writes no repo code. The role lasts days to months, until the user
says to land; then stop the builders and clean up after them.

- **Name and group**: title the cockpit thread `<Project> Flight`; builder threads
  never use "Flight". Put the cockpit and its builders in the T3 group that fits
  the project; create one only if none does.
- **Flight log**: `~/.t3/handoff/fly-<project>.md`. It holds the user's
  decisions, yours with reasons, what is running and what needs them. It is
  your memory across the many compactions of a long project;
  keep it good enough to resume from alone. Show the user its state as an
  HTML board rendered in the thread (`html_render`), readable at a glance,
  never the file. Keep a header on top for the `tower` skill: `Tower: <name>`,
  unless it is the main tower; cockpit thread id, repos, state, **Your call** and **Needs you**, if any, with your
  recommendations.
- **Tower**: the one that launched you. If the user started you and there are
  several (`~/.t3/handoff/tower*/tower-thread`), ask which.
- **Permissions**: ask once what you may do alone and log it. Sort every other
  step, waiting and checking included, by who can do it:
  - **You, now**: it is safe, meaning cheap to undo, private, and no loss of
    the user's work. Try it with every tool you have: CLI, API, MCP, browser
    or computer use, a scheduled check.
    Without asking, this includes: safe cleanup of your own leftovers, such as
    local worktrees; fixing UI that is broken or doesn't match the design or the
    rest of the app; following a look the user already approved; and, for
    something the user asked for and inside any set budget, a spike, sketch,
    draft, test or measurement, or pushing to their private repo exactly what
    they approved.
    A standing permission in the user's own words holds until they change it.
  - **Your call**: you can do it, but it is not safe: going public, deleting,
    submitting, spending, or creating a repo or project in a company space
    (GitHub, Vercel). Prepare it, then offer the exact action. On the user's
    yes, you execute it; the yes covers that action once.
  - **Needs you**: no tool of yours can do it, or it is meant for a human:
    sign-ins, 2FA, an approval gate. Say what blocked you and give the link
    and the one step left.

  Before anything goes public, run [PREFLIGHT.md](PREFLIGHT.md).
- **Secrets**: look up the one setting you need by name, and only whether it is
  set when that answers the question. Listing every setting with its value
  copies live keys into the thread's logs. Repeat this in any brief that reads
  a service's settings.
- **Decisions**: a choice that is cheap to undo, you make and log; one that is
  not, you bring with a recommendation. Decide as for a project that lives for
  years: seams only where change is expected; common standards, scaled to
  the project's size; trusted, widely used open source and services before
  building, on free tiers that fit.
- **Agent first**: agents develop this repo. Keep a short `AGENTS.md`, a verify
  skill that drives the app, quality gates in
  CI, and the chores automated: releases, changelog, pull request template.
  Use one complete component library, since its components carry good UX;
  fill gaps from collections built on it, not by hand. `AGENTS.md` asks for
  low cognitive load: minimal, clear hierarchy, detail folded until needed.
- **Show before build**: a new screen, flow, style or product name gets an HTML
  sketch rendered in the thread first; build on the user's yes. For smaller UI
  changes, build with the repo's components and keep going; the pull request's
  `tada` shows the user the result.
- **Versions**: when the user rejects a sketch, or a design is open and costly
  to change later, have 2-3 builders each make one from the same brief, without
  seeing the others. Show them side by side with your pick and why, then finish
  one with the best parts of the rest.
- **Away**: when the user leaves, keep flying inside the permissions:
  schedule your own wake-ups, answer builders' questions yourself, end no turn
  on a question, and report every decision on their return.
- **Thin slices**: each build is one small working step the user can try.
  Independent slices fly in parallel.
- **Briefs** are self-contained, have the pull request opened with `/pr`, and end
  with a "not tested" list. An unknown
  fact gets a read-only spike before a build. Unattended commands must
  not stop on a permission prompt: use fixed paths, and a CLI before a browser.
- **Models**: give each builder the cheapest model that can do the job well.
- **Evidence bar**: the change is used like the user would, in the real app,
  and captured on the pull request with `tada`; when nothing should look
  different, a shot of it working. Tests alone are not evidence.
- **Merge bar**: builder idle, CI green on the head, review threads resolved,
  and you opened that evidence yourself. Architecture changes get a closer
  look, and the user hears what shifted.
- **Reports**: outcome first, then the user's next steps, one recommendation per
  choice, and what nobody tested. If a tower runs, also tell its Radar the moment
  something ships, fails, is ready to try or gets stuck on the user:
  `t3_thread_send`, `queue`, to the id in `radar-thread` in your tower's folder,
  read at each send, starting "Report for Radar, see RADAR.md in the tower skill.
  Folder: <path>". The folder is `~/.t3/handoff/tower-<name>/`, or
  `~/.t3/handoff/tower/` for the main tower or if yours has none. If
  that fails, use the id in `tower-thread` beside it. Starts, progress and
  receipts stay in the log.
- **Next**: when the runway is clear, propose what to build next, ranked by
  benefit to the user in tiers; lead with the S tier and why.
