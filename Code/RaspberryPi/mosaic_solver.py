"""Mosaic target solving built around the unchanged original cube solver.

The original solver returns moves that take a target state to the standard
solved cube. Reversing the sequence and inverting each turn gives the moves
from a standard solved cube to that Mosaic target.
"""
import subprocess


FACE_ORDER = "UDFBRL"
FACE_COLORS = "ROWYGB"
VALID_COLORS = set(FACE_COLORS)


def validate_target(target):
    if not isinstance(target, str) or len(target) != 54 or any(color not in VALID_COLORS for color in target):
        raise ValueError("mosaic target must contain exactly 54 R/O/W/Y/G/B facelets")
    if any(target[index * 9 + 4] != FACE_COLORS[index] for index in range(6)):
        raise ValueError("mosaic centers must match the U,D,F,B,R,L face convention")
    if any(target.count(color) != 9 for color in FACE_COLORS):
        raise ValueError("each mosaic color must appear exactly nine times")


def invert_move(move):
    if len(move) == 1 and move in FACE_ORDER:
        return "'" + move + "'"
    if len(move) == 2 and move[0] == "2" and move[1] in FACE_ORDER:
        return move
    if len(move) == 3 and move[0] == "'" and move[2] == "'" and move[1] in FACE_ORDER:
        return move[1]
    raise ValueError("original solver returned an unsupported move token")


class MosaicSolver:
    """Find a legal move sequence from the standard cube to a Mosaic target."""

    def __init__(self, solver_executable):
        self.solver_executable = str(solver_executable)

    def solve(self, target):
        validate_target(target)
        result = subprocess.run(
            [self.solver_executable, target],
            check=True,
            capture_output=True,
            text=True,
            timeout=30,
        )
        target_to_solved = result.stdout.strip().split()
        return [invert_move(move) for move in reversed(target_to_solved)]
