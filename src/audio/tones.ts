/** Building blocks for the synth: one oscillator or noise burst with a soft envelope. */

/** Shortest attack: anything faster clicks. */
const MIN_ATTACK = 0.002;
/** Envelopes fall to this before the node stops (-80 dB). */
const FLOOR = 0.0001;

export interface Shape {
  at: number;
  peak: number;
  attack: number;
  /** Seconds from the peak down to silence. */
  decay: number;
}

/** A gain that rises linearly to peak and falls exponentially to silence. Returns it and its end. */
export function envelope(ctx: BaseAudioContext, s: Shape): { gain: GainNode; end: number } {
  const gain = ctx.createGain();
  const attack = Math.max(MIN_ATTACK, s.attack);
  const end = s.at + attack + s.decay;
  gain.gain.setValueAtTime(0, s.at);
  gain.gain.linearRampToValueAtTime(Math.max(FLOOR, s.peak), s.at + attack);
  gain.gain.exponentialRampToValueAtTime(FLOOR, end);
  gain.gain.setValueAtTime(0, end);
  return { gain, end };
}

/** Sine tone at hz; with `from`, it glides from that pitch to hz over `glide` seconds. */
export function tone(
  ctx: BaseAudioContext,
  out: AudioNode,
  hz: number,
  s: Shape,
  glide?: { from: number; time: number },
) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  if (glide) {
    osc.frequency.setValueAtTime(glide.from, s.at);
    osc.frequency.exponentialRampToValueAtTime(hz, s.at + Math.max(MIN_ATTACK, glide.time));
  } else {
    osc.frequency.setValueAtTime(hz, s.at);
  }
  const { gain, end } = envelope(ctx, s);
  osc.connect(gain).connect(out);
  osc.start(s.at);
  osc.stop(end + 0.01);
}

/** Filtered noise whose filter glides from one frequency to another over the sound. */
export function noise(
  ctx: BaseAudioContext,
  out: AudioNode,
  buffer: AudioBuffer,
  filter: { type: BiquadFilterType; from: number; to: number; q: number },
  s: Shape,
) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  // A random start inside the buffer, so two bursts never share the same grain.
  const offset = Math.random() * Math.max(0, buffer.duration - 1);
  const f = ctx.createBiquadFilter();
  f.type = filter.type;
  f.Q.value = filter.q;
  const { gain, end } = envelope(ctx, s);
  f.frequency.setValueAtTime(filter.from, s.at);
  f.frequency.exponentialRampToValueAtTime(filter.to, end);
  src.connect(f).connect(gain).connect(out);
  src.start(s.at, offset);
  src.stop(end + 0.01);
}

/** Two seconds of white noise, made once per audio context. */
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
