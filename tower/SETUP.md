# Tower setup

## Which tower

If no tower exists yet, this thread becomes the main one: go to First run. If
others exist and none is this thread, ask whether to add a tower, and its name, or
to move one here, and which. Recommend adding, unless the old tower's thread is
gone or settled: moving takes the tower away from it.

## First run

Propose this setup in one message and do all of it on one yes:

1. Create the tower's folder and save this thread's id in `tower-thread`.
2. Launch a thread titled "Radar", or "Radar <name>" for an added tower, on a small
   model at low effort, told to follow RADAR.md and which folder is its own. Save
   its id in `radar-thread`.
3. Have Radar schedule its own check, every 30 minutes in its thread with a fresh
   session, its folder in the prompt: you can't schedule into another thread.
4. Turn on auto-compaction for every agent client and provider in use, starting
   near 200k tokens, not a percentage of the model's window; confirm it applies,
   since some clients need a restart.
5. Run Radar's check once. The setup is done when it has answered.
6. For an added tower, propose which running flights move to it. On a yes, set the
   `Tower:` line in their logs, tell their cockpits, and move their items from the
   old tower's `seen.json` to yours.
7. Tell the user what now runs and when, and that it uses tokens on quiet days
   too.

## Radar is gone

If `radar-thread` exists but its thread is gone, launch a new Radar without asking:
steps 2 to 4. Delete its old schedule and tell the user in one line. If a
cockpit reported to the tower meanwhile, pass its report on to the new one.

## Move the tower

On a yes, save this thread's id in that tower's `tower-thread`, and name any
schedule that still posts in the old thread.
