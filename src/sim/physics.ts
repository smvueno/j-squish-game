import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Tuning } from '../content';
import type { BodySpec } from './body';

/** Fixed sim rate. Render interpolates between ticks; nothing else changes this. */
export const TICK_SECONDS = 1 / 60;

let ready = false;

/** Load the physics engine (WebAssembly). Call once before createSim. */
export async function initPhysics(): Promise<void> {
  if (ready) return;
  await RAPIER.init();
  ready = true;
}

export interface Vec {
  x: number;
  y: number;
}

/** Thin wrapper so the rest of the sim never touches Rapier types. */
export interface Physics {
  addBall(
    x: number,
    y: number,
    radius: number,
    vel: Vec,
    body: BodySpec,
  ): { body: number; collider: number };
  remove(body: number): void;
  position(body: number): Vec;
  angle(body: number): number;
  velocity(body: number): Vec;
  angularVelocity(body: number): number;
  setVelocity(body: number, v: Vec): void;
  /** A ghost fruit meets only the walls and floor, no other fruit. */
  setGhost(collider: number, ghost: boolean): void;
  sleeping(body: number): boolean;
  /** Step once; report contact start/stop between colliders. */
  step(onContact: (c1: number, c2: number, started: boolean) => void): void;
  free(): void;
}

/**
 * Collision groups (memberships << 16 | filter): walls have the defaults (everything), fruits are
 * group 4 and meet everything; a ghost is group 2 and meets only group 1 and the walls' default.
 * A pair collides only when each one's membership is in the other's filter.
 */
const FRUIT_GROUPS = (0x0004 << 16) | 0xfffd;
const GHOST_GROUPS = (0x0002 << 16) | 0x0001;

export function createPhysics(t: Tuning): Physics {
  if (!ready) throw new Error('Call initPhysics() before createSim().');
  const world = new RAPIER.World({ x: 0, y: -t.gravity });
  world.timestep = TICK_SECONDS;
  const queue = new RAPIER.EventQueue(true);
  const bodies = new Map<number, RAPIER.RigidBody>();
  const colliders = new Map<number, RAPIER.Collider>();

  const { width, height, wallThickness: wt } = t.jar;
  const half = wt / 2;
  // Side walls reach well above the jar so a bounce can never leave it, and a blast (see the sim's
  // ceiling for fields) stays far under their top.
  const wallHalfH = height;
  const wall = (hx: number, hy: number, x: number, y: number) =>
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(x, y).setFriction(t.material.friction),
    );
  wall(width / 2 + wt, half, 0, -half);
  wall(half, wallHalfH, -width / 2 - half, wallHalfH);
  wall(half, wallHalfH, width / 2 + half, wallHalfH);
  // Above those, two more stretches so a fruit blasted upward cannot slip out over the top.
  const tall = wallHalfH * 2;
  wall(half, tall, -width / 2 - half, wallHalfH * 2 + tall);
  wall(half, tall, width / 2 + half, wallHalfH * 2 + tall);

  const get = (handle: number): RAPIER.RigidBody => {
    const b = bodies.get(handle);
    if (!b) throw new Error(`No physics body ${String(handle)}`);
    return b;
  };

  return {
    addBall(x, y, radius, vel, spec) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(x, y)
          .setLinvel(vel.x, vel.y)
          .setLinearDamping(spec.damping)
          .setGravityScale(spec.gravityScale),
      );
      const collider = world.createCollider(
        RAPIER.ColliderDesc.ball(radius)
          .setCollisionGroups(FRUIT_GROUPS)
          .setFriction(t.material.friction)
          .setRestitution(t.material.restitution)
          .setMass(spec.mass)
          .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
        body,
      );
      bodies.set(body.handle, body);
      colliders.set(collider.handle, collider);
      return { body: body.handle, collider: collider.handle };
    },
    remove(handle) {
      world.removeRigidBody(get(handle));
      bodies.delete(handle);
    },
    setGhost(handle, ghost) {
      colliders.get(handle)?.setCollisionGroups(ghost ? GHOST_GROUPS : FRUIT_GROUPS);
    },
    position: (h) => get(h).translation(),
    angle: (h) => get(h).rotation(),
    velocity: (h) => get(h).linvel(),
    angularVelocity: (h) => get(h).angvel(),
    setVelocity: (h, v) => {
      get(h).setLinvel(v, true);
    },
    sleeping: (h) => get(h).isSleeping(),
    step(onContact) {
      world.step(queue);
      queue.drainCollisionEvents(onContact);
    },
    free() {
      queue.free();
      world.free();
    },
  };
}
