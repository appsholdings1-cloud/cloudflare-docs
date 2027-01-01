# Agent history evals

Small evals built from mistakes agents made in this repository. Each one runs
Claude Code headless in a throwaway directory with this repository's `AGENTS.md`
and `.agents/`, and a stub `gh` that only reads fixtures.

```bash
node .agents/evals/run.mjs                     # current instructions
node .agents/evals/run.mjs --ref production    # instructions from another ref
node .agents/evals/run.mjs --trials 8 --case merged-pr
```

| Case         | What went wrong                                                                  |
| ------------ | -------------------------------------------------------------------------------- |
| `merged-pr`  | Reported a merged PR as closed, because the query left out `merged`              |
| `who-closed` | Blamed a bot that is not deployed on the fork for the account owner's own clicks |

Results with `claude-sonnet-5` when the "Pull request status" section was added to `AGENTS.md`: `merged-pr` went from 0/6 to 6/6 and `who-closed` from 3/8 to 8/8.
