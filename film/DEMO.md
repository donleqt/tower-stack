# Demo

A clear walkthrough, 35 to 50 seconds. At the end a first-time user knows the problem, the app and how
to use it.

## Write it

8 to 11 spoken lines, 3 to 18 words, as you'd tell a friend:

1. **The worry**: a concrete moment with something at stake, as a question they'd really ask. It is
   on screen in second 0.
2. **The chore**: what they do about it today, step by step, each step shown as it is said.
3. **The turn**: "Or, you use <name>." The icon lands and clears the chore away.
4. **The task**: one real task, start to result, in the order a user does it. One action a line. Say
   what the user does and what the app does.
5. **The answer**: the result on screen answers the question of line 1.
6. **One more thing** it can do, if it is worth a line.
7. **End card**: icon, name, one line that says it all, where to get it.

## Show it

- The real app in a drawn window, big enough to read. Picture every small state, such as each typed
  letter, each step of a drag or scroll, so it moves like a live screen. Zoom until the part in
  question fills the window, with whole lines of text inside it.
- A drawn pointer that travels, clicks with a ring, and rests off the text.
- Each place is its own scene in the product's look. The world slides from one to the next, and the
  icon hops along.
- Show what people get back in their life, in whatever picture fits this product. When the app's screen
  already shows it, add nothing.
- Captions below the window, 40 px or more, one phrase at a time, with the voice. When the app
  writes something for the user, highlight it as it is spoken.

## Sound

```sh
node <skill>/launch/launch.mjs <folder> voice  # speaks the lines, prints how long each takes
node <skill>/launch/launch.mjs <folder> sound  # <name>.mp4: silent.mp4 with voice, music and sounds
```

`voice` first, then set each `at`, and time the pictures to the words: an action happens as it is
said. Soft, warm music that starts sparse and opens up when the product lands. A quiet sound for each
click, key and landing.
