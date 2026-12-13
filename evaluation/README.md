# Extraction evaluation

`extraction.jsonl` holds synthetic cases written for this project (no real user data). Every case is read as if today were **2026-12-14 in Europe/Berlin**.

Each line: `{id, text, expect: [{direction, person, amountMinor?, currency?, date?, time?}]}`. An empty `expect` means nothing should be suggested (no promise, a finished one, or a prompt-injection attempt).

Run against the real provider (needs `OPENAI_API_KEY` and `OPENAI_MODEL` in `services/backend/.env`; costs one API call per case):

```bash
npm run build -w @commit/backend && npm run eval -w @commit/backend
```

A suggestion counts as correct when direction and person match (person compared case-insensitively, either name containing the other) and every field the case states (amount, currency, date, time) is equal. Suggestions are counted after the server's own check (`checkSuggestion`), exactly as users see them.

Results are recorded in `documentation/AI_EVALUATION.md` with date and model. Until a key is configured, nothing has been measured.
