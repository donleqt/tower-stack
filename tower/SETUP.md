# Tower setup

## First run

If `radar-thread` doesn't exist, propose this setup in one message and do all of
it on one yes:

1. Save this thread's id in `tower-thread`.
2. Launch a thread titled "Radar" on a small model at low effort, told to follow
   RADAR.md, and save its id in `radar-thread`.
3. Have Radar schedule its own check, every 30 minutes in its thread with a fresh
   session: you can't schedule into another thread.
4. Run Radar's check once. The setup is done when it has answered.
5. Tell the user what now runs and when, and that it uses tokens on quiet days
   too.

## Radar is gone

If `radar-thread` exists but its thread is gone, launch a new Radar without asking:
steps 2 to 4. Delete its old schedule and tell the user in one line. If a
cockpit reported to the tower meanwhile, pass its report on to the new one.

## Move the tower

If `tower-thread` names another thread, offer to move the tower here. On a yes,
save this thread's id there, and name any schedule that still posts in the old
thread.
