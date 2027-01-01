# Presets

The tower saves this file in its own folder when the user asks for model
presets or lower costs; don't ask the user to edit it.
Three presets; one per task. Pinned model ids go in the table.

| Preset | Tower | Cockpit | Builder | Subagents | Radar |
|---|---|---|---|---|---|
| **economy** (default) | `<chat>`; on 429: `<cheap chat>` | `<review>`; on 429: `<fallback review>` and `<fallback planning>` | `<builder>`; after 2 failed attempts: `<escalation>` | `<cheap helper>` → `<cheaper helper>` | `<free agentic>` → `<free fast>` → `<cheap mini>` |
| **business** | `<chat>`; on 429: `<reasoning chat>` | `<strong review>`; on 429: `<fallback review>` and tell the user, else `<second fallback>` | `<reasoning builder>`; after 2 failed attempts: `<flagship>` or the review model if quota allows | `<reasoning builder>` → `<cheap helper>` | `<free agentic>` → `<cheap paid>` |
| **emergency** | `<free agentic>` → `<cheap chat>` | `<review>` while quota lasts, else `<free coding>` → `<cheap chat>`; defer architecture work | `<free coding>` → `<cheap chat>` for urgent fixes only; no paid escalation; stop after 2 failures | `<free fast>` → `<cheaper helper>` | free ids only; pause non-critical polling, keep held triggers in `seen.json` |

- **economy** for routine work, tests, bug fixes and Radar checks; **business** for schemas, auth, payments, multi-service contracts, or a new task after an economy builder failed twice.
- **emergency** automatically when the provider balance is under `<threshold>`, checked at task start and before any fallback, or when both quotas are nearly gone.
- Preset stays put during a task, except the switch into emergency. A fallback that weakens business review tells the user; never silent.
- A failed attempt is no mergeable diff or failed checks. Log task, preset, model and fallbacks per run.
- Fill every placeholder from the user's configured providers; never guess an id. On "refresh models", re-check them, update to the newest matching each role, and tell the user in one line.

## How to test after a refresh
Run candidates in parallel subagents and time them. Test a provider's models only on that provider; if unavailable, tell the user and stop — don't spend another provider's credits.
- **Tower chat**: a 3-sentence idea question; reject anything over ~10s.
- **Cockpit review**: a small PR diff with a known subtle bug; keep if it names the bug, the blocker and the minimal fix.
- **Builder fix**: a tiny repo with a failing test; keep if it fixes the bug without touching tests and the tests pass; compare time and cost.
- **Subagent analysis**: a short buggy code snippet; keep if it names the bug and a correct fix.
- **Radar sort**: 3 reports with a known answer; keep if correct under ~60s; fastest primary, next fallback.
- **Effort**: lowest level matching the best answer; go higher only if it clearly helps.
- **Compaction**: start auto-compaction at a fixed budget near 200k tokens, not a share of the model's full window.
