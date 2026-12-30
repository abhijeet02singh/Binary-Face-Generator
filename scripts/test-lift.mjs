// Simple shadow lift verification
// Manually trace the calculation

const shadowLift = 15;

function applyTonalCurve(y, gamma = 1, shadowLift = 0, outputGamma = 1) {
  let v = 255 * Math.pow(Math.max(0, y) / 255, gamma);
  
  if (shadowLift > 0) {
    const lift = shadowLift / 100;
    const t = Math.max(0, Math.min(1, v / 255));
    
    // Exponential shadow lift: L(t) = 1 - exp(-k*t), k=3
    const k = 3;
    const liftAmount = 1 - Math.exp(-k * t);
    
    v = v + liftAmount * lift * 64;
  }
  
  if (outputGamma !== 1 && v > 0) {
    v = 255 * Math.pow(v / 255, outputGamma);
  }
  
  return Math.max(0, Math.min(255, v));
}

console.log('Shadow lift curve test (exponential):');
console.log('(shadowLift = 15%, contrast = 5, brightness = 0, threshold = 5)\n');

const yValues = [0, 5, 10, 15, 20, 30, 50, 100, 150, 200, 255];
for (const y of yValues) {
  const before = applyTonalCurve(y, 1, 0, 1);
  const after = applyTonalCurve(y, 1, shadowLift, 1);
  const delta = after - before;
  const t = y / 255;
  const liftAmount = 1 - Math.exp(-3 * t);
  console.log(`Y=${String(y).padStart(3)} -> before=${before.toFixed(2)}, after=${after.toFixed(2)}, delta=${delta.toFixed(2)}, t=${t.toFixed(3)}, liftAmt=${liftAmount.toFixed(3)}`);
}

// Test the actual black hair case
console.log('\n=== Black hair simulation ===');
const blackHairY = 26; // Rec.709 luminance of [30,25,20]
const afterContrast = 15.35; // After contrast=5
const lifted = applyTonalCurve(afterContrast, 1, 15, 1);
const yNorm = lifted / 255;
const threshold = 5 / 255;

console.log(`Yraw = ${blackHairY}`);
console.log(`YafterContrast = ${afterContrast.toFixed(2)}`);
console.log(`YafterLift = ${lifted.toFixed(2)}`);
console.log(`Ynorm = ${yNorm.toFixed(4)}`);
console.log(`thresholdNorm = ${threshold.toFixed(4)}`);
console.log(`Visible? ${yNorm >= threshold ? 'YES' : 'NO'}`);