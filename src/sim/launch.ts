import type { Tuning } from '../content';

/**
 * Limit a flick before it reaches physics: broken numbers count as zero, up is capped harder than
 * down, and the total speed is capped so a fruit cannot cross a wall in one tick. The app uses the
 * same function to draw the aim arc, so what is shown is what is thrown.
 */
export function limitLaunch(
  limits: Tuning['launch'],
  vx: number,
  vy: number,
): { x: number; y: number } {
  let x = Number.isFinite(vx) ? vx : 0;
  let y = Number.isFinite(vy) ? Math.min(vy, limits.maxUp) : 0;
  const speed = Math.hypot(x, y);
  if (speed > limits.maxSpeed) {
    x = (x / speed) * limits.maxSpeed;
    y = (y / speed) * limits.maxSpeed;
  }
  return { x, y };
}

/** Share of one tick's gravity a new body gets in its first step. Pinned by the path test in launch.test.ts. */
const FIRST_TICK_GRAVITY = 0.625;

/** Anything that takes room in the jar, for the launch spot and the flight path. */
export interface Solid {
  x: number;
  y: number;
  radius: number;
}

/**
 * Where a fruit of `radius` may be released, given where the player wants it: inside the jar, within
 * tuning.launch.reachUp/reachDown of the drop height, and never inside another fruit (it is lifted
 * above the pile). The sim applies this to every launch and the app applies it to the held fruit, so
 * what is drawn is where the fruit starts.
 */
export function launchSpot(
  t: Tuning,
  fruits: Iterable<Solid>,
  radius: number,
  x: number,
  y: number,
): { x: number; y: number } {
  const half = t.jar.width / 2 - radius;
  const top = t.dropY + t.launch.reachUp;
  const px = Number.isFinite(x) ? Math.min(half, Math.max(-half, x)) : 0;
  let py = Number.isFinite(y) ? Math.min(top, Math.max(t.dropY - t.launch.reachDown, y)) : t.dropY;
  const list = [...fruits];
  for (let pass = 0; pass < 3; pass++) {
    for (const f of list) {
      const reach = radius + f.radius;
      const dx = px - f.x;
      if (Math.abs(dx) >= reach) continue;
      const clear = f.y + Math.sqrt(reach * reach - dx * dx);
      if (py < clear && py > f.y - reach) py = Math.min(top, clear);
    }
  }
  return { x: px, y: py };
}

/**
 * The path a launched fruit takes, one point per tick starting with the first tick after launch,
 * using the sim's own gravity and damping. Pass the fruit's `bodyFor` result as `body` so its own gravity
 * and drag are used. It stops at the last point before the fruit would touch a
 * wall, the floor or another fruit, so it is exact only for free flight. `v` must already be limited.
 */
export function predictPath(
  t: Tuning,
  from: { x: number; y: number },
  radius: number,
  v: { x: number; y: number },
  fruits: readonly Solid[],
  maxTicks: number,
  body?: { gravityScale: number; damping: number },
): { x: number; y: number }[] {
  const dt = 1 / 60;
  const gravity = t.gravity * (body?.gravityScale ?? 1);
  const damp = 1 / (1 + dt * (body?.damping ?? t.material.linearDamping));
  const half = t.jar.width / 2;
  const out: { x: number; y: number }[] = [];
  let { x, y } = from;
  let vx = v.x;
  let vy = v.y;
  for (let i = 0; i < maxTicks; i++) {
    if (i === 0) {
      // Measured against Rapier: a body's first step takes 5/8 of a tick of gravity and no damping.
      vy -= gravity * dt * FIRST_TICK_GRAVITY;
    } else {
      vy -= gravity * dt;
      vx *= damp;
      vy *= damp;
    }
    x += vx * dt;
    y += vy * dt;
    if (y - radius <= 0 || Math.abs(x) + radius >= half) break;
    if (fruits.some((f) => Math.hypot(f.x - x, f.y - y) <= f.radius + radius)) break;
    out.push({ x, y });
  }
  return out;
}
