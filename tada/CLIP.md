# Clip

A silent clip of about 10 seconds with speech bubbles. For one claim, about a
movement: where a thing goes, or that it moves at all. If the picture before and the
picture after the press tell it, stop here and make those. Needs `ffmpeg`.

1. Write a spec in scratch, `packed.json`:

   ```json
   {
     "claim": "A packed order now moves to the boat list",
     "shots": {
       "before": { "steps": [{ "press": "#pack li:first-child button", "say": { "text": "When you press Packed…" }, "then": { "at": "#pack b >> Oolong", "text": "It stays in the list" } }] },
       "after": { "slow": 6, "steps": [{ "press": "#pack li:first-child button", "say": { "at": "#pack b >> Oolong", "text": "Now it leaves" }, "then": { "at": "#boat b >> Oolong", "text": "It waits here" } }] }
     }
   }
   ```

   - A bug or a changed movement: `before` and `after`, same data, same presses.
     Something new: one shot, at most 3 steps.
   - `press` and `at` are locators, as in a picture's spec. For a key, typing or
     scrolling, use `"do": ["press", "Escape"]`, any `agent-browser` command or a
     list of them, instead of `press`.
   - `say` shows until the movement starts, and points at what is pressed unless it has
     an `at`. `then` shows where the thing ends up. One is enough. Point at the words,
     not at their whole row, in at most 5 words.
   - `slow` stretches a movement shorter than half a second to about 2 seconds, and the
     clip says so. It works on CSS and Web Animations only.
2. For each shot, a new session, with this order or the film comes out squeezed: open
   `about:blank`, `set viewport 390 560 3` for phone or `768 460 2` for wide, then open
   the page and bring it to its start. The clip shows the whole window, so make it only as
   tall as the change needs.
3. Film: `node <skill>/record.mjs packed.json before <s>`. It presses for you and prints
   how long each step moved. "Nothing moved" is right only when that is the claim. For
   another take, start again from step 2.
4. Cut: `node <skill>/cut.mjs packed.json`. New words only need this step.
5. Look at it as pictures: `ffmpeg -y -i packed.mp4 -vf "fps=1.4,scale=640:-1,tile=5x5"
   -frames:v 1 packed.png`. Every bubble must be true of what it points at. Then the
   fresh reader of the picture steps gets this sheet.

**What it can't prove**: how fast the app answers. A step longer than 2.5 seconds, such as
a slow save, plays faster and the clip says so. Give a number as text.

GitHub takes an `.mp4` up to 10 MB, alone in its paragraph: `![](./packed.mp4)`.
