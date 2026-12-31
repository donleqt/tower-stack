# Launch ad

10 to 20 seconds that make someone want the product. The product is on screen within 2 seconds, and its name
and icon come last.

## Write it

- One moment, one thing the product does about it, how that feels. 6 to 10 lines of 1 to 7 words.
  Three or four short words take about 1.5 s.
- Hear each line without its picture. If it could mean something else, change it.
- The energy is in the voice, never in the claims.

## Build it

As in part 4 of [SKILL.md](../SKILL.md), starting from a copy of `sample/` without `ui/`: a finished
ad to change, not to imitate.

- The voice is an energetic, smiling American man, `voice.wav`. For another one, add `"voice"` to
  `ad.json` with a description: that needs `VoiceDesign`, and each read is then a different person.
- A beat every 0.5 s, and cuts land on it.
- Move the pieces of the app (a row, a button, a message) in 3D, always drifting a little. A product
  without its own screen may be drawn in HTML, with only what it really does: tell the user.
- Few, big words. After the fast part, hold one picture still.

```sh
node <skill>/launch/launch.mjs <folder> read 12  # 12 reads, about a minute, with measurements
node <skill>/launch/launch.mjs <folder> mix 3 7  # a video with sound for each of these reads
```

1. `read` first: it shows how long each line takes. Set the scenes to that. After a changed
   line, read again.
2. `stills`, then `video`.
3. `mix` the 3 best: every line fits, the pitch moves a lot, most line ends hold or lift. A man far
   above 250 Hz sounds like a boy.

Give the user the 3 videos: they pick by ear.

## Setup, once

If `~/.film/qwen/Base` is missing, ask the user first: it is a download of about 3.4 GB of
[Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) (Apache 2.0), for Macs with Apple silicon. It
sends nothing out.

```sh
mkdir -p ~/.film/qwen && cd ~/.film/qwen && uv venv --python 3.12
uv pip install --prerelease=allow mlx-audio==0.6.13
.venv/bin/hf download mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit --local-dir Base
# only for another voice, 2.9 GB more
.venv/bin/hf download mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit --local-dir VoiceDesign
```
