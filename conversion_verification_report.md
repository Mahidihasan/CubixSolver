# End-to-end conversion verification report

Date: 2026-11-07 (Asia/Dhaka)

## Method

Built the original CubeSolver.cpp with a temporary native harness. Used original `Cube::turn` for deterministic scrambles, captured U,D,F,B,R,L facelets, ran `Cube::solve`, replayed its tokens through `Cube::turn`, and compared all facelets against solved. PRNG seed: `0xC0BE2026`. Dataset: [conversion_verification_dataset.csv](conversion_verification_dataset.csv). All exact scrambles, states, and solver outputs are included.

## Overall results

- Configurations: 64, all generated from legal moves.
- Solver sequences generated: 64; replay-valid: 51; replay failures: 13.
- Facelet replay: 51 pass / 13 fail.
- Motor and serial runtime counts: NOT RUN. Python launchers cannot be accessed; no virtual Mega executable exists. Firmware has `verified=false` and intentionally rejects MOVE.
- Physical hardware: NOT tested.

### Replay by category

- single, PASS: 18
- short, PASS: 6
- short, REPLAY_FAIL: 4
- medium, REPLAY_FAIL: 3
- medium, PASS: 12
- long, PASS: 11
- long, REPLAY_FAIL: 4
- complex, PASS: 4
- complex, REPLAY_FAIL: 1
- regression, REPLAY_FAIL: 1

## Input conversion

Face order is U,D,F,B,R,L with centers/colors R,O,W,Y,G,B; same convention appears in native CLI and Python web app. The dataset records all 54 facelets. The web app checks length, symbols, centers, and counts. CLI checked length/symbols/counts but missed centers. A 54-sticker input with valid colors/counts and wrong centers crashed the solver (exit -1073740940). Added a center check to CLI preflight only; solver algorithm untouched. This specific invalid-input crash is now guarded. Matching centers/counts do not prove arbitrary states are reachable.

## 18 move tokens (source-derived, runtime assertions unavailable)

| Original token | Motor | Expected direction | Pulse multiplier | Actual result |
|---|---|---|---:|---|
| U | U | + | 1x | Source formula; runtime unavailable |
| 'U' | U | - | 1x | Source formula; runtime unavailable |
| 2U | U | + | 2x | Source formula; runtime unavailable |
| D | D | + | 1x | Source formula; runtime unavailable |
| 'D' | D | - | 1x | Source formula; runtime unavailable |
| 2D | D | + | 2x | Source formula; runtime unavailable |
| F | F | + | 1x | Source formula; runtime unavailable |
| 'F' | F | - | 1x | Source formula; runtime unavailable |
| 2F | F | + | 2x | Source formula; runtime unavailable |
| B | B | + | 1x | Source formula; runtime unavailable |
| 'B' | B | - | 1x | Source formula; runtime unavailable |
| 2B | B | + | 2x | Source formula; runtime unavailable |
| R | R | + | 1x | Source formula; runtime unavailable |
| 'R' | R | - | 1x | Source formula; runtime unavailable |
| 2R | R | + | 2x | Source formula; runtime unavailable |
| L | L | + | 1x | Source formula; runtime unavailable |
| 'L' | L | - | 1x | Source formula; runtime unavailable |
| 2L | L | + | 2x | Source formula; runtime unavailable |

Pi conversion maps face to same-named motor and uses +calibration, -calibration for apostrophe, 2× calibration for half turn. Original sketch uses +100/-100/+200 as its software convention. Per-face direction inversion exists in Mega firmware; all settings are false placeholders and unverified. Software sign does not establish physical clockwise direction.

## Five conversion examples (calculated only; NOT sent through serial/emulator)

Artificial calibration fixture: U=201,D=202,F=203,B=204,R=205,L=206. Messages below are calculated from solver output; no Mega execution is claimed.
### Case 19 (short)

Scramble: `2U B D 'L' 2R`
Facelets: `YWRGRROOOOWWOOOGRRGBBYWBGYYBWYYYGRRBWOOWGBWGBGGRBBRWYY`
Solution: `'F' 'L' B 2U 'F' 'U' B 2R 2F D 2B 'D' B 'D' B 2D 'B' 'D' 2B D 'B' 'D' 2B 'U' B U 2B U 'B' 'U' B U B 'U' R B D 'B' 'D' 'R' D B 'D' 'B' 'D' R 2D 'B' 'D' 'B' D B 'D' 'B' R B R B R 'B' 'R' 'B' 2R`
Motor/serial messages: `MOVE,1,F,-203; MOVE,2,L,-206; MOVE,3,B,204; MOVE,4,U,402; MOVE,5,F,-203; MOVE,6,U,-201; MOVE,7,B,204; MOVE,8,R,410; MOVE,9,F,406; MOVE,10,D,202; MOVE,11,B,408; MOVE,12,D,-202; MOVE,13,B,204; MOVE,14,D,-202; MOVE,15,B,204; MOVE,16,D,404; MOVE,17,B,-204; MOVE,18,D,-202; MOVE,19,B,408; MOVE,20,D,202; MOVE,21,B,-204; MOVE,22,D,-202; MOVE,23,B,408; MOVE,24,U,-201; MOVE,25,B,204; MOVE,26,U,201; MOVE,27,B,408; MOVE,28,U,201; MOVE,29,B,-204; MOVE,30,U,-201; MOVE,31,B,204; MOVE,32,U,201; MOVE,33,B,204; MOVE,34,U,-201; MOVE,35,R,205; MOVE,36,B,204; MOVE,37,D,202; MOVE,38,B,-204; MOVE,39,D,-202; MOVE,40,R,-205; MOVE,41,D,202; MOVE,42,B,204; MOVE,43,D,-202; MOVE,44,B,-204; MOVE,45,D,-202; MOVE,46,R,205; MOVE,47,D,404; MOVE,48,B,-204; MOVE,49,D,-202; MOVE,50,B,-204; MOVE,51,D,202; MOVE,52,B,204; MOVE,53,D,-202; MOVE,54,B,-204; MOVE,55,R,205; MOVE,56,B,204; MOVE,57,R,205; MOVE,58,B,204; MOVE,59,R,205; MOVE,60,B,-204; MOVE,61,R,-205; MOVE,62,B,-204; MOVE,63,R,410`
Virtual signed pulse totals U,D,F,B,R,L: `201,0,0,2040,1435,-206`

### Case 20 (short)

Scramble: `2R 2B 2U`
Facelets: `OOORRORRROOOOORRRRYWWYWWWYYWYYWYYYWWGGGBGGBBBGGGGBBBBB`
Solution: `2U 2B 2R`
Motor/serial messages: `MOVE,1,U,402; MOVE,2,B,408; MOVE,3,R,410`
Virtual signed pulse totals U,D,F,B,R,L: `402,0,0,408,410,0`

### Case 23 (short)

Scramble: `2R D 2F`
Facelets: `RRORROOOOOORRORRORBYYBWWBWWWWGYYGYYGYBBGGWGGYBBWBBYWGG`
Solution: `2F 'D' 2R`
Motor/serial messages: `MOVE,1,F,406; MOVE,2,D,-202; MOVE,3,R,410`
Virtual signed pulse totals U,D,F,B,R,L: `0,-202,406,0,410,0`

### Case 24 (short)

Scramble: `'B' D 2L`
Facelets: `GGGBRRBRRBRROOOOOORYYWWBWWBYYGYYGOWWGGWGGWRRWYBBYBBYOO`
Solution: `'D' 2L U 2B 'U' 'B' 'D' B D 'B' 'R' U R 'D' 'R' 'U' R D 2L B L B 'L' 'B' 'L' 'B' 'L' B 'L'`
Motor/serial messages: `MOVE,1,D,-202; MOVE,2,L,412; MOVE,3,U,201; MOVE,4,B,408; MOVE,5,U,-201; MOVE,6,B,-204; MOVE,7,D,-202; MOVE,8,B,204; MOVE,9,D,202; MOVE,10,B,-204; MOVE,11,R,-205; MOVE,12,U,201; MOVE,13,R,205; MOVE,14,D,-202; MOVE,15,R,-205; MOVE,16,U,-201; MOVE,17,R,205; MOVE,18,D,202; MOVE,19,L,412; MOVE,20,B,204; MOVE,21,L,206; MOVE,22,B,204; MOVE,23,L,-206; MOVE,24,B,-204; MOVE,25,L,-206; MOVE,26,B,-204; MOVE,27,L,-206; MOVE,28,B,204; MOVE,29,L,-206`
Virtual signed pulse totals U,D,F,B,R,L: `0,-202,0,408,0,206`

### Case 25 (short)

Scramble: `D U 'L' 2U`
Facelets: `RRRRRRBWGGYBOOOOOOBOOBWBRWBOYGGYGGRRWGWBGWYGWYWWYBBYYY`
Solution: `'B' 'U' 'F' L F 'D' B 'L' 'F' D F B D 2B 'D' B D 'B' 'D' R B 'R' 2B 'L' 'B' L 'U' 'B' U L B 'L' 2B L B 'L' 2B L 'B' 'L' U R B 'R' 'B' 'U' D B L 'B' 'L' 'D' R 2B 2R 'B' 2R 'B' 2R 2B R 2B D B 'D' 'B' 'D' R 2D 'B' 'D' 'B' D B 'D' 'R'`
Motor/serial messages: `MOVE,1,B,-204; MOVE,2,U,-201; MOVE,3,F,-203; MOVE,4,L,206; MOVE,5,F,203; MOVE,6,D,-202; MOVE,7,B,204; MOVE,8,L,-206; MOVE,9,F,-203; MOVE,10,D,202; MOVE,11,F,203; MOVE,12,B,204; MOVE,13,D,202; MOVE,14,B,408; MOVE,15,D,-202; MOVE,16,B,204; MOVE,17,D,202; MOVE,18,B,-204; MOVE,19,D,-202; MOVE,20,R,205; MOVE,21,B,204; MOVE,22,R,-205; MOVE,23,B,408; MOVE,24,L,-206; MOVE,25,B,-204; MOVE,26,L,206; MOVE,27,U,-201; MOVE,28,B,-204; MOVE,29,U,201; MOVE,30,L,206; MOVE,31,B,204; MOVE,32,L,-206; MOVE,33,B,408; MOVE,34,L,206; MOVE,35,B,204; MOVE,36,L,-206; MOVE,37,B,408; MOVE,38,L,206; MOVE,39,B,-204; MOVE,40,L,-206; MOVE,41,U,201; MOVE,42,R,205; MOVE,43,B,204; MOVE,44,R,-205; MOVE,45,B,-204; MOVE,46,U,-201; MOVE,47,D,202; MOVE,48,B,204; MOVE,49,L,206; MOVE,50,B,-204; MOVE,51,L,-206; MOVE,52,D,-202; MOVE,53,R,205; MOVE,54,B,408; MOVE,55,R,410; MOVE,56,B,-204; MOVE,57,R,410; MOVE,58,B,-204; MOVE,59,R,410; MOVE,60,B,408; MOVE,61,R,205; MOVE,62,B,408; MOVE,63,D,202; MOVE,64,B,204; MOVE,65,D,-202; MOVE,66,B,-204; MOVE,67,D,-202; MOVE,68,R,205; MOVE,69,D,404; MOVE,70,B,-204; MOVE,71,D,-202; MOVE,72,B,-204; MOVE,73,D,202; MOVE,74,B,204; MOVE,75,D,-202; MOVE,76,R,-205`
Virtual signed pulse totals U,D,F,B,R,L: `-201,0,0,2448,1640,0`

## Protocol and edge cases

Source inspection: Pi sends `MOVE,<sequence>,<face>,<signed_steps>\n`, waits for matching ACK before DONE, handles ERR/timeouts, latches after failure, and executes sequentially. Mega parser checks format, sequence syntax, signed nonzero bounded pulse count, known face, busy state, and config verification. It ACKs accepted commands and DONE on completion. Firmware does not enforce sequence uniqueness and rejects moves while unverified.

`RaspberryPi/test_workflow.py` covers move formulas and fake serial ACK/DONE, malformed/wrong IDs, timeout, error and disconnect cases. It could not run: `python.exe` and `python3.exe` WindowsApps launchers are inaccessible. Thus these are not counted as runtime passes. Zero/negative values, unknown IDs, malformed protocol and duplicate IDs were source-inspected only.

## Failures and conclusions

The CSV captures all exact failing inputs and outputs. The 13 replay failures are solver/replay failures; first observable mismatch is the final-state comparison. No independent correct solution exists to identify a first incorrect token. Motor generation was not continued for those cases.

Case 64 retains the known five-turn regression: `D2 L B' F2 R` (listed in CSV as `2D L 'B 2F R`). It fails replay before motor conversion; this is the existing variedSequence in solver_regression.cpp.

Replay results: 51/64 pass, 13 fail. The end-to-end simulated workflow is NOT established. Facelet generation and solver replay were exercised; runtime motor conversion, serial, and Mega execution were not. No physical success is claimed.


