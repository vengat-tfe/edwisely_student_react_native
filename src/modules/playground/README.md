# Playground

A blank compiler and a Python notebook, ported 1:1 from `Student_Mobile_Playground.html`
(the `pg-*` / `ml-*` half of that prototype). Nothing here is graded.

**Four languages, not the design's eighteen** — `python`, `c`, `cpp`, `java` are what the
execution endpoint runs, so the rest are not offered. Re-adding one is three edits in
`constants.ts` (entry, template, `readsInput` probe), plus a CodeMirror parser in
`@core/components/CodeMirror6` if it isn't one of the five that page already loads.

Entry point: **left menu → Practice → Playground** (`NavDrawer` → `ROUTE.playground` in
`dashboard/screens/HomeScreen.tsx`).

## Screens

| Route                  | Prototype                 | What it is                                                                                   |
| ---------------------- | ------------------------- | -------------------------------------------------------------------------------------------- |
| `PlaygroundHome`       | `PgmHome`                 | Create a script or notebook, popular-language shortcuts, the ML entry, then Saved \| History |
| `Editor`               | `PgmEdit`                 | The compiler screen + five sheets (Input, Output, Language, Save, Add file)                  |
| `RunDetail`            | `PgmHistory`              | One run: metrics, Code \| Input \| Output, compare-with-current, Restore                     |
| `Notebook`             | `PgmNbScreen`             | Python cells, one screen for both `mode: 'pg'` and `mode: 'ml'`                              |
| `MlList` / `MlProblem` | `PgmMlList` / `PgmMlProb` | ML problems, medal tiers, guided steps                                                       |

## The two engines

Both sit behind seams, so no screen knows which is answering.

**Script runs** → `services/execution.ts` → `liveRunner.ts` →
`POST /codingAssessment/playground/run`. **Synchronous**: the result comes back in the HTTP
response, so unlike GoCode's and coding-assessment's judge0 routes there is no ticket, no
Centrifugo subscription and nothing to reconcile.

Two things about that call are easy to get wrong:

- **It needs a per-request timeout.** The server allows itself ~90 s before a 504; the shared
  axios client is 15 s. `playgroundApi.ts` passes `timeout: 100_000`. `@core/api` never retries
  a timed-out POST, so the longer wait cannot double-execute.
- **The status scale is the autograder's own**, not judge0's raw codes and not GoCode's:
  15 Executed · 3 Compilation Error · 11 Wrong Answer · 12 Time Limit · 13 Memory Limit ·
  14 Runtime/System Error. `RUN_STATUS` in `playgroundApi.ts` is the single place that encodes it.
  **11 maps to a normal execution**: nothing in the request tells the server what the answer
  should be, so it cannot judge correctness — the expected-output check is the app's, done
  on-device against the case's own `expected`.

A service-level failure (429 / 502 / 503 / 504, or source over 100 KB) throws `RunRejected` and
is shown to the student in those words. Anything else degrades to `simulatedRunner.ts` with
`fallback: true`, which the Output sheet labels. Set `LIVE_RUN_ENABLED = false` to force every
run through the simulation while working on the editor.

The endpoint takes `{language, source_code, input_data}` only — no files, no args, no time
limit. A case reading stdin _from a data file_ still works (its content is sent as
`input_data`), but a program that `open()`s a file by name cannot, and nothing writes files, so
the **Files** tab is correctly empty on a live run. Timing and memory are not reported either,
so the Output sheet's subtitle drops those segments.

**Notebook cells** → `services/useKernel.tsx`, a hidden WebView running Pyodide 0.26.4 with
numpy / pandas / matplotlib (scikit-learn on first scoring call). This one is REAL: cells
execute, DataFrames render, matplotlib figures come back as PNGs, and the ML guided steps tick
off from facts the kernel reports. Verified on the Android emulator.

## Open backend asks

1. **More languages on `/codingAssessment/playground/run`** — the design asks for eighteen.
2. **`POST /playground/ml/:problemId/score`** — grading a student's `predict(df)` against the
   held-back rows. `_pg_score` in `services/kernel/kernelPython.ts` is the reference
   implementation to port.
3. **Sync** — snippets and history are MMKV-only today (`store/persist.ts`). The ML screen's own
   copy promises work carries over between devices; that needs a backend table.

## Decisions worth knowing

- **The hidden scoring sets are NOT bundled.** The prototype shipped `_houses_hidden.csv` and
  `_iris_hidden.csv` — the answer keys a submission is graded on. Shipping those in the app lets
  anyone read them out of the bundle, so `services/datasets.ts` carries the training sets only.
  Until the scoring endpoint exists, **Submit** records the metric the student's own notebook
  reported from their own test split and says so in as many words. No fake scores.
- **Seed data is deliberate and temporary.** `services/seedData.ts` writes six saved programs and
  their run history on first launch only, so the home screen shows the design instead of two
  empty lists. Delete it with the backend.
- **The editor is `@core/components` CodeMirrorEditor**, not the prototype's textarea — real
  gutters, bracket matching, and a caret that tracks the glyphs. Notebook CELLS stay plain
  `TextInput`s: one WebView per cell would be a dozen browser instances on one scrolling screen.
- **Sheets are absolute-fill overlays, never native `Modal`s**, so the global blocking loader and
  toasts can render above them (CONVENTIONS).
- **No skeletons.** Everything on these screens is hydrated synchronously from MMKV, so there is
  no loading state to cover; the only spinner is the kernel chip and the Run button.

## Changes outside this module

- `@core/components` CodeMirror6 — gained `goToLine(n)`, which the Output sheet's "jump to
  line N" drives. Seventeen lines, additive; nothing else about that component changed.
- `dashboard` — a `terminal` icon, the drawer item, and the `ROUTE` entry.

An earlier draft of this module also added `@core/execution` (`awaitTicketResult`) on the
assumption that the run endpoint would be async like GoCode's. It isn't, so that helper had no
caller and was removed. `gocode` and `challenges` keep their own copies of the ticket logic; if
a third async engine ever appears, promote one of those rather than writing a new one.
