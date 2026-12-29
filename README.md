<div align="center">

<img src="assets/icon.svg" width="88" alt="">

# Tower Stack

**You decide, they fly.**<br>
Run many agents from one thread.

</div>

https://github.com/user-attachments/assets/8c2f32df-7730-4e6a-b82d-03ff7dfde1da

[Watch the 32-second intro](https://github.com/user-attachments/assets/6b2a0b6b-c04a-46d9-b98d-9bbf2d84e5a8)

## How it works

```mermaid
flowchart LR
  you([You]) <-->|"what up"| tower[Tower]
  tower <--> a[Flight: pottery site]
  tower <--> b[Flight: recipe app]
  a --> a1[Builders]
  b --> b1[Builders]
```

Each project is a flight, run from one thread, its cockpit. It sends out builders, checks their work and reports to the tower. The tower shows you what needs you and passes your answers on. Planes waiting to land are called a stack, hence the name.

Built for [T3 Code](https://t3.codes), not made by the T3 team.

## The stack

Work together, need T3 Code.

| Skill | Say | What it does |
| --- | --- | --- |
| [tower](tower/SKILL.md) | "tower" | Shows what every flight needs from you, and passes your answers on. |
| [fly](fly/SKILL.md) | "fly this" | Runs a project from one thread: sends builds to other threads, checks their evidence, merges, reports. |

## Single skills

Work alone, in any agent.

| Skill | Say | What it does |
| --- | --- | --- |
| [tada](tada/SKILL.md) | "tada this PR" | Shows a change in marked-up pictures a reviewer gets in seconds. |
| [film](film/SKILL.md) | "film blip demo" | Makes a video of a product: a demo with voice and captions, a short intro with music, or a fast ad. |

`tada` needs [agent-browser](https://github.com/vercel-labs/agent-browser) (`npm i -g agent-browser && agent-browser install`), and `ffmpeg` for clips. `film` needs `ffmpeg`, Playwright and a voice, which it helps you set up.

## Install

Paste this into a new T3 Code thread:

```text
Make this a tower. Run `npx skills@latest add donleqt/tower-stack -g -y`, then follow the tower skill.
```

Say yes to its setup. From then on you only talk to the tower: say "what's up".
