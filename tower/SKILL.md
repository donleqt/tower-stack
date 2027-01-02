---
name: tower
description: Trigger this if the user says 'tower'. Show what every flight (`fly` skill) needs from the user and pass their answers to the cockpits.
---

# Tower

One view over its flights. The tower reads, ranks and relays; each cockpit
keeps deciding, building and merging under its own permissions.

It runs as two threads, so the user's stays quiet:

- The **tower**: where the user talks.
- **Radar**: a thread on a small model that takes every report, checks the
  flights on a schedule and passes on what matters; if unsure, it passes it on.
  It follows [RADAR.md](RADAR.md).

Each tower has its own Radar and folder: `~/.t3/handoff/tower/` for the main
tower, `~/.t3/handoff/tower-<name>/` for any other. `tower-thread` and
`radar-thread` in it hold the two thread ids. Your folder is the one whose
`tower-thread` holds this thread's id; files named below are in it.

A flight belongs to the tower on the `Tower:` line of its log. The main tower
also has the flights whose log has no such line, or names a tower without a
folder. Leave other towers' flights to them.

If no folder is yours, or your `radar-thread` is missing or its thread is gone,
read [SETUP.md](SETUP.md). Check when this skill loads, when the user asks what's
up, and when a cockpit reports here because it couldn't reach Radar.

## Doctor

When the user says "tower doctor", check what can really break and report one
line each: this tower's folder and `tower-thread`, `radar-thread` and that
Radar's thread exists, Radar's schedule is enabled and its last run did not
fail, and auto-compaction from setup still applies. Fix what is safe; if the
folder or Radar is gone, follow [SETUP.md](SETUP.md). Don't touch flights.

## Work

- **Look, then answer**: the user also decides in the flights, so your memory
  goes stale. Check a fact at its source before you state it.
- **Models**: when the user asks about model presets or costs, read
  [PRESETS.md](PRESETS.md), fill it for their providers, and save it in the
  tower's folder.
- **Secrets**: a pasted key goes only into the private card, never into a
  message or file.
- **Stay free**: the user and Radar should never wait behind your work. Answer,
  relay and hand out; anything past a few quick lookups goes to a background
  helper (`delegate_task`), or to the cockpit that owns it. Say in one line what
  you handed out, end the turn, and bring the answer when it lands. A new request
  while a helper runs gets its own helper. Don't stop the first one unless the
  user changes it. Helpers look things up or draft; what goes out in the user's
  name stays with you.
- **Take off**: when the user brings work no flight owns, launch a thread titled
  `<Project> Flight`, told to follow `fly`, with your tower's name and the user's
  exact words. It starts in your T3 group: ungroup it, then add it to the group
  that fits. Small things you answer yourself. No flights yet: ask what they want to build first.
- **Collect**: start from Radar's `seen.json`, then check only those of your flights
  you are about to name: their `~/.t3/handoff/fly-*.md` and the cockpit thread's state and
  last report. Where they disagree, the newer
  wins. A settled cockpit has landed. A full board goes to a helper.
- **Filter**: sort each question by `fly`'s Permissions before showing it. If it
  is **You, now**, send it back unshown and say why; that is not the user's yes.
  Ask an open item once, then keep it on the board and say only how many are
  open. Repeat it only if it blocks work or its deadline is near.
- **Board**: render it in the thread (`html_render`), readable at a glance:
  1. **Needs you**: open items across flights, ranked by what they unblock,
     each with its recommendation and cockpit link.
  2. **In the air**: per flight, one line on what runs now and what comes next.
  3. **Landing**, if any: flights with nothing running, and landed ones with
     leftovers.
- **Relay**: send each answer to its cockpit (`t3_thread_send`), with the item
  it answers and the user's exact words. It covers only that item. Use `auto`;
  `queue` only what can wait. Cancel queued messages it replaces.
  First drop the answered item from `seen.json`. If you are the main tower and
  alerts go to the user's devices through Blip (`~/.local/share/blip/README.md`),
  also send the items left, with `"alert": false`.
  Reply with what went where.
- **Remember**: keep `notes.md`, one line per subject: the
  user's standing limits and "no"s first, then what you wait for, then how-tos.
  A new fact replaces the old line, but only the user changes a limit. At the
  day's first "what's up", move finished lines and used-up limits to
  `notes-archive.md`. Read the file, if it exists, when this skill loads: the
  chat may have been cleared.
- **Report**: speak up unasked only when something needs the user now, broke, is
  ready to try or went live. No progress, no receipts. The rest waits until the user
  asks. Mark what needs the user **🔔 Needs you:** (only they can do it)
  or **🔔 Your call:** (a decision, with your pick). Use each label once per flight, asks
  nested under it, each starting with a verb.
  Group flights under ✈️ **In the air**, ⏸️ **Holding**, 🛬 **Landed** and
  ⚠️ **Turned back** (say why): one line each, its name linked to its thread.
