// Renders every game sound offline in headless Chrome (OfflineAudioContext, through the real master
// bus) and measures it: peak, loudest 50 ms, length, share of energy above 5 kHz. Fails on clipping,
// harsh highs or a sound much longer than designed. Nobody has listened to these numbers; they only
// catch what can be measured.
// Usage: node tools/audio-check.mjs
// The render code below runs inside the page, where OfflineAudioContext exists.
/* global OfflineAudioContext */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'warn', server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
await page.goto('http://localhost:5199/data/MAP.md');

const report = await page.evaluate(async () => {
  const audio = await import('/src/audio/index.ts');
  const { audioTuning: t, fruitChain } = await import('/src/content/index.ts');
  const SR = 48000;
  const top = fruitChain.length - 1;
  const steady = { ...t, variation: { pitchCents: 0, gain: 0, timing: 0 } };
  const mixer = () => audio.createMixer(steady, fruitChain.length, () => 0.5);

  async function render(cues, seconds) {
    const ctx = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
    const bus = audio.buildBus(ctx, t.master);
    const st = { ctx, out: bus.sfx, noise: audio.noiseBuffer(ctx), tuning: t };
    for (const c of cues) audio.renderCue(st, c, 0.01);
    return (await ctx.startRendering()).getChannelData(0);
  }

  function spectrum(x) {
    let n = 1;
    while (n < x.length) n <<= 1;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    re.set(x);
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) [re[i], re[j]] = [re[j], re[i]];
    }
    for (let len = 2; len <= n; len <<= 1) {
      const a = (-2 * Math.PI) / len;
      for (let i = 0; i < n; i += len)
        for (let k = 0; k < len / 2; k++) {
          const wr = Math.cos(a * k);
          const wi = Math.sin(a * k);
          const p = i + k;
          const q = p + len / 2;
          const tr = re[q] * wr - im[q] * wi;
          const ti = re[q] * wi + im[q] * wr;
          re[q] = re[p] - tr;
          im[q] = im[p] - ti;
          re[p] += tr;
          im[p] += ti;
        }
    }
    const power = new Float64Array(n / 2);
    for (let k = 1; k < n / 2; k++) power[k] = re[k] ** 2 + im[k] ** 2;
    return { power, binHz: SR / n };
  }

  function fftEnergyAbove(x, hz) {
    const { power, binHz } = spectrum(x);
    let all = 0;
    let high = 0;
    let centroid = 0;
    for (let k = 1; k < power.length; k++) {
      const e = power[k];
      const f = k * binHz;
      all += e;
      centroid += e * f;
      if (f >= hz) high += e;
    }
    return { high: high / all, centroid: centroid / all };
  }

  /**
   * Tallest narrow peak between 400 Hz and 2 kHz against the average of the 50 Hz bands within 400 Hz
   * on either side of it. A thud falls smoothly and scores low; a ring or an empty can is a tall spike.
   */
  function midPeakRatio(x) {
    const { power, binHz } = spectrum(x);
    const w = Math.max(1, Math.round(50 / binHz));
    const band = (hz) => {
      let e = 0;
      const k0 = Math.round(hz / binHz);
      for (let j = k0; j < k0 + w; j++) e += power[j] ?? 0;
      return e;
    };
    let worst = 0;
    for (let hz = 400; hz < 2000; hz += 25) {
      let sum = 0;
      let count = 0;
      for (let d = 50; d <= 400; d += 50) {
        for (const o of [hz - d, hz + d]) {
          if (o < 100) continue;
          sum += band(o);
          count++;
        }
      }
      worst = Math.max(worst, band(hz) / (sum / count + 1e-12));
    }
    return worst;
  }

  /** Strongest frequency near `around` Hz in the window starting at `from` seconds (Hann, zero-padded). */
  function pitchAt(x, from, len, around) {
    const a = Math.round(from * SR);
    const m = Math.round(len * SR);
    const pad = new Float32Array(1 << 17);
    for (let i = 0; i < m; i++)
      pad[i] = (x[a + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / m));
    const { power, binHz } = spectrum(pad);
    let best = 0;
    let at = 0;
    for (let k = Math.floor((around * 0.8) / binHz); k < (around * 1.3) / binHz; k++)
      if (power[k] > best) [best, at] = [power[k], k];
    return at * binHz;
  }

  async function measure(name, cues) {
    const designed = Math.max(...cues.map((c) => c.delay + audio.cueLength(c, t)));
    const x = await render(cues, designed + 0.5);
    let peak = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v));
    const win = SR * 0.05;
    let loud = 0;
    for (let i = 0; i + win <= x.length; i += win / 2) {
      let s = 0;
      for (let j = i; j < i + win; j++) s += x[j] ** 2;
      loud = Math.max(loud, Math.sqrt(s / win));
    }
    let last = 0;
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.001) last = i;
    const { high, centroid } = fftEnergyAbove(x, 5000);
    // Merge pop: pitch near the note in 10-40 ms against 40-70 ms, to catch a rising chirp.
    let sweepUp = 0;
    if (cues.length === 1 && cues[0].sound === 'merge') {
      const early = pitchAt(x, 0.016, 0.024, cues[0].hz);
      const late = pitchAt(x, 0.044, 0.024, cues[0].hz);
      sweepUp = Math.max(0, late / early - 1);
    }
    const db = (v) => Math.round(20 * Math.log10(Math.max(v, 1e-9)) * 10) / 10;
    return {
      name,
      voices: cues.length,
      peakDb: db(peak),
      loudDb: db(loud),
      lengthS: Math.round((last / SR - 0.01) * 1000) / 1000,
      designedS: Math.round(designed * 1000) / 1000,
      above5k: Math.round(high * 10000) / 100,
      centroidHz: Math.round(centroid),
      midPeak: Math.round(midPeakRatio(x) * 10) / 10,
      sweepUp: Math.round(sweepUp * 100) / 100,
    };
  }

  const ev = {
    spawn: (id, tier) => ({ type: 'spawn', tick: 0, id, tier, x: 0, y: 0, cause: 'drop' }),
    land: (id, strength) => ({ type: 'land', tick: 1, id, strength }),
    impact: (id, strength) => ({ type: 'impact', tick: 1, id, otherId: null, strength }),
    merge: (tick, tier) => ({
      type: 'merge',
      tick,
      a: 1000 + tick,
      b: 2000 + tick,
      tier,
      id: 3000 + tick,
      x: 0,
      y: 0,
      chain: 1,
    }),
  };
  const one = (events, pick) =>
    mixer()
      .frame(events, 0, 1)
      .filter((c) => !pick || c.sound === pick);
  const chainStep = (steps, tier) => {
    const m = mixer();
    let out = [];
    for (let i = 0; i <= steps; i++) out = m.frame([ev.merge(i * 10, tier)], i, 0);
    return out.filter((c) => c.sound === 'merge');
  };
  const sized = [];
  for (let tier = 0; tier <= top; tier++)
    sized.push(
      [`impact tier ${tier}`, one([ev.spawn(1, tier), ev.impact(1, 10)], 'impact')],
      [`merge makes tier ${Math.min(top, tier + 1)}`, one([ev.merge(10, tier)], 'merge')],
    );
  const cases = [
    ...sized,
    ['throw slow', [mixer().throw(5, 0)]],
    ['throw fast', [mixer().throw(20, 0)]],
    ['release (plain drop)', [mixer().throw(0, 0)]],
    ['land blueberry soft', one([ev.spawn(1, 0), ev.land(1, 4)])],
    ['land blueberry hard', one([ev.spawn(1, 0), ev.land(1, 14)], 'land')],
    ['land orange hard', one([ev.spawn(1, 5), ev.land(1, 14)], 'land')],
    ['land watermelon hard', one([ev.spawn(1, top), ev.land(1, 14)], 'land')],
    ['impact cherry mid', one([ev.spawn(1, 1), ev.impact(1, 7)])],
    ['impact tiny bump', one([ev.spawn(1, 1), ev.impact(1, 3)])],
    ['squish small', one([ev.spawn(1, 1), ev.land(1, 18)], 'squish')],
    ['squish big', one([ev.spawn(1, 9), ev.land(1, 18)], 'squish')],
    ['merge blueberry, chain 1', one([ev.merge(10, 0)])],
    ['merge peach, chain 1', one([ev.merge(10, 6)])],
    ['merge chain step 9', chainStep(9, 2)],
    ['reward coconut', one([ev.merge(10, top - 3)], 'reward')],
    ['reward pineapple', one([ev.merge(10, top - 2)], 'reward')],
    ['watermelon', one([ev.merge(10, top - 1)], 'watermelon')],
    ['danger pulse (max)', one([{ type: 'danger', tick: 1, on: true }])],
    ['game over', one([{ type: 'gameOver', tick: 1, score: 1 }], 'gameOver')],
    ['ui tap', [mixer().ui(0)]],
    ['fruit pop', [mixer().named('bubble', 1, [], 0)]],
    [
      'six fruit pops',
      mixer().frame(
        [1, 2, 3, 4, 5, 6].map((id) => ({ type: 'remove', tick: 1, id, tier: 0, x: 0, y: 0 })),
        0,
        0,
      ),
    ],
    ['goal step', [mixer().named('reward', 0.45, [12], 0)]],
    ['star during play', [mixer().named('reward', 0.6, [7, 12], 0)]],
    ['new world', [mixer().named('reward', 0.8, [0, 4, 7, 12], 0)]],
    ['lose (no drops or time)', [mixer().named('gameOver', 0.8, [7, 4, 0, -5], 0)]],
    ['score tick', [mixer().tick(0)]],
    ...['radish', 'cabbage', 'pea', 'tomato', 'potato', 'onion'].map((id) => [
      `power-up ${id}`,
      [mixer().named(id, 1, [0, 7, 12], 0)],
    ]),
    ...['crateCrack', 'crateBreak', 'sandCrack', 'sandBreak'].map((id) => [
      `block ${id}`,
      [mixer().named(id, 1, [], 0)],
    ]),
  ];
  // Worst frames: 30 hard impacts, 8 merges and a watermelon at once.
  const storm = [];
  for (let i = 0; i < 30; i++) storm.push(ev.spawn(i, i % 11), ev.impact(i, 14));
  for (let i = 0; i < 7; i++) storm.push(ev.merge(10, i));
  storm.push(ev.merge(10, top - 1));
  const capped = mixer().frame(storm, 0, 1);
  // The same frame with no voice cap: only the bus stands between it and clipping.
  const uncapped = audio
    .createMixer(
      {
        ...steady,
        voices: { ...t.voices, max: 999 },
        sounds: Object.fromEntries(
          Object.entries(t.sounds).map(([k, v]) => [k, { ...v, cap: 99, minGap: 0 }]),
        ),
      },
      fruitChain.length,
      () => 0.5,
    )
    .frame(storm, 0, 1);
  cases.push(['storm, voice cap on', capped], ['storm, no voice cap', uncapped]);

  const rows = [];
  for (const [name, cues] of cases) rows.push(await measure(name, cues.filter(Boolean)));
  return rows;
});

console.table(report);
const problems = [];
const MAX_MID_PEAK = 12;
for (const r of report) {
  if (r.peakDb > -0.5) problems.push(`${r.name}: peak ${r.peakDb} dBFS is at the clipping edge`);
  if (r.above5k > 5) problems.push(`${r.name}: ${r.above5k}% of energy above 5 kHz`);
  if (r.lengthS > r.designedS + 0.05)
    problems.push(`${r.name}: rings ${r.lengthS}s, designed ${r.designedS}s`);
}
for (const r of report) {
  if (r.name.startsWith('impact tier') && r.midPeak > MAX_MID_PEAK)
    problems.push(`${r.name}: mid-range peak ${r.midPeak}x the average, can-like ring`);
  if (r.name.startsWith('merge makes') && r.sweepUp > 0.05)
    problems.push(`${r.name}: pitch rises ${r.sweepUp * 100}% in the first 50 ms, frog-like chirp`);
}
console.log(
  problems.length ? problems.join('\n') : 'no clipping, no harsh highs, lengths as designed',
);
await browser.close();
await server.close();
if (problems.length) process.exitCode = 1;
