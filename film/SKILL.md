---
name: film
description: Make a video of a product or feature - a demo that walks a new user through it with voice and captions, a quick intro with few words and music, or a fast ad. Use only when the user asks for a video, such as "film this feature", "blip intro film" or /film. Never on your own. Pictures for pull request reviewers are `tada`.
---

# Film

A stranger should understand what the product does for them, and want it.

Pick the kind, whatever the word order ("film blip demo", "blip demo film"):

| Kind | For | Read |
|---|---|---|
| **demo** | People who came to you and want to know how it works: store page, README, YouTube, first setup | [DEMO.md](DEMO.md) |
| **intro** | People you reach while they scroll or wait: social post, release news, top of a website, start of a talk | [INTRO.md](INTRO.md) |
| **ad** | Only when the user asks for an ad | [launch/LAUNCH.md](launch/LAUNCH.md) |

When no kind is named, choose demo or intro by where people will meet the video, and say which and
why in one line. Unclear: demo. For a plain screen recording, or several devices side by side, do
parts 1 to 3, then [RECORD.md](RECORD.md) instead of part 4.

## 1. Find the story

Read the README, the screens you may film and the project's browser tests, together in one or two
commands, and use the app before you write. Don't read this tool's code.
Then finish this for yourself: "**Who** can now do **what**,
so **why**."

- Who: everyone it is for, by what they do and what bothers them about it today, with the product
  they must already use. Don't make the audience sound narrower than it is.
- What: the one thing it is for, from start to end, with where it runs and the trait that
  sets it apart.
- Why: the chore that goes away, and what their head is free for instead: the thing they set out
  to do, not more use of this product.

Another product they need gets its own line, from their side ("You keep your notes in an app
called Acme."), never an aside between commas. Say what the user still has to do themselves.

The user's brief wins over the lengths and counts of a kind. Only claims that are true today, no
hype. Cut settings, setup and side features.

## 2. Stage it

- Everything on screen is the real app, running from a throwaway folder and port. Fill it
  with made-up data that sounds like a real day, never "Test 1".
  Fake only what a test browser lacks, such as
  a backend, a push or a lock screen, with the words the app really sends. Never the app's own screen. Another app that it opens or runs in may be a
  stand-in, answered by `context.route`: tell the user.
- Film it where people use it, even inside another app.
- Show only what works for a new user. If it needs a setting turned on, tell the user.
- Never show private data: names, emails, addresses, codes, tokens, company names. Don't
  open the user's own account, browser profile or settings folder, or their running copy.
- The project's browser tests often show how to reach a state.
- Ready-made, with the use on top of each file: `stages/phone.mjs` (a lock screen and a push), `stages/t3.mjs`
  (a clean T3 Code with written agents). Read only the comment, and don't write these again.
- When the staging takes more than a page, try it alone first, with one picture of each state you will film.

## 3. Take its look

With the name covered, someone who knows the product should say: this film is by the same people.
Everything you add, such as grounds, type, captions, marks, cards and the end, looks like their best poster.

What you add follows the brand: its website, the company's for an internal tool, or the app when there is neither.
What you film keeps its own look. Look at pictures of both, the icon, and the top of its README. Read exact values from the running pages (`getComputedStyle`) or its code. Then write
`look.md` in the scratch folder, each line with where you saw it:

- **Colors, and the job of each**: weigh each by how much of the brand people see in it, over several screens.
  Grounds, ink and accent come from what is everywhere; a color seen once stays a one-off or stays out. The icon
  counts: its ground can fill a scene. An accent that means something keeps that meaning and stays small.
- **Type**: family, weights, size against its neighbors, tracking, case, left or centered. Use the product's own font
  file, or the system font if it uses that, else the closest free one you have, and tell the user which.
- **Shape and space**: corners, lines, shadows, how full a page is.
- **Its own thing**: what people meet there again and again and nobody else has, such as a kind of picture, a shape or a detail of the icon.
- **Mood and motion**: calm or loud, and how its own things move.

A piece the app already has, such as a status tag, keeps the app's own look wherever you draw it.

Every scene comes from `look.md`, and the film still has highs and lows: the big moments, such as the product's
entrance and the end, get the strongest thing in there. People, places and things you draw stay lively, in tints and
shades of its colors. When there is little to find, make more of it with size, light and place, not with a color,
font or shape from outside. An earlier film or the sample gives you structure, never its look.

Words you add keep a contrast of 4.5 to 1. When the brand's color is too weak for that, make it the ground or a mark, and
set the words in the brand's ink.

## 4. Build it

For an intro or ad, let the user choose first: 3 boards of about 6 stills, the same story, each
built on a different idea, not the same one in new colors, plus 3 short music clips. Suggest one
board and one clip, and say why. If they can't choose now, go with your suggestion and say so.

Their pick is not a yes to build, even when they say "build it". First show a storyboard of the
whole film as one sheet of pictures: for each scene its picture, seconds, words on screen and how it
turns into the next. Then stop, and build only after their yes to it.

Then test the hardest movement and any new kind of scene change as a short clip with sound, before the whole film. A change made to stand for an action, such as going through something or turning into something, has to read as that action in the clip; fix it there, not in the full film.

A video is one page drawn from the time alone, so every frame is exact. Work in a scratch folder,
never in the project, with:

- `ad.json`: `name`, `seconds`, and `lines`: `{ "say", "at" }` for each spoken line, `at` in seconds.
- `page.html`: 1920 x 1080. `window.seek(t)` draws second `t`, so no CSS animations or timers.
  `window.ready` waits for fonts and pictures. It opens as a file, which blocks modules and `fetch`.
- `music.mjs`: writes `music.wav`, original music and sounds, 48 kHz stereo. Sounds take their times
  from the same numbers as the picture. Keep the music and the scene sounds in separate files and mix
  them at the end, so a change of music re-mixes the sound without rebuilding the picture. Music
  shorter than the film loops in whole bars on the beat, keeps its own ending bar, and the scene
  sounds are in its key.

`launch/sample/` is a finished ad: use it for how the files fit together, not for its look.

Picture the real app with Playwright at `deviceScaleFactor` 3 or more, each state you need, then move
those pictures. Keep these two, in every kind:

- **The camera follows the action**: it eases to where something happens and is there before it does.
- **One thing turns into the next**: a shape, the icon or a piece of the app carries the eye across
  every scene change, instead of a cut to a new slide.

```sh
export PLAYWRIGHT_FROM=<absolute path of a project with @playwright/test>
node <skill>/launch/launch.mjs <folder> stills 0.5,1.2,3  # stills.png, and stills/ in full size
node <skill>/launch/launch.mjs <folder> video             # silent.mp4, and video.png to check it
```

Look at about 20 stills, moments in the middle of a move included, note every fault, and repair them
in one edit. `video` takes several minutes, so run it once the stills are right.

Put your stills next to its website and app. Name where each thing you added comes from in the product, and
redo what comes from nowhere.

Check: nothing overlaps or is cut at an edge, the text that matters is readable on a phone (28 px or
more in the frame), nothing stands still for over 3 seconds, every caption is true of its picture, no
private data. On the rendered video, check the loudness and that no gap is silent, and look at a
sheet of stills that includes each scene change. Then give the user the video, its length, and what is staged or drawn. You can't hear
it: ask them to listen. Publish nothing without their yes.

## Setup, once

Needs Node 24.2 or newer, `ffmpeg`, and a project with Playwright and its Chromium. The voice is
[Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0). It sends nothing out. If `~/.film/node_modules/kokoro-js` is missing, ask the user first, since it
downloads about 700 MB (the model on the first video):

```sh
npm install --prefix ~/.film kokoro-js@1.2.1
```

## Improve this skill

To tweak or measure this skill, read [IMPROVE.md](IMPROVE.md) first.
