// Replay original solver output through the original Cube::turn transitions.
#include <iostream>
#include <string>
#include "CubeSolver.h"

extern char cube[6][9];
static const char faceColors[6] = {'R', 'O', 'W', 'Y', 'G', 'B'};

static bool applyToken(Cube &solver, const String &token) {
  int face = -1;
  int turns = 0;
  String body = token;
  if (token.length() == 3 && token[0] == '\'' && token[2] == '\'') {
    body = token.substr(1, 1);
    turns = 3;
  } else if (token.length() == 2 && token[0] == '2') {
    body = token.substr(1, 1);
    turns = 2;
  } else if (token.length() == 1) {
    turns = 1;
  } else {
    return false;
  }
  const char faceNames[] = "UDFBRL";
  for (int i = 0; i < 6; ++i) if (body[0] == faceNames[i]) face = i;
  if (face < 0) return false;
  solver.turn(face, turns);
  return true;
}

static bool runCase(const char *label, const int scramble[][2], int count) {
  Cube solver;
  char solved[6][9];
  for (int f = 0; f < 6; ++f) for (int b = 0; b < 9; ++b) solved[f][b] = faceColors[f];
  solver.define(solved);
  for (int i = 0; i < count; ++i) solver.turn(scramble[i][0], scramble[i][1]);
  char input[6][9];
  for (int f = 0; f < 6; ++f) for (int b = 0; b < 9; ++b) input[f][b] = cube[f][b];

  solver.define(input);
  solver.solve();
  String solution[100];
  int moveCount = solver.getMoveNum();
  if (moveCount < 0 || moveCount > 100) {
    std::cerr << label << ": invalid solution length " << moveCount << '\n';
    return false;
  }
  for (int i = 0; i < moveCount; ++i) solution[i] = solver.getMove(i);

  solver.define(input);
  for (int i = 0; i < moveCount; ++i) {
    if (!applyToken(solver, solution[i])) {
      std::cerr << label << ": invalid move token " << solution[i] << '\n';
      return false;
    }
  }
  for (int f = 0; f < 6; ++f) for (int b = 0; b < 9; ++b) {
    if (cube[f][b] != faceColors[f]) {
      std::cerr << label << ": replay did not solve cube at face " << f << ", block " << b << '\n';
      std::cerr << "solution:";
      for (int m = 0; m < moveCount; ++m) std::cerr << ' ' << solution[m];
      std::cerr << '\n';
      return false;
    }
  }
  std::cout << label << ": PASS (" << moveCount << " moves)\n";
  return true;
}

int main() {
  const int solved[][2] = {};
  const int shortSequence[][2] = {{0, 1}, {4, 1}, {2, 3}};
  const int variedSequence[][2] = {{1, 2}, {5, 1}, {3, 3}, {2, 2}, {4, 1}};
  bool ok = true;
  ok &= runCase("solved", solved, 0);
  for (int face = 0; face < 6; ++face) {
    for (int turns = 1; turns <= 3; ++turns) {
      const int oneMove[][2] = {{face, turns}};
      std::string label = "single-face-" + std::to_string(face) + "-turn-" + std::to_string(turns);
      ok &= runCase(label.c_str(), oneMove, 1);
    }
  }
  ok &= runCase("short-sequence", shortSequence, 3);
  ok &= runCase("varied-sequence", variedSequence, 5);
  return ok ? 0 : 1;
}
