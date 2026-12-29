# Shot logger

Local web app that logs espresso shots to `src/data/coffee.ts` and ships them
without a chat session: feature branch → push → PR → wait for CI checks →
squash-merge. Shots queue into a batch and ship together as one commit/PR;
basket and temp fields offer prior values from the log history. Shot PRs
skip Lighthouse (workflow paths-ignore); the Cloudflare Pages build is the
merge gate.

```
node tools/shot-logger/server.mjs
# open http://127.0.0.1:4737
```

Requires Node ≥ 22.6 and an authenticated `gh`. Binds to localhost only.

## Scale (hosted page only)

The Pages build adds a "Scale" box for a BOOKOO Themis Mini over Web Bluetooth.
It shows only in a browser that has Web Bluetooth (Bluefy on iPhone); Safari
never shows it, and the local server page does not include it.

- **Use as dose** copies the live weight into Dose (scale in weight mode).
- **Shot end** (scale in auto mode) fills Yield and Time. Time is the scale
  timer to 0.1 s. The page never submits; check the values, then add the shot.
- Filling is skipped while a past shot is being corrected.
- The Mini cannot be switched between modes over Bluetooth, and its packets do not
  report the mode. A step line prompts: 1 dose (weight mode), 2 shot (auto mode).
  It is guidance only; shot detection does not depend on it.

Files: `scale.js` (page code), `scale-protocol.js` (packet parser and shot
detector, tested by `node tools/shot-logger/scale-protocol.test.mjs`).
`build-pages.mjs` copies both and puts a content hash in the script URL so a
cached copy cannot pair with a newer one. Protocol source:
github.com/BooKooCode/OpenSource, `bookoo_mini_scale/protocols.md`.

## Deliberate choices

- **Throwaway worktree per shot.** Every submission branches from
  `origin/main` in a `/tmp` worktree, so the main checkout is never touched
  and two quick back-to-back shots can't collide (branch names get a `-2`
  suffix if today's is taken).
- **`coffee.ts` stays the source of truth.** The app inserts a formatted
  object literal before the closing `];` of `brews`, then re-imports the
  file as a syntax gate before committing. No schema migration, no JSON
  sidecar.
- **Merge gate = all reported checks green.** Shot PRs skip Lighthouse via
  the workflow's paths-ignore (scoring a page that gained one data point
  wastes ~8 runner-minutes), so the gate is the Cloudflare Pages build,
  which still fails on a broken site. A failed or timed-out check leaves
  the PR open for manual review instead of merging.
- **Retroactive edits, no deletes.** The last 10 shots can be corrected from
  the UI. Corrections queue in the same batch as new shots and everything
  ships as one commit/PR on the single ship button — nothing pushes until
  then. Each correction is verified by re-importing the file and comparing
  the entry. Deleting shots is deliberately unsupported — bad shots get a
  `flag` and stay visible, per the chart's design. Entries containing
  comments refuse app edits so comments are never destroyed.
- **State reads from origin/main, not the checkout.** The app merges its own
  PRs, so the local checkout lags; bag defaults and edit indices must track
  what is actually deployed.
- **Bag lifecycle, but not new bags.** Opening and closing bags are pure
  line insertions (openedDate/closedDate) in the matching bag block, and a
  repurchase re-adds an existing bag with a new roast date, carrying over
  all metadata and entering as coming soon. Brand-new bags still need
  judgment (chart color sampled from packaging, badges, tasting notes), so
  those stay a chat task.
