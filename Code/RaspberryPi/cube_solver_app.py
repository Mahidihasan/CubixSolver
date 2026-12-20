"""Run the original CubeSolver binary and send its unchanged moves to the Mega."""
import argparse
import subprocess

from mega_serial import MegaClient, execute_solution


def parse_calibration(value):
    """Parse per-face calibrated values such as U=800,D=802,F=799,B=801,R=810,L=798."""
    result = {}
    try:
        for entry in value.split(","):
            face, pulse_text = entry.split("=", 1)
            if face in result or face not in "UDFBRL" or len(face) != 1:
                raise ValueError
            result[face] = int(pulse_text)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("use six unique FACE=PULSES values, e.g. U=800,D=800,F=800,B=800,R=800,L=800") from exc
    if set(result) != set("UDFBRL") or any(pulses <= 0 for pulses in result.values()):
        raise argparse.ArgumentTypeError("all six face calibrations must be positive")
    return result


def solve(cube_facelets, solver_executable):
    result = subprocess.run(
        [solver_executable, cube_facelets], check=True, capture_output=True, text=True
    )
    output = result.stdout.strip()
    return output.split() if output else []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cube", help="54 facelets in U,D,F,B,R,L face order; colors R,O,W,Y,G,B")
    parser.add_argument("--solver", default="./solver_cli", help="path to native original-solver executable")
    parser.add_argument("--port", required=True, help="Mega serial port, e.g. /dev/ttyACM0")
    parser.add_argument("--quarter-turn-steps", type=parse_calibration, required=True,
                        help="six calibrated pulse counts: U=...,D=...,F=...,B=...,R=...,L=...")
    args = parser.parse_args()

    moves = solve(args.cube, args.solver)
    print(f"Original solver returned {len(moves)} moves: {' '.join(moves)}")
    client = MegaClient(args.port)
    try:
        execute_solution(moves, client, args.quarter_turn_steps)
    finally:
        client.close()
    print("Solution execution completed.")


if __name__ == "__main__":
    main()
