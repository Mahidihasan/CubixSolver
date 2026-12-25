// Linux command-line entry point for the original CubeSolver implementation.
#include <iostream>
#include <string>
#include "CubeSolver.h"

extern char cube[6][9];
static const char faceNames[] = "UDFBRL";

static bool replay(Cube &solver, const String &token) {
  String face = token;
  int turns = 1;
  if (token.length() == 2 && token[0] == '2') {
    face = token.substr(1, 1);
    turns = 2;
  } else if (token.length() == 3 && token[0] == '\'' && token[2] == '\'') {
    face = token.substr(1, 1);
    turns = 3;
  } else if (token.length() != 1) {
    return false;
  }
  int index = 0;
  while (index < 6 && face[0] != faceNames[index]) ++index;
  if (index == 6) return false;
  solver.turn(index, turns);
  return true;
}

int main(int argc, char **argv) {
  if (argc != 2) {
    std::cerr << "Usage: solver_cli <54 facelets in U,D,F,B,R,L face order>\n";
    return 2;
  }
  const std::string state(argv[1]);
  if (state.size() != 54) {
    std::cerr << "Cube state must contain exactly 54 facelets\n";
    return 2;
  }
  const char valid[] = "ROWYGB";
  int counts[6] = {};
  char inputCube[6][9];
  for (size_t i = 0; i < state.size(); ++i) {
    int color = 0;
    while (color < 6 && state[i] != valid[color]) ++color;
    if (color == 6) {
      std::cerr << "Invalid facelet character; use R,O,W,Y,G,B\n";
      return 2;
    }
    ++counts[color];
    inputCube[i / 9][i % 9] = state[i];
  }
  for (int color = 0; color < 6; ++color) {
    if (counts[color] != 9) {
      std::cerr << "Each color must appear exactly nine times\n";
      return 2;
    }
  }
  const char expected[] = "ROWYGB";
  for (int face = 0; face < 6; ++face) {
    if (inputCube[face][4] != expected[face]) {
      std::cerr << "Cube centers must match U,D,F,B,R,L face order (R,O,W,Y,G,B)\n";
      return 2;
    }
  }

  Cube solver;
  solver.define(inputCube);
  solver.solve();
  if (solver.hasError()) {
    std::cerr << "Solver rejected an invalid internal transition or exceeded its move capacity\n";
    return 3;
  }
  const int moveCount = solver.getMoveNum();
  if (moveCount < 0 || moveCount > 100) {
    std::cerr << "Solver returned an invalid move count\n";
    return 3;
  }
  String solution[100];
  for (int i = 0; i < moveCount; ++i) {
    solution[i] = solver.getMove(i);
    if (solution[i].empty()) {
      std::cerr << "Solver returned an empty move token\n";
      return 3;
    }
  }
  solver.define(inputCube);
  for (int i = 0; i < moveCount; ++i) {
    if (!replay(solver, solution[i])) {
      std::cerr << "Solver returned an invalid move token\n";
      return 3;
    }
  }
  for (int face = 0; face < 6; ++face) for (int block = 0; block < 9; ++block) {
    if (::cube[face][block] != expected[face]) {
      std::cerr << "Solver output failed cube-state replay; refusing to execute it\n";
      return 3;
    }
  }
  for (int i = 0; i < moveCount; ++i) {
    if (i) std::cout << ' ';
    std::cout << solution[i];
  }
  std::cout << '\n';
  return 0;
}
