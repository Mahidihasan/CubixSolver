// Standalone Arduino Mega 2560 motor executor for Raspberry Pi USB serial.
// Hardware operation is inhibited until the configuration below is verified.
#include <AccelStepper.h>
#include <limits.h>
#include <stdlib.h>
#include <string.h>

// Verify these settings against the actual motors, A4988 modules, and wiring.
namespace HardwareConfig {
const bool verified = false;  // Set true only after completing HARDWARE_ADAPTATION.md.
const uint8_t motorCount = 6;
const uint8_t stepPins[motorCount] = {22, 24, 26, 28, 30, 32};  // U,D,F,B,R,L
const uint8_t dirPins[motorCount]  = {23, 25, 27, 29, 31, 33};
// Unverified placeholders only; establish each value with that motor's wiring.
const bool invertDirection[motorCount] = {false, false, false, false, false, false};
// Set each A4988 MS1/MS2/MS3 strap physically; no MS pins are driven here.
// A Pi pulse calibration is required per face to account for wiring/mechanics.
const uint8_t enablePin = 34;  // A4988 ENABLE is active LOW; shared by all six.
const uint32_t baud = 115200;
const float maxSpeedStepsPerSecond[motorCount] = {200, 200, 200, 200, 200, 200};  // Individual placeholders.
const float accelerationStepsPerSecond2[motorCount] = {100, 100, 100, 100, 100, 100};  // Individual placeholders.
const long maxCommandSteps = 20000;
}

AccelStepper motors[HardwareConfig::motorCount] = {
  AccelStepper(AccelStepper::DRIVER, HardwareConfig::stepPins[0], HardwareConfig::dirPins[0]),
  AccelStepper(AccelStepper::DRIVER, HardwareConfig::stepPins[1], HardwareConfig::dirPins[1]),
  AccelStepper(AccelStepper::DRIVER, HardwareConfig::stepPins[2], HardwareConfig::dirPins[2]),
  AccelStepper(AccelStepper::DRIVER, HardwareConfig::stepPins[3], HardwareConfig::dirPins[3]),
  AccelStepper(AccelStepper::DRIVER, HardwareConfig::stepPins[4], HardwareConfig::dirPins[4]),
  AccelStepper(AccelStepper::DRIVER, HardwareConfig::stepPins[5], HardwareConfig::dirPins[5])
};
const char faces[] = "UDFBRL";
char lineBuffer[64];
uint8_t lineLength = 0;
bool discardingLine = false;
bool moving = false;
uint32_t activeSequence = 0;
uint8_t activeMotor = 0;

void replyError(const char *code) {
  Serial.print(F("ERR,")); Serial.println(code);
}

bool parseUnsigned(const char *s, uint32_t &value) {
  if (!*s) return false;
  value = 0;
  for (; *s; ++s) {
    if (*s < '0' || *s > '9') return false;
    uint8_t digit = static_cast<uint8_t>(*s - '0');
    if (value > (UINT32_MAX - digit) / 10) return false;
    value = value * 10 + digit;
  }
  return true;
}

bool parseSigned(const char *s, long &value) {
  bool negative = (*s == '-');
  if (negative) ++s;
  uint32_t magnitude;
  if (!parseUnsigned(s, magnitude) || magnitude > static_cast<uint32_t>(LONG_MAX)) return false;
  value = negative ? -static_cast<long>(magnitude) : static_cast<long>(magnitude);
  return true;
}

void handleLine(char *line) {
  if (strcmp(line, "PING") == 0) {
    Serial.println(F("PONG"));
    return;
  }
  // Readiness is explicit so the Pi can keep the UI in scan-only mode until
  // the hardware configuration has been reviewed and enabled.
  if (strcmp(line, "STATUS") == 0) {
    Serial.print(F("STATUS,"));
    Serial.println(!HardwareConfig::verified ? F("INHIBITED") : (moving ? F("BUSY") : F("READY")));
    return;
  }
  if (strcmp(line, "STOP") == 0) {
    if (moving) {
      uint32_t stoppedSequence = activeSequence;
      motors[activeMotor].setCurrentPosition(motors[activeMotor].currentPosition());
      digitalWrite(HardwareConfig::enablePin, HIGH);
      moving = false;
      Serial.print(F("STOPPED,")); Serial.println(stoppedSequence);
    } else {
      Serial.println(F("STOPPED,IDLE"));
    }
    return;
  }
  // MOVE,<sequence>,<face>,<signed_steps>\n ; one outstanding command at a time.
  uint8_t commas = 0;
  bool previousWasComma = true;
  for (const char *p = line; *p; ++p) {
    if (*p == ',') {
      if (previousWasComma) { replyError("FORMAT"); return; }
      ++commas;
      previousWasComma = true;
    } else {
      previousWasComma = false;
    }
  }
  if (commas != 3 || previousWasComma) { replyError("FORMAT"); return; }
  char *save = nullptr;
  char *command = strtok_r(line, ",", &save);
  char *seqText = strtok_r(nullptr, ",", &save);
  char *faceText = strtok_r(nullptr, ",", &save);
  char *stepsText = strtok_r(nullptr, ",", &save);
  char *extra = strtok_r(nullptr, ",", &save);
  if (!command || !seqText || !faceText || !stepsText || extra || strcmp(command, "MOVE") != 0) {
    replyError("FORMAT"); return;
  }
  uint32_t sequence;
  long steps;
  if (!parseUnsigned(seqText, sequence) || !*faceText || faceText[1] != '\0' ||
      !parseSigned(stepsText, steps) || steps == 0 || labs(steps) > HardwareConfig::maxCommandSteps) {
    replyError("RANGE"); return;
  }
  int faceIndex = -1;
  for (uint8_t i = 0; i < HardwareConfig::motorCount; ++i) if (faceText[0] == faces[i]) faceIndex = i;
  if (faceIndex < 0) { replyError("FACE"); return; }
  if (moving) { replyError("BUSY"); return; }
  if (!HardwareConfig::verified) { replyError("CONFIG_UNVERIFIED"); return; }

  activeSequence = sequence;
  activeMotor = static_cast<uint8_t>(faceIndex);
  long adjustedSteps = HardwareConfig::invertDirection[activeMotor] ? -steps : steps;
  motors[activeMotor].setMaxSpeed(HardwareConfig::maxSpeedStepsPerSecond[activeMotor]);
  motors[activeMotor].setAcceleration(HardwareConfig::accelerationStepsPerSecond2[activeMotor]);
  motors[activeMotor].move(adjustedSteps);
  digitalWrite(HardwareConfig::enablePin, LOW);
  moving = true;
  Serial.print(F("ACK,")); Serial.println(activeSequence);
}

void setup() {
  // Set output latch high before switching to OUTPUT to avoid an active-low pulse.
  digitalWrite(HardwareConfig::enablePin, HIGH);
  pinMode(HardwareConfig::enablePin, OUTPUT);  // Drivers disabled at startup.
  for (uint8_t i = 0; i < HardwareConfig::motorCount; ++i) {
    motors[i].setMaxSpeed(HardwareConfig::maxSpeedStepsPerSecond[i]);
    motors[i].setAcceleration(HardwareConfig::accelerationStepsPerSecond2[i]);
  }
  Serial.begin(HardwareConfig::baud);
  Serial.println(HardwareConfig::verified ? F("READY") : F("READY,INHIBITED"));
}

void loop() {
  while (Serial.available()) {
    char c = static_cast<char>(Serial.read());
    if (c == '\n') {
      if (discardingLine) {
        discardingLine = false;
        lineLength = 0;
        continue;
      }
      lineBuffer[lineLength] = '\0';
      if (lineLength && lineBuffer[lineLength - 1] == '\r') lineBuffer[lineLength - 1] = '\0';
      handleLine(lineBuffer);
      lineLength = 0;
    } else if (c >= 32 && c <= 126) {
      if (!discardingLine) {
        if (lineLength + 1 < sizeof(lineBuffer)) lineBuffer[lineLength++] = c;
        else {
          lineLength = 0;
          discardingLine = true;
          replyError("LINE_TOO_LONG");
        }
      }
    } else if (c == '\r') {
      continue;
    } else if (!discardingLine) {
      lineLength = 0;
      discardingLine = true;
      replyError("FORMAT");
    }
  }
  if (moving && motors[activeMotor].run()) {
    // run() returns true while work remains; completion is signaled below.
  }
  if (moving && motors[activeMotor].distanceToGo() == 0) {
    digitalWrite(HardwareConfig::enablePin, HIGH);
    moving = false;
    Serial.print(F("DONE,")); Serial.println(activeSequence);
  }
}
