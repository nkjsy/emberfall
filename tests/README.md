# Emberfall unit tests

Node 22+, no dependencies. Every suite imports the real game sources in
`../game/src/` directly, so the tests always run against the current code —
there are no copied module files here to go stale.

Run everything:

```sh
node tests/run-all.mjs
```

Or one suite, e.g. `node tests/test-warmth.mjs`. Each suite prints one
`PASS`/`FAIL` line per check and ends with `ALL PASS` (or a non-zero exit
on failure). Every suite also re-checks same-seed determinism.

Suites:

| File | Covers |
|---|---|
| test-warmth.mjs | Warmth meter (third survival bar) |
| test-rain.mjs | Rain storm weather event |
| test-alpha.mjs | Escalating nights + Alpha wolf |
| test-beacon.mjs | Signal Beacon win goal |
| test-floaters.mjs | Floating pickup text + foe health bars |
| test-embercap.mjs | Embercaps (night-only food) |
| test-garden.mjs | Garden plot |
| test-sfx.mjs | Gather/combat sound effects (fake WebAudio) |
| test-batch-b.mjs | Background music, wild boars, campfire fuel |
| test-playtest-fixes.mjs | Meat drops + campfire findability hints |
