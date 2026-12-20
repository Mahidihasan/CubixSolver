# Original solver replay failure diagnosis and fix

## Root cause

F2L evaluates 24 candidate pair orders. Between candidates it resets the cube to the end of the white-cross stage, whose move-log boundary is stored in `start`. The candidate loop called `simplifyMoves()` on the complete accumulated move list. That could combine or reorder moves across the white-cross/F2L boundary and change the prefix length while leaving `start` unchanged. `resetStep()` then retained the old number of prefix tokens but restored the cube to the white-cross snapshot. The next candidate therefore started from a valid cube with a move log whose prefix no longer represented that cube. Internal solver state could reach solved while the emitted moves failed replay.

For `D2 L B' F2 R`, the white-cross prefix was `'B' 2U 2F 'L'` with `start=4`. During F2L candidate order 2, whole-log simplification changed that prefix to `'B' 2U 2F 2L` without changing `start`. The corrected solution keeps `'L'` as token 4; the old output used `B`. The regression trace records the initial cube, each scramble move, and every old and corrected solution state. Native stage tracing reproduced a replay mismatch immediately after pre-fix F2L; after the fix, cumulative replay matched the internal cube after whiteCross, F2L, OLL, and PLL.

This is an F2L candidate-log boundary defect in how simplification was used. Facelet ordering, `Cube::turn`, token parsing, HostCompat, and the replay gate were not the cause. A separate native check compared all 18 move tokens with direct `Cube::turn` transformations; all passed. The general simplifier also passed 10,000 fixed-seed sequence equivalence checks.

## Minimal correction

Added `simplifyMovesFromStart()` in `CubeSolver.cpp`. During F2L candidate scoring it temporarily isolates and simplifies only the current-stage tail, then restores the untouched prefix at its original indices. Candidate resets can keep using the same `start` and cube snapshot. Final `endStep()` still applies the original whole-solution simplification after the candidate is selected. No solver stages, representation, notation, motor code, or calibration were replaced or changed.

## Results

| Suite | Before fix | After fix |
|---|---:|---:|
| Original deterministic 64 states | 51 pass, 13 fail | 64 pass, 0 fail |
| Additional fixed-seed scrambles | Not run | 128 pass, 0 fail |
| Repeated identical scramble | Not run | 2/2 pass; exact solution strings match |
| Total cube/replay runs | 64 baseline | 194 pass, 0 fail |
| CLI on original 64 states | 13 rejected by replay gate | 64 accepted after replay |
| Move-token transformations | Not run | 18/18 pass against direct `Cube::turn` |

The 128 additional states used seed `0xC0BE2026`, lengths 3–30, no consecutive same-face turns, and unique facelet states. Two further runs repeated one 12-turn scramble; both returned identical solutions. The permanent native runner `Code/RaspberryPi/solver_replay_dataset.cpp` replays all CSV cases and tests all 18 tokens. It was built and run with: `g++ -std=gnu++17 -ICode/Libraries/CubeSolver Code/Libraries/CubeSolver/CubeSolver.cpp Code/RaspberryPi/solver_replay_dataset.cpp -o solver_replay_dataset.exe`, then `solver_replay_dataset.exe solver_replay_results.csv`; exit status 0, 194 replay passes, repeat outputs matched, and 18/18 token transforms passed.

### Original 64 cases, before-fix results
- single, PASS: 18
- short, PASS: 6
- short, FAIL: 4
- medium, FAIL: 3
- medium, PASS: 12
- long, PASS: 11
- long, FAIL: 4
- complex, PASS: 4
- complex, FAIL: 1
- regression, FAIL: 1
### Original 64 cases, after-fix results
- single, PASS: 18
- short, PASS: 10
- medium, PASS: 15
- long, PASS: 15
- complex, PASS: 5
- regression, PASS: 1
### The original failures

Test IDs: 21, 22, 26, 28, 29, 32, 35, 46, 47, 53, 55, 62, 64. `solver_replay_results.csv` records each input scramble, 54-facelet state, old solution, and old final replay cube. All 13 now pass; none were skipped or removed.

The retained five-turn regression `D2 L B' F2 R` is test 64 and passes. Its full intermediate-state trace is in [solver_replay_regression_trace.csv](solver_replay_regression_trace.csv).

## Safety and limits

The CLI replay gate remains enabled and prints a solution only after replay confirms all 54 facelets are solved. On a replay failure it exits 3 without printing a usable sequence. The rebuilt CLI accepted all 64 original states after replay. Source inspection found `mega_serial.move_to_motor_command` maps each token to its same-named motor, uses positive quarter-turn calibration, negative calibration for prime, and twice calibration for half turns; this is consistent with the solver notation. The Python conversion and serial client were not executed. No motor or serial command was issued, and no physical hardware was tested. Python app, Arduino firmware, and virtual-motor tests were not run. Existing compiler warnings remain for fall-through paths in `cornerCheck`, `edgeCheck`, and `edgeColor`; those functions were not changed.

## Artifacts

- [Native dataset regression runner](</E:/Rubix cube project/Code/RaspberryPi/solver_replay_dataset.cpp>).
- [Complete 194-case results](solver_replay_results.csv), including before/after status and final replay cubes.
- [All 13 pre-fix failure details](solver_replay_pre_fix_failures.csv).
- [Regression state-by-state trace](solver_replay_regression_trace.csv).
- [Original 64-case generation dataset](conversion_verification_dataset.csv).




