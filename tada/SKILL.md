---
name: tada
description: Make pictures of a finished UI change for its pull request - annotated screenshots, before/after, measured spacing, or a short silent clip of a movement. Never edits the UI. Use when the user says 'tada', or on your own when a pull request changes something a reviewer can see. Also use when asked to tweak, sample or measure this skill.
---

# Tada

Show the change so a reviewer sees it and trusts it in seconds. Text is for claims
with nothing to see. You decide what to prove and how; the scripts capture, mark and draw.

## Fresh eyes

The thread that built the change does not shoot it. Give a fresh subagent (default:
Sonnet, low effort) this skill and only: the pull request or diff, the address of the
before and the after build, how to sign in, and how to reach the state. Not how or
why it was built.

Then check its result for truth only: right build, right state, every note correct.
Without a subagent, say so and do it yourself.

## 1. Decide

Read the pull request's text, then the code that draws the screen: list the files of a
long diff first, and skip tests, server code and generated files. Before any
capture, write each thing the reviewer must believe as one short sentence: that is a
claim. Keep the 1 to 3 that carry the pull request, and try, open or check nothing else.

| The claim is about | Show |
|---|---|
| Something that looks different | Before and after, same crop |
| The look itself, also when it was a bug: a color, text that is hard to read or doesn't fit, a style, a set of components | Before and after, or a grid, with `"look": "clean"` on the spec: a clear heading and plain shots, no notes |
| Something new | One picture with markers, no empty "before" |
| A bug, on screen or in a flow | Before and after of the same steps, wrong part marked |
| Several states | A labelled grid, one shot a state |
| Steps the reviewer must see | 3 or 4 numbered shots |
| The movement itself: where a thing goes, how it slides | A silent clip: [CLIP.md](CLIP.md) |
| Spacing or size | Before and after with the gap measured, only the gaps that changed |
| A link, an API, data, speed or timing | The address, output or numbers as text |
| A refactor | One line: what was checked to be the same, and anything that is not |

- One claim, one piece of evidence, the cheapest that proves it. A picture may prove
  a second claim when it still reads in seconds.
- Something that shows for a moment, such as a loading outline or a toast, is a picture
  taken at that moment, not a clip.
- A layout that changes on phone needs a phone picture too.
- Skip what a test in the pull request already proves, and what a reviewer would
  believe without proof.
- One value used in many places needs one example, and the count in text.
- Mark the smallest thing that proves the claim: the badge, not its row.

## 2. Make the picture

1. Write a spec in scratch, `late-orders.json`:

   ```json
   {
     "claim": "Late orders come first",
     "shots": {
       "before": { "crop": "main ul", "notes": [{ "at": "li >> Assam", "text": "Late, yet at the bottom" }] },
       "after": { "crop": "main ul", "notes": [{ "at": "li >> Assam", "text": "Now on top" }] }
     }
   }
   ```

   - `at` and `crop` are `css` or `css >> text` and match one visible element.
   - Shots are drawn in order. `label` names one when its key is not enough; a
     shot named `before` is drawn quiet. A grid
     needs no notes: each label answers the claim.
   - `"look": "pro"` at the top of the spec draws pictures and clips in a sober business
     style. Only when the user asks for it.
   - A note talks only about what it marks, and adds something the picture doesn't say.
     Only on a dimmed shot may `text` be left out.
   - `"gaps"` on a shot measures instead of notes: `{ "from": "#a", "to": "#b" }`
     between the visible edges of two elements, `{ "padding": "#a" }` inside one.
     The script writes the numbers. One kind of spacing a picture.
   - `"crop": "body"` is the window as it stands, for a menu or an app's frame.
   - Shots stand side by side while they stay readable: in a pair, each crop up to
     450 px wide. Wider ones stack, so crop tight.
   - Two claims of one pull request that each need one narrow shot share a picture: put
     `claim` on each shot, none on top.
   - `"pad": 0` on a shot drops the space round the crop, when neighbours show there.
   - `"dim": true` on a shot darkens all but the marked spot. Draw it plain first; dim only
     when one small spot on a full, busy page still gets lost. Never when colour, spacing
     or layout is the change.
   - `"hover": true` on a shot keeps the mouse where you left it, for a tooltip.
   - Two or more notes in a shot get numbers, counted down the page. Set `n` on them only
     to give the same thing the same number in every shot.
   - `claim` and `text` say what the reviewer can see. Name the date, never "today".
   - A `claim` is one idea in 8 words or fewer, subject first: "Late orders come first".
     Conditions and causes go in the pull request text.
2. One command does a whole step, on both builds at once: sign in, go there, snapshot.
   Later, get to the state, capture and draw. Put the pull request in every session name:

   ```zsh
   ab() { agent-browser --session "$@"; }
   go() { ab $1 click @e3; ab $1 wait --load networkidle; print -r "$1: $(ab $1 snapshot -i)"; }
   go 12-before & go 12-after & wait
   ```

   Add no `sleep` or fixed `wait` after it, except for the brief states in step 3: the capture itself waits until the page
   stands still. Still loading? `wait --text "<a word of the loaded page>" --timeout 8000`.
   Same made-up data for every shot, with real-sounding values, never
   "Test 1" or a real person's details. The narrowest viewport that keeps the layout,
   at 2x: `set viewport 768 1000 2`, or `390 844 2` for phone.
3. Capture and draw: `node <skill>/capture.mjs late-orders.json before <s1> after <s2> draw`.
   Shots of one session go one by one, `draw` after the last.
   Beside `late-orders.png` this draws a twin for readers of GitHub's dark theme,
   `late-orders.on-dark.png`. Only the paper differs, so
   step 5 skips the twin.
   An error says what to fix, such as the locator, viewport or state. Never work around
   it, and don't read the scripts' source.
   A state that shows for a moment (loading, a toast) needs its click, a `sleep 0.3` and
   the capture in one command. Reach it by a click inside the app, not by its address.
4. New words only need `node <skill>/draw.mjs late-orders.json`.
5. In one message, open every finished picture, and give the one that carries the pull
   request, alone, to a fresh subagent (Haiku, low effort): what changed? Every note must
   be true of the pixels beside it. If the subagent can't say, fix the picture.
6. In the pull request, a picture with a twin follows the reader's theme:

   ```html
   <picture>
     <source media="(prefers-color-scheme: dark)" srcset="<address of late-orders.on-dark.png>">
     <img alt="Late orders come first" src="<address of late-orders.png>">
   </picture>
   ```

   `gh --attach` fills in addresses only in `![](./late-orders.png)`, never in this block. So
   attach both files that way first, read their addresses from the body, then swap the two
   lines for the block with `gh pr edit`.

## Improve this skill

To tweak, sample or measure this skill, read [IMPROVE.md](IMPROVE.md) first.
