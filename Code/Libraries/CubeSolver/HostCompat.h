// Minimal host-side compatibility for compiling the existing solver on Linux.
// Arduino builds continue to use the platform's real String and Serial APIs.
#ifndef CubeSolver_HostCompat_H
#define CubeSolver_HostCompat_H

#include <iostream>
#include <string>

class String : public std::string {
 public:
  using std::string::string;
  String(const std::string &value) : std::string(value) {}
  String(int value) : std::string(std::to_string(value)) {}
  String(unsigned int value) : std::string(std::to_string(value)) {}
  char charAt(unsigned int index) const { return at(index); }
};

inline String operator+(const String &left, const String &right) {
  return String(static_cast<const std::string &>(left) + static_cast<const std::string &>(right));
}
inline String operator+(const char *left, const String &right) {
  return String(left) + right;
}
inline String operator+(int left, const String &right) {
  return String(left) + right;
}
inline String operator+(const String &left, const char *right) {
  return left + String(right);
}

class HostSerial {
 public:
  template <typename T> void print(const T &) const {}
  template <typename T> void println(const T &) const {}
  void println() const {}
};
static HostSerial Serial;

#endif
