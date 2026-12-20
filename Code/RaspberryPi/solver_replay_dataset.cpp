// Replay every deterministic solver case stored in solver_replay_results.csv.
// Build alongside the original CubeSolver.cpp; this is a host-side regression
// runner and does not call or replace the Arduino solver implementation.
#include <fstream>
#include <iostream>
#include <map>
#include <string>
#include <vector>

#include "CubeSolver.h"

extern char cube[6][9];
static const char kFaces[] = "UDFBRL";
static const char kColors[] = "ROWYGB";

static std::vector<std::string> parseCsvRow(const std::string &line) {
  std::vector<std::string> fields;
  std::string field;
  bool quoted = false;
  for (size_t i = 0; i < line.size(); ++i) {
    const char c = line[i];
    if (quoted && c == '"' && i + 1 < line.size() && line[i + 1] == '"') {
      field += '"';
      ++i;
    } else if (c == '"') {
      quoted = !quoted;
    } else if (c == ',' && !quoted) {
      fields.push_back(field);
      field.clear();
    } else {
      field += c;
    }
  }
  fields.push_back(field);
  return fields;
}

static bool tokenToTurn(const std::string &token, int &face, int &turns) {
  face = -1;
  turns = 1;
  std::string faceToken = token;
  if (token.size() == 2 && token[0] == '2') {
    faceToken = token.substr(1, 1);
    turns = 2;
  } else if (token.size() == 3 && token[0] == '\'' && token[2] == '\'') {
    faceToken = token.substr(1, 1);
    turns = 3;
  } else if (token.size() != 1) {
    return false;
  }
  for (int i = 0; i < 6; ++i) if (faceToken[0] == kFaces[i]) face = i;
  return face >= 0;
}

static std::string cubeState() {
  std::string state;
  state.reserve(54);
  for (int face = 0; face < 6; ++face)
    for (int block = 0; block < 9; ++block) state += cube[face][block];
  return state;
}

static bool testMoveTokens() {
  char solved[6][9];
  for (int face = 0; face < 6; ++face)
    for (int block = 0; block < 9; ++block) solved[face][block] = kColors[face];

  int failures = 0;
  for (int face = 0; face < 6; ++face) {
    for (int turns = 1; turns <= 3; ++turns) {
      const std::string token = turns == 1 ? std::string(1, kFaces[face])
          : turns == 2 ? "2" + std::string(1, kFaces[face])
                       : "'" + std::string(1, kFaces[face]) + "'";
      Cube direct;
      direct.define(solved);
      direct.turn(face, turns);
      const std::string expected = cubeState();

      int parsedFace, parsedTurns;
      Cube parsed;
      parsed.define(solved);
      if (!tokenToTurn(token, parsedFace, parsedTurns)) {
        std::cout << "MOVE FAIL " << token << " (parse)\n";
        ++failures;
        continue;
      }
      parsed.turn(parsedFace, parsedTurns);
      const bool passed = cubeState() == expected;
      std::cout << "MOVE " << token << ' ' << (passed ? "PASS" : "FAIL") << '\n';
      if (!passed) ++failures;
    }
  }
  return failures == 0;
}

static bool validFacelets(const std::string &state) {
  if (state.size() != 54) return false;
  int counts[6] = {};
  for (char sticker : state) {
    int color = 0;
    while (color < 6 && sticker != kColors[color]) ++color;
    if (color == 6) return false;
    ++counts[color];
  }
  for (int count : counts) if (count != 9) return false;
  for (int face = 0; face < 6; ++face)
    if (state[face * 9 + 4] != kColors[face]) return false;
  return true;
}

int main(int argc, char **argv) {
  if (argc != 2) {
    std::cerr << "Usage: solver_replay_dataset <solver_replay_results.csv>\n";
    return 2;
  }
  std::ifstream input(argv[1]);
  if (!input) {
    std::cerr << "Cannot open dataset: " << argv[1] << '\n';
    return 2;
  }

  std::string line;
  if (!std::getline(input, line)) {
    std::cerr << "Dataset is empty\n";
    return 2;
  }
  int cases = 0, failures = 0;
  std::map<std::string, std::string> repeatedSolutions;
  std::map<std::string, std::string> repeatedScrambles;
  while (std::getline(input, line)) {
    const std::vector<std::string> fields = parseCsvRow(line);
    if (fields.size() < 4 || !validFacelets(fields[3])) {
      std::cerr << "Malformed or invalid dataset row " << (cases + 2) << '\n';
      return 2;
    }

    char state[6][9];
    for (int i = 0; i < 54; ++i) state[i / 9][i % 9] = fields[3][i];
    Cube solver;
    solver.define(state);
    solver.solve();
    const int moveCount = solver.getMoveNum();
    bool passed = moveCount >= 0 && moveCount <= 100;
    std::vector<String> solution;
    for (int i = 0; passed && i < moveCount; ++i) solution.push_back(solver.getMove(i));

    if (passed) {
      solver.define(state);
      for (const String &token : solution) {
        int face, turns;
        if (!tokenToTurn(token, face, turns)) {
          passed = false;
          break;
        }
        solver.turn(face, turns);
      }
    }
    if (passed) {
      for (int face = 0; face < 6; ++face)
        for (int block = 0; block < 9; ++block)
          if (cube[face][block] != kColors[face]) passed = false;
    }

    const std::string category = fields[1];
    if (category == "repeat-a" || category == "repeat-b") {
      std::string joined;
      for (const String &token : solution) joined += token + " ";
      repeatedSolutions[category] = joined;
      repeatedScrambles[category] = fields[2];
    }
    std::cout << fields[0] << ' ' << category << ' '
              << (passed ? "PASS" : "FAIL") << " (" << moveCount << " moves)\n";
    ++cases;
    if (!passed) ++failures;
  }

  const bool repeatedMatch =
      repeatedScrambles.count("repeat-a") && repeatedScrambles.count("repeat-b") &&
      repeatedSolutions.count("repeat-a") && repeatedSolutions.count("repeat-b") &&
      repeatedScrambles["repeat-a"] == repeatedScrambles["repeat-b"] &&
      repeatedSolutions["repeat-a"] == repeatedSolutions["repeat-b"];
  if (!repeatedMatch) {
    std::cerr << "Repeated scramble solutions differ\n";
    ++failures;
  }
  const bool movesPass = testMoveTokens();
  if (!movesPass) ++failures;

  std::cout << "SUMMARY cases=" << cases << " replay_failures=" << failures
            << " repeated_solution_match=" << (repeatedMatch ? "yes" : "no")
            << " token_failures=" << (movesPass ? 0 : 1) << '\n';
  return failures == 0 && cases == 194 ? 0 : 1;
}
