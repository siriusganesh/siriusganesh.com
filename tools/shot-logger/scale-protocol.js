// BOOKOO Themis Mini BLE protocol helpers for the hosted shot logger.
// Source: github.com/BooKooCode/OpenSource, bookoo_mini_scale/protocols.md
// Same code as github.com/siriusganesh/bookoo-ble-bridge (protocol.js).

export const SERVICE_UUID = 0x0ffe;
export const WEIGHT_CHAR_UUID = 0xff11;
export const COMMAND_CHAR_UUID = 0xff12;

// Full 128-bit forms. Some WebKit-based BLE browsers do not accept short numeric UUIDs.
export const uuid128 = (n) => `0000${n.toString(16).padStart(4, "0")}-0000-1000-8000-00805f9b34fb`;
export const SERVICE_UUID_128 = uuid128(SERVICE_UUID);
export const WEIGHT_CHAR_UUID_128 = uuid128(WEIGHT_CHAR_UUID);
export const COMMAND_CHAR_UUID_128 = uuid128(COMMAND_CHAR_UUID);

export const COMMANDS = {
  tare: 0x01,
  startTimer: 0x04,
  stopTimer: 0x05,
  resetTimer: 0x06,
  tareAndStart: 0x07,
};

// XOR of all bytes before the checksum byte.
export function xorChecksum(bytes) {
  let sum = 0;
  for (const b of bytes) sum ^= b;
  return sum & 0xff;
}

// Build a 6-byte command: 03 0A cmd d2 d3 checksum.
export function buildCommand(cmd, d2 = 0, d3 = 0) {
  const body = [0x03, 0x0a, cmd, d2, d3];
  return new Uint8Array([...body, xorChecksum(body)]);
}

export function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");
}

// Sign byte meaning is not stated in the doc. ASCII '-' (0x2d) or 0x01 is treated as negative.
// The raw sign byte is returned so the page can show it.
function isNegative(signByte) {
  return signByte === 0x2d || signByte === 0x01;
}

// Parse one 20-byte weight packet. Returns null if length or header is wrong.
export function parseWeightPacket(bytes) {
  if (bytes.length !== 20) return null;
  if (bytes[0] !== 0x03 || bytes[1] !== 0x0b) return null;
  const checksumOk = xorChecksum(bytes.slice(0, 19)) === bytes[19];
  const ms = (bytes[2] << 16) | (bytes[3] << 8) | bytes[4];
  const weightRaw = (bytes[7] << 16) | (bytes[8] << 8) | bytes[9];
  const flowRaw = (bytes[11] << 8) | bytes[12];
  return {
    checksumOk,
    ms,
    seconds: ms / 1000,
    weightSignByte: bytes[6],
    weight: (isNegative(bytes[6]) ? -1 : 1) * (weightRaw / 100),
    flowSignByte: bytes[10],
    flow: (isNegative(bytes[10]) ? -1 : 1) * (flowRaw / 100),
    battery: bytes[13],
    standbyMin: ((bytes[14] << 8) | bytes[15]) / 10,
    beeper: bytes[16],
    smoothing: bytes[17],
  };
}

// Detects start and end of a shot from the packet stream.
// Start: timer value rises. End: timer value and weight both stay still for holdMs.
// Times use the packet arrival clock passed in as nowMs.
export class ShotDetector {
  constructor({ holdMs = 2000, weightTolerance = 0.1, minShotSeconds = 5 } = {}) {
    this.holdMs = holdMs;
    this.weightTolerance = weightTolerance;
    this.minShotSeconds = minShotSeconds;
    this.reset();
  }

  reset() {
    this.running = false;
    this.lastMs = null;
    this.stillSince = null;
    this.stillWeight = null;
  }

  // Returns an event object or null.
  push(packet, nowMs) {
    let event = null;
    const timerMoved = this.lastMs !== null && packet.ms !== this.lastMs;

    if (!this.running) {
      if (timerMoved && packet.ms > this.lastMs) {
        this.running = true;
        this.stillSince = null;
        event = { type: "start", ms: packet.ms, weight: packet.weight };
      }
    } else if (timerMoved) {
      this.stillSince = null;
    } else {
      // Timer did not change. Check weight stability.
      if (this.stillSince === null) {
        this.stillSince = nowMs;
        this.stillWeight = packet.weight;
      } else if (Math.abs(packet.weight - this.stillWeight) > this.weightTolerance) {
        this.stillSince = nowMs;
        this.stillWeight = packet.weight;
      } else if (nowMs - this.stillSince >= this.holdMs) {
        this.running = false;
        this.stillSince = null;
        if (packet.seconds >= this.minShotSeconds) {
          event = { type: "end", seconds: packet.seconds, weight: packet.weight };
        }
      }
    }
    this.lastMs = packet.ms;
    return event;
  }
}
