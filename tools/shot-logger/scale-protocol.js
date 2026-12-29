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
//
// Start: the timer value rises.
// Stop: the timer stops rising. In auto mode the Mini holds the result on its
// display but reports time 0 in its packets after it stops, so the shot time is
// the last running timer value, not the value in the packet that shows the stop.
// End: after the stop, the weight stays within weightTolerance for holdMs.
// The end event carries two weights, so the yield choice can be made later:
//   weightAtStop: weight in the last packet with a rising timer
//   weight: settled weight at the end of the hold (includes any drips)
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
    this.runMs = 0;          // last timer value seen while it was rising
    this.runWeight = null;   // weight in that packet
    this.settleSince = null; // when the weight last became still after the stop
    this.settleWeight = null;
  }

  // Returns an event object or null.
  push(packet, nowMs) {
    let event = null;
    const rising = this.lastMs !== null && packet.ms > this.lastMs;

    if (!this.running) {
      if (rising) {
        this.running = true;
        this.runMs = packet.ms;
        this.runWeight = packet.weight;
        this.settleSince = null;
        event = { type: "start", ms: packet.ms, weight: packet.weight };
      }
    } else if (rising) {
      // Timer is running (again). Cancel any settle in progress.
      this.runMs = packet.ms;
      this.runWeight = packet.weight;
      this.settleSince = null;
    } else if (this.lastMs !== null) {
      // Timer is not rising: frozen, or reset to 0 by the scale.
      if (this.settleSince === null || Math.abs(packet.weight - this.settleWeight) > this.weightTolerance) {
        this.settleSince = nowMs;
        this.settleWeight = packet.weight;
      } else if (nowMs - this.settleSince >= this.holdMs) {
        this.running = false;
        this.settleSince = null;
        const seconds = this.runMs / 1000;
        if (seconds >= this.minShotSeconds) {
          event = { type: "end", seconds, weight: packet.weight, weightAtStop: this.runWeight };
        }
      }
    }
    this.lastMs = packet.ms;
    return event;
  }
}
