import type { FeelTuning, FruitDef, Tuning } from './types';

export function fail(where: string, why: string): never {
  throw new Error(`Bad content in ${where}: ${why}`);
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function num(o: Record<string, unknown>, key: string, where: string): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(where, `${key} must be a number`);
  return v;
}

function str(o: Record<string, unknown>, key: string, where: string): string {
  const v = o[key];
  if (typeof v !== 'string' || v === '') fail(where, `${key} must be a non-empty string`);
  return v;
}

export function rec(
  o: Record<string, unknown>,
  key: string,
  where: string,
): Record<string, unknown> {
  const v = o[key];
  if (!isRecord(v)) fail(where, `${key} must be an object`);
  return v;
}

export function parseChain(raw: unknown): FruitDef[] {
  const where = 'data/fruits/chain.json';
  if (!isRecord(raw) || !Array.isArray(raw.chain)) fail(where, 'expected { chain: [...] }');
  const chain = raw.chain.map((f: unknown, i): FruitDef => {
    if (!isRecord(f)) fail(where, `entry ${String(i)} must be an object`);
    const w = `${where} #${String(i)}`;
    const fruit = {
      id: str(f, 'id', w),
      name: str(f, 'name', w),
      personality: str(f, 'personality', w),
      radius: num(f, 'radius', w),
      color: str(f, 'color', w),
      score: num(f, 'score', w),
      weight: num(f, 'weight', w),
      gravityScale: num(f, 'gravityScale', w),
      airDrag: num(f, 'airDrag', w),
    };
    if (fruit.radius <= 0) fail(w, 'radius must be positive');
    if (fruit.weight < 1) fail(w, 'weight must be at least 1 (the blueberry)');
    if (fruit.gravityScale <= 0) fail(w, 'gravityScale must be positive');
    if (fruit.airDrag < 0) fail(w, 'airDrag must not be negative');
    return fruit;
  });
  if (chain.length < 2) fail(where, 'chain needs at least 2 fruits');
  chain.forEach((f, i) => {
    const prev = chain[i - 1];
    if (prev && f.radius <= prev.radius) fail(where, `${f.id} must be bigger than ${prev.id}`);
  });
  if (new Set(chain.map((f) => f.id)).size !== chain.length) fail(where, 'ids must be unique');
  return chain;
}

export function parseTuning(raw: unknown, where: string): Tuning {
  if (!isRecord(raw)) fail(where, 'expected an object');
  const jar = rec(raw, 'jar', where);
  const merge = rec(raw, 'merge', where);
  const material = rec(raw, 'material', where);
  const impact = rec(raw, 'impact', where);
  const launch = rec(raw, 'launch', where);
  const weight = rec(raw, 'weight', where);
  const go = raw.gameOver;
  let gameOver: Tuning['gameOver'] = null;
  if (go !== null) {
    if (!isRecord(go)) fail(where, 'gameOver must be an object or null');
    gameOver = { lineY: num(go, 'lineY', where), graceTicks: num(go, 'graceTicks', where) };
  }
  return {
    jar: {
      width: num(jar, 'width', where),
      height: num(jar, 'height', where),
      wallThickness: num(jar, 'wallThickness', where),
    },
    gravity: num(raw, 'gravity', where),
    dropY: num(raw, 'dropY', where),
    dropPool: num(raw, 'dropPool', where),
    dropCooldownTicks: num(raw, 'dropCooldownTicks', where),
    gameOver,
    merge: {
      neighbourImpulse: num(merge, 'neighbourImpulse', where),
      neighbourRange: num(merge, 'neighbourRange', where),
      chainWindowTicks: num(merge, 'chainWindowTicks', where),
      comboMax: num(merge, 'comboMax', where),
    },
    material: {
      friction: num(material, 'friction', where),
      restitution: num(material, 'restitution', where),
      density: num(material, 'density', where),
      linearDamping: num(material, 'linearDamping', where),
    },
    impact: { minSpeed: num(impact, 'minSpeed', where) },
    weight: {
      spread: num(weight, 'spread', where),
      float: num(weight, 'float', where),
      reference: num(weight, 'reference', where),
      maxWeight: num(weight, 'maxWeight', where),
      impactExponent: num(weight, 'impactExponent', where),
    },
    launch: {
      maxSpeed: num(launch, 'maxSpeed', where),
      maxUp: num(launch, 'maxUp', where),
      reachUp: num(launch, 'reachUp', where),
      reachDown: num(launch, 'reachDown', where),
    },
  };
}

export function parseFeel(raw: unknown): FeelTuning {
  const where = 'data/feel/feel.json';
  if (!isRecord(raw)) fail(where, 'expected an object');
  const shake = rec(raw, 'shake', where);
  const squish = rec(raw, 'squish', where);
  const merge = rec(raw, 'merge', where);
  const roller = rec(raw, 'roller', where);
  const thr = rec(raw, 'throw', where);
  const trail = rec(raw, 'trail', where);
  const sleep = rec(raw, 'sleep', where);
  const squishKeys = [
    'stiffness',
    'damping',
    'maxSquash',
    'bulge',
    'loadPerNeighbour',
    'maxLoad',
    'loadSmoothing',
    'squishedSeconds',
    'squishedAt',
    'dangerMargin',
    'mergeGap',
    'impactDead',
    'impactHalf',
    'massRef',
    'wobbleMassExp',
    'wobbleMassMin',
    'wobbleGrow',
  ] as const;
  const sq = {} as Record<(typeof squishKeys)[number], number>;
  for (const k of squishKeys) sq[k] = num(squish, k, `${where} squish`);
  return {
    shake: {
      decayPerSecond: num(shake, 'decayPerSecond', where),
      max: num(shake, 'max', where),
      frequency: num(shake, 'frequency', where),
    },
    squish: sq,
    merge: {
      pullSeconds: num(merge, 'pullSeconds', where),
      popFrom: num(merge, 'popFrom', where),
      popStiffness: num(merge, 'popStiffness', where),
      popDamping: num(merge, 'popDamping', where),
    },
    roller: { catchUpSeconds: num(roller, 'catchUpSeconds', where) },
    throw: {
      gain: num(thr, 'gain', where),
      windowMs: num(thr, 'windowMs', where),
      minSpeed: num(thr, 'minSpeed', where),
      followStiffness: num(thr, 'followStiffness', where),
      followDamping: num(thr, 'followDamping', where),
      verticalRatio: num(thr, 'verticalRatio', where),
      nextFruitDelay: num(thr, 'nextFruitDelay', where),
      nextFruitPopSeconds: num(thr, 'nextFruitPopSeconds', where),
    },
    sleep: {
      afterSeconds: num(sleep, 'afterSeconds', where),
      staggerSeconds: num(sleep, 'staggerSeconds', where),
      moveEps: num(sleep, 'moveEps', where),
    },
    trail: {
      minSpeed: num(trail, 'minSpeed', where),
      fullSpeed: num(trail, 'fullSpeed', where),
      life: num(trail, 'life', where),
      sizeOfRadius: num(trail, 'sizeOfRadius', where),
      maxSize: num(trail, 'maxSize', where),
      alpha: num(trail, 'alpha', where),
      evenness: num(trail, 'evenness', where),
      capacity: num(trail, 'capacity', where),
    },
  };
}
