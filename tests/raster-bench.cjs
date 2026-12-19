// node tests/raster-bench.cjs [baseline commit] — run in a clone with history.
'use strict';
const { execFileSync } = require('node:child_process');
const { runInThisContext } = require('node:vm');
const { performance } = require('node:perf_hooks');
const assert = require('node:assert/strict');
const path = require('node:path');
const PF = require('../src/core/pf.js');
require('../src/core/effect.js');
require('../src/core/templates.js');
const base = process.argv[2] || '2822ff3';
assert.match(base, /^[a-f0-9]{7,40}$/i);
const source = execFileSync('git', ['show', base + ':src/core/raster.js'], {
  cwd: path.join(__dirname, '..'), encoding: 'utf8',
});
// Execute both versions in this realm so TypedArray performance is comparable.
const Old = runInThisContext('(function(module){' + source + '\nreturn module.exports;})')({ exports: {} });
const Current = require('../src/core/raster.js');
const ids = Object.keys(PF.TEMPLATES);
let checked = 0;
for (const size of [64, 256, 512]) {
  const old = new Old(size), now = new Current(size);
  let a, b;
  for (const template of ids) {
    const eff = PF.makeEffect({ template, seed: 42, canvasSize: size });
    for (const k of [0, Math.floor(eff.thumbTime() * PF.FPS), eff.frameCount() - 1]) {
      eff.renderFrame(k, old);
      eff.renderFrame(k, now);
      for (const dim of [false, true]) {
        a = old.composite(a, dim);
        b = now.composite(b, dim);
        assert.ok(Buffer.from(a.buffer).equals(Buffer.from(b.buffer)), [template, size, k, dim].join('/'));
        checked++;
      }
    }
  }
}
console.log('Identical RGBA samples:', checked, 'baseline:', base, 'Node', process.version);
function measure(R, effect, n, cache) {
  const out = new Uint8ClampedArray(R.size * R.size * 4);
  const start = performance.now();
  for (let i = 0; i < n; i++) {
    const k = Math.floor(i * effect.frameCount() / n);
    if (cache) cache.render(effect, k, R, out, false);
    else {
      effect.renderFrame(k, R);
      R.composite(out, false);
    }
  }
  return performance.now() - start;
}
const median = xs => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
for (const template of ['rain_storm', 'pickup_sparkle', 'magic_explosion', 'flame_jet', 'ambient_fog', 'magic_explosion (replay)']) {
  const replay = template.endsWith(' (replay)');
  const size = replay ? 256 : 512;
  const cache = replay ? new PF.PreviewFrames(36 * 1024 * 1024) : null;
  const effect = PF.makeEffect({ template: template.split(' ')[0], seed: 42, canvasSize: size });
  const n = replay ? effect.frameCount() : 60;
  const old = new Old(size), now = new Current(size), before = [], after = [];
  for (let i = 0; i < 8; i++) {
    const first = measure(i % 2 ? old : now, effect, n, i % 2 ? null : cache);
    const second = measure(i % 2 ? now : old, effect, n, i % 2 ? cache : null);
    if (!i) continue; // warm-up
    before.push(i % 2 ? first : second);
    after.push(i % 2 ? second : first);
  }
  console.log(template, size, n + ' frames', median(before).toFixed(2), '->', median(after).toFixed(2),
    'ms', (median(before) / median(after)).toFixed(2) + 'x');
}
