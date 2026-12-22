export interface FruitDef {
  id: string;
  name: string;
  personality: string;
  /** World units. */
  radius: number;
  color: string;
  /** Points for making this fruit by a merge. */
  score: number;
  /** Mass against the blueberry (1). The "Weight difference" setting raises it to a power. */
  weight: number;
  /** Multiplies gravity on this fruit. Below 1 floats, above 1 drops. Eased by the Floatiness setting. */
  gravityScale: number;
  /** Multiplies air drag (the material's linearDamping). Above 1 slows the fruit sooner. Eased by Floatiness. */
  airDrag: number;
}

export interface Tuning {
  jar: { width: number; height: number; wallThickness: number };
  /** World units per second squared, pulling down (negative y). */
  gravity: number;
  /** Height where dropped fruits appear. */
  dropY: number;
  /** Drops pick from the first N fruits of the chain. */
  dropPool: number;
  dropCooldownTicks: number;
  /** Null switches game over off (levels decide their own end). */
  gameOver: { lineY: number; graceTicks: number } | null;
  merge: {
    neighbourImpulse: number;
    neighbourRange: number;
    /** A merge this soon after the last one continues its combo. */
    chainWindowTicks: number;
    /** A combo's nth merge pays n times its points, up to this many. */
    comboMax: number;
  };
  material: { friction: number; restitution: number; density: number; linearDamping: number };
  impact: { minSpeed: number };
  /**
   * How weight acts. spread: fruit weight is chain weight to this power (0 = all equal). float: how much
   * of the per-fruit gravity and drag difference is used (0 = none). reference: a fruit of this weight
   * gets the plain merge push and impact strength. maxWeight caps a fruit's weight for a stable solver.
   * impactExponent: impact strength scales with (mass / reference) to this power.
   */
  weight: {
    spread: number;
    float: number;
    reference: number;
    maxWeight: number;
    impactExponent: number;
  };
  /**
   * Limits for a thrown fruit, world units per second. maxSpeed keeps it from crossing a wall in one
   * tick; maxUp is lower because up is the short way to nowhere.
   * reachUp and reachDown: how far above and below the drop height a fruit may be released.
   */
  launch: { maxSpeed: number; maxUp: number; reachUp: number; reachDown: number };
}

export interface FeelTuning {
  /** Shake size is in world units. */
  shake: { decayPerSecond: number; max: number; frequency: number };
  /** Squash and stretch, spring, load and face rules. */
  squish: {
    stiffness: number;
    damping: number;
    /** Squash cap; the Squish amount slider scales it. */
    maxSquash: number;
    /** How much the sides bulge when the fruit is squashed (1 = keeps its area). */
    bulge: number;
    loadPerNeighbour: number;
    maxLoad: number;
    loadSmoothing: number;
    squishedSeconds: number;
    /** A hit that squashes at least this much also shows the squished face. */
    squishedAt: number;
    /** A fruit whose top is this close to the line shows its danger face. */
    dangerMargin: number;
    /** Same-tier fruits closer than this gap show their about-to-merge face. */
    mergeGap: number;
    /** A hit is impulse / the fruit's own mass (a speed). Below `impactDead` nothing shows. */
    impactDead: number;
    /** Above the dead zone, the hit that gives half of maxSquash. Higher = softer rise. */
    impactHalf: number;
    /** Mass of the lightest fruit; heavier ones wobble slower. */
    massRef: number;
    /** How strongly mass slows the wobble (0 = not at all). */
    wobbleMassExp: number;
    /** Slowest wobble as a share of the base stiffness. */
    wobbleMassMin: number;
    /** Extra wobble time for a full-size squash (0 = none). */
    wobbleGrow: number;
  };
  merge: { pullSeconds: number; popFrom: number; popStiffness: number; popDamping: number };
  roller: { catchUpSeconds: number };
  /** Reading a flick from the finger, and how the held fruit follows it. */
  throw: {
    /** Launch speed per unit of finger speed. */
    gain: number;
    /** Only finger movement this recent counts, in milliseconds. */
    windowMs: number;
    /** A release slower than this (world units per second, after gain) is a plain drop. */
    minSpeed: number;
    /** Spring that makes the held fruit trail behind the finger. */
    followStiffness: number;
    followDamping: number;
    /** Held fruit height change per unit of finger height change (J-FRUITS uses 0.5). */
    verticalRatio: number;
    /** After a throw the next held fruit waits this long (seconds) so it never overlaps the thrown one. */
    nextFruitDelay: number;
    /** Seconds the next held fruit takes to pop in. */
    nextFruitPopSeconds: number;
  };
  /** When a resting fruit falls asleep: it must stay put for afterSeconds plus a per-fruit share of staggerSeconds. */
  sleep: { afterSeconds: number; staggerSeconds: number; moveEps: number };
  /** The faint tail behind fast fruits. World units and seconds. */
  trail: {
    /** Slower than this leaves no trail. */
    minSpeed: number;
    /** Speed above minSpeed where the trail reaches full strength. */
    fullSpeed: number;
    life: number;
    /** Point radius against the fruit's radius, before the cap. */
    sizeOfRadius: number;
    /** Largest point radius, so big fruits do not paint a wide band. */
    maxSize: number;
    /** Opacity of one point at full strength, for a fruit as bright as the reference. */
    alpha: number;
    /** 0 = every fruit uses the same opacity, 1 = opacity fully corrected for how bright the colour is. */
    evenness: number;
    capacity: number;
  };
}
