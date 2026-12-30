// Test shadow lift curve behavior
import { applyTonalCurve } from '../engine/colorAsciiEngine.ts';

console.log('Shadow lift curve test:');
const lift = 15;

for (const y of [0, 5, 10, 15, 20, 30, 50, 100, 150, 200, 255]) {
  const before = applyTonalCurve(y, 1, 0, 1);
  const after = applyTonalCurve(y, 1, lift, 1);
  const delta = after - before;
  console.log(`Y=${String(y).padStart(3)} -> before=${before.toFixed(2)}, after=${after.toFixed(2)}, delta=${delta.toFixed(2)}`);
}

// Verify at t < 0.2 (deep shadows)
console.log('\nDeep shadow behavior (t < 0.2):');
for (const y of [5, 10, 15, 20, 30]) {
  const after = applyTonalCurve(y, 1, 15, 1);
  const t = y / 255;
  console.log(`Y=${y}, t=${t.toFixed(3)} -> lifted to ${after.toFixed(2)}`);
}