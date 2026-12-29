# Recording

The tool speaks one script file, records the real app and edits, 20 to 45 seconds.

## Write the lines

1. **Intro**: one short sentence, as you'd tell a friend: a moment when they need this. The title
   card names who.
2. **3 to 7 steps**: line 1 names the product, where it runs and the first thing it lets them do.
   Then one real task from start to result, in the order a user does it, with only what you saw
   or read. One line says the trait. One idea a line, and something on screen that shows it. The
   last line is the why.
3. **Outro**: the name, and where to get it. Only claims that are true today.

4 to 12 words a line. Say each aloud: nothing you'd say twice. They must work as captions alone.

## 3. Write the script

Work in a scratch folder, never in the project. Copy `samples/wide.mjs`, or `samples/phone.mjs`
for a phone app, or `samples/mixed.mjs` for several sizes in one video. The last two reuse `wide.mjs`: write
the borrowed fields out. If a build writes into the project, build a copy (`cp -Rc`, with its `node_modules`,
without its `.git` and old build).

| Field | What it does |
|---|---|
| `view` | Page size. Wide: 1200 x 600. Higher than wide gets the phone layout: 390 x 844. `scale: 3` keeps zooms sharp |
| `url`, `hosts`, `options` | Opens a clean browser there. Only this computer and `hosts` can be reached. `options` go to Playwright, such as `colorScheme`, `hasTouch: true` for a finger on a wide screen, or `channel: undefined` when the app is drawn at double zoom |
| `open: async ({ openPage, serve }) => {}` | Instead of `url`, when the app needs preparing. `await serve("pnpm preview --port 4391", { cwd, env, url })` starts its server and stops it at the end. `const stage = await openPage({ view, url })` gives `stage.page` and `stage.context`; return `stage`. For more pages, call `openPage` again and keep each `page` for `use`; the first one shown is the one you return. Each is its own device, with its own storage. All close by themselves |
| `time` | The hour the app's clock starts at, such as `new Date().setHours(9, 41, 0, 0)`. `pause()` needs it. In `open`, give it to each `openPage` |
| `look` | `background` (CSS), `icon` (file url), `accent` (click ring), `text` (CSS color, default white). See part 4 |
| `covers` | 2 or 3 different `look`s to choose from |
| `intro`, `outro` | `say`, `title`, `text` |
| `steps[].say` | Voice and caption. `spoken` replaces it for the voice only, for a name it says wrong |
| `steps[].zoom` | CSS selector to come close to; several matches are framed together. Or `(page) => ({ left, top, right, bottom })`, for a part of one. Leave out for the whole screen. Use it in most steps. The camera frames the place where they were last seen in the step, so choose something that stays. To show a click, let a wide enough part of the page be the zoom, not the row that leaves |
| `steps[].act` | What happens, see below. `rest` adds seconds after it, for something to read |
| `poster` | The picture in the contact sheet to use as poster, counted from 0. The title card is 0. Default: the last step |
| `voice` | `{ voice: "af_heart", speed: 1 }` is the default. Other names: `ls ~/.film/node_modules/kokoro-js/voices` |

`act` gets `page` (Playwright) and:

- `click(locator)`, `type(text)`, `press(key)`, `scroll(y)`, `drag([x, y], [x, y])`,
  `swipe(locator, [x, y])` (touch only)
- `until(0.5)` waits for the middle of the line, so a click lands on its word. `hold(seconds)` waits.
- `play(seconds)` films real time, for an animation. A click already waits 0.4 s, unseen.
- `mark()` picks this moment for the contact sheet; without it, the step's end. Call it before a click that
  clears or leaves what the line describes.
- `use(page)` cuts to another page, in the layout of its size: a tab, or one from another `openPage`.
  For a link that opens a tab, wait for `page.context().waitForEvent("page")` around the click; the tab has the same size.
  `use(laptop, tablet, phone)` shows several side by side, without zoom or pointer, each cut off at the height of its `view`. A laptop of about 900 x 600 stays readable there. From then on, use
  that page and not the `page` that `act` got.
- `pause()` stops the app's own timers, such as a 5-second Undo.
  Call it after the click. `page.clock.resume()` lets them go on, also in a later step.

Waiting for the app costs no video time. Throw an error when the screen is not what the
line says.

## 4. Choose the cover

Build the background from the product's look, part 3 of [SKILL.md](SKILL.md). The icon must stand out at a glance,
never dark on dark. On a bright background, set a dark
`text`. Lines and shapes stay clear of the words.

```sh
export PLAYWRIGHT_FROM=<absolute path of a project with @playwright/test>
node <skill>/make.mjs demo.mjs out covers
```

This draws each look in `covers` as stills: the title card and the first screen. Look at
`covers.png`, redo weak ones, and show it to the user with your pick. Make the full video
after they choose, with that one as `look`. If nobody can choose now, skip this command: with `covers`
set, `stills` in part 5 draws `covers.png` too.

## 5. Make it

Each command and each look makes you reread everything so far, which is most of the cost. So look at
all pictures in one go, note every fault, and repair them all in one edit.

```sh
# every command needs PLAYWRIGHT_FROM
node <skill>/make.mjs demo.mjs out stills   # films all steps: contact-sheet.png, words.txt, covers.png
node <skill>/make.mjs demo.mjs out all 3,5  # films only steps 3 and 5 again, then makes the video
node <skill>/make.mjs demo.mjs out edit     # no filming: after a change to `look`, a title
node <skill>/make.mjs demo.mjs out look 9.3,12,31  # look.png: these seconds of the video, large
```

1. `stills`. Then, all in one go: look at its pictures as in part 6, and give `contact-sheet.png` alone to a
   fresh subagent on the smallest model: "What does this product do, for whom, and what is unclear?"
   If it can't say, fix the story. Without a subagent, say so.
2. Repair everything in one edit, then `all` with the numbers of the changed steps.
3. Check the video as in part 6. Make it again only for a fault a viewer would notice, not for polish.

With step numbers, the other steps still run, but keep their pictures; without numbers, all are filmed again. A changed line is filmed again by itself; after any other change, such as a zoom or the staging, name the steps that show it. Pictures from two runs of a live app can differ in
clock, order or state where they meet: then film all steps again. When a step fails,
`out/work/recording/failed.png` shows the page, and the steps before it are kept. After an error inside `open`, `failed-1.png` and up show each open page.

`all` and `edit` end with numbers: length, words per line, the longest time without a change, and loudness.
They also name text that a zoom cuts, but can't see into frames.

## 6. Check it

Read these in one go:

1. `contact-sheet.png`: every caption is true of its picture, the zoom shows what the
   line is about, no text is cut at its edge, and the pointer doesn't rest on text to read.
2. `every-second.png`, once there is a video: no empty, broken or loading moment, no step that drags. One picture in the fade between two pages may be empty.
3. `words.txt`: every word that was on a page during a step, new ones only. No private data, no wrong time or
   date. It can't see into pictures and frames: look at those. `out/work` has paths of this computer: never share it.

Then give the user `<name>.mp4`, `poster.png`, the length, and what is staged. You can't hear it:
ask them to listen. Publish nothing without their yes.
