import type { AudioTuning } from '../content';

export interface Bus {
  /** Where sound effects go. */
  sfx: GainNode;
  /** Where background music will go: same roll-off and limiter, its own level. */
  music: GainNode;
  /** Final level, used for mute. */
  master: GainNode;
}

/**
 * sfx + music -> roll-off -> gentle compressor -> limiter -> master -> speakers. The roll-off keeps
 * highs soft, the compressor glues stacked sounds and the limiter stops clipping.
 */
export function buildBus(ctx: BaseAudioContext, m: AudioTuning['master']): Bus {
  const sfx = ctx.createGain();
  const music = ctx.createGain();
  const rolloff = ctx.createBiquadFilter();
  rolloff.type = 'lowpass';
  rolloff.frequency.value = m.lowpassHz;
  rolloff.Q.value = 0.5;
  const dynamics = (d: AudioTuning['master']['compressor']) => {
    const c = ctx.createDynamicsCompressor();
    c.threshold.value = d.threshold;
    c.knee.value = d.knee;
    c.ratio.value = d.ratio;
    c.attack.value = d.attack;
    c.release.value = d.release;
    return c;
  };
  const master = ctx.createGain();
  master.gain.value = m.volume;
  sfx.connect(rolloff);
  music.connect(rolloff);
  rolloff.connect(dynamics(m.compressor)).connect(dynamics(m.limiter)).connect(master);
  master.connect(ctx.destination);
  return { sfx, music, master };
}
