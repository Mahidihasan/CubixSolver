"""Offline CLI fixtures for the Cubix solver; does not open a serial port."""
import subprocess
import sys

SOLVED = "R" * 9 + "O" * 9 + "W" * 9 + "Y" * 9 + "G" * 9 + "B" * 9
# Verified U-turn facelets from solver_replay_results.csv (test ID 1).
U_TURN = "RRRRRRRRROOOOOOOOOGWWGWWGWWBYYBYYBYYYGGYGGYGGWBBWBBWBB"
UNSOLVABLE_STRIPE = "RRROROOROOOORORRORWWWYWYYWYYYYWYWWYWGGGBGBBGBBBBGBGGBG"


def run(executable, state):
    return subprocess.run([executable, state], capture_output=True, text=True, timeout=30)


def main():
    if len(sys.argv) != 2:
        raise SystemExit("usage: python3 solver_fixture_check.py <path-to-solver_cli>")
    cases = (("solved", SOLVED, 0, ""), ("single-U", U_TURN, 0, "'U'"),
             ("unsolvable-stripe", UNSOLVABLE_STRIPE, 3, None))
    failed = False
    for name, state, expected_rc, expected_stdout in cases:
        result = run(sys.argv[1], state)
        passed = result.returncode == expected_rc
        if expected_stdout is not None:
            passed = passed and result.stdout.strip() == expected_stdout
        print(f"{name}: {'PASS' if passed else 'FAIL'} rc={result.returncode} moves={result.stdout.strip()!r}")
        if not passed:
            print(result.stderr.strip(), file=sys.stderr)
            failed = True
    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    main()
