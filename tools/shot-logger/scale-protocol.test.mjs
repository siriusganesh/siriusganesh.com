// Run: node tools/shot-logger/scale-protocol.test.mjs
import assert from "node:assert/strict";
import { buildCommand, parseWeightPacket, xorChecksum, ShotDetector, COMMANDS } from "./scale-protocol.js";

// Command checksum: 03 0A 01 00 00 -> 03^0A^01 = 08
assert.deepEqual(Array.from(buildCommand(COMMANDS.tare)), [0x03, 0x0a, 0x01, 0x00, 0x00, 0x08]);
// Tare and start: 03^0A^07 = 0E
assert.equal(buildCommand(COMMANDS.tareAndStart)[5], 0x0e);

function packet({ ms = 0, weight = 0, flow = 0, battery = 80, wSign = 0x2b, fSign = 0x2b } = {}) {
  const b = new Uint8Array(20);
  b[0] = 0x03; b[1] = 0x0b;
  b[2] = (ms >> 16) & 0xff; b[3] = (ms >> 8) & 0xff; b[4] = ms & 0xff;
  b[5] = 0x01; b[6] = wSign;
  const w = Math.round(weight * 100);
  b[7] = (w >> 16) & 0xff; b[8] = (w >> 8) & 0xff; b[9] = w & 0xff;
  b[10] = fSign;
  const f = Math.round(flow * 100);
  b[11] = (f >> 8) & 0xff; b[12] = f & 0xff;
  b[13] = battery;
  b[19] = xorChecksum(b.slice(0, 19));
  return b;
}

const p = parseWeightPacket(packet({ ms: 27500, weight: 36.4, flow: 1.25, battery: 77 }));
assert.equal(p.checksumOk, true);
assert.equal(p.seconds, 27.5);
assert.equal(p.weight, 36.4);
assert.equal(p.flow, 1.25);
assert.equal(p.battery, 77);

const neg = parseWeightPacket(packet({ weight: 0.5, wSign: 0x2d }));
assert.equal(neg.weight, -0.5);

const bad = packet({ weight: 10 }); bad[19] ^= 0xff;
assert.equal(parseWeightPacket(bad).checksumOk, false);
assert.equal(parseWeightPacket(new Uint8Array(19)), null);
assert.equal(parseWeightPacket(new Uint8Array(20)), null); // header 00 00

// Shot detector: 10 packets per second. Idle, run 28 s, then 2.5 s still.
const d = new ShotDetector();
const events = [];
let now = 0;
const feed = (ms, weight) => { const e = d.push(parseWeightPacket(packet({ ms, weight })), now); if (e) events.push(e); now += 100; };
for (let i = 0; i < 20; i++) feed(0, 18.0);              // idle, timer 0
for (let i = 1; i <= 280; i++) feed(i * 100, 18 + i * 0.13); // running 28 s
const endW = 18 + 280 * 0.13;
for (let i = 0; i < 30; i++) feed(28000, endW);           // still 3 s
assert.equal(events.length, 2);
assert.equal(events[0].type, "start");
assert.equal(events[1].type, "end");
assert.equal(events[1].seconds, 28);
assert.ok(Math.abs(events[1].weight - endW) < 0.01);

// A short timer blip under minShotSeconds must not produce an end event.
const d2 = new ShotDetector(); const ev2 = []; now = 0;
const feed2 = (ms, w) => { const e = d2.push(parseWeightPacket(packet({ ms, weight: w })), now); if (e) ev2.push(e); now += 100; };
for (let i = 0; i < 5; i++) feed2(0, 5);
for (let i = 1; i <= 10; i++) feed2(i * 100, 5);
for (let i = 0; i < 30; i++) feed2(1000, 5);
assert.deepEqual(ev2.map((e) => e.type), ["start"]);

console.log("all tests passed");
