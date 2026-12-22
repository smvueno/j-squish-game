import { blockArt, blockIconUrl, cast, fruitIconUrl } from '../art';
import { createAudio } from '../audio';
import {
  audioTuning,
  baseTuning,
  effectsTuning,
  canonicalTuning,
  feelTuning,
  fruitChain,
  launch,
  type BlockSkin,
} from '../content';
import { createFaceDriver } from '../face';
import type { LevelRun } from '../level';
import { createRenderer } from '../render';
import { initPhysics, limitLaunch, type SimEvent, type Snapshot } from '../sim';
import { t } from '../text';
import { themeFor } from '../trail';
import {
  createHints,
  createInstallUi,
  createPrivacy,
  createUpdateBar,
  createUpdatedNotice,
  createSettings as createSettingsSheet,
} from '../screens';
import { browserInstallHost, createInstaller, createWebHaptics } from '../platform';
import { createStats, createStatsQueue, fetchTransport, screenClass } from '../stats';
import { createStorage } from '../storage';
import { createSettings, panelSchema } from '../settings';
import { createHud, type TunePanel } from '../ui';
import { createAim } from './aim';
import { MAX_FRAME_SECONDS, createClock } from './clock';
import { createAppear } from './appear';
import { createHand } from './hand';
import { feelMaker, randomSeed } from './effects';
import { DEBUG, installDebugHook } from './debug';
import { routeEvents } from './events';
import { createFollower } from './follow';
import { attachInput } from './input';
import { createLevels, type Stage } from './levels';
import { attachJarTaps } from './jar-taps';
import type { JarTaps } from './power-flow';
import { createEndlessEnd } from './endless-end';
import { endlessPlay, levelPlay, type Play } from './play';
import { createProgressStore } from './progress-store';
import { wireSound } from './sound';
import { createPerfReadout } from './perf-readout';
import { wireFeedback } from './feedback-wire';
import { createTeach } from './teach';
import { createTuner } from './tune';
import { devPanel } from './dev-panel';
import { createTapCounter } from './dev-mode';
import { browserShareEnv, shareGame } from './share';
import {
  createOfflineStatus,
  createSmoothProgress,
  createUpdater,
  registerWorker,
  shouldShowUpdated,
  markUpdated,
  takeResume,
  type Resume,
  updatedSeenId,
} from './update';

function localBackend(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function sessionBackend(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
/** The normal build has a service worker; the single-file test build and the dev server do not. */
const HAS_WORKER = import.meta.env.PROD && import.meta.env.VITE_SINGLE !== '1';
const DAY_MS = 86_400_000;
/** Seconds the held fruit takes to shrink away when the level is decided. */
const PUT_AWAY_SECONDS = 0.18;

/** Wires the modules together: the jar, endless mode and the level screens. The only place that knows all of them. */
export async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  const host = document.querySelector<HTMLElement>('#stage');
  if (!canvas || !host) throw new Error('index.html is missing #game or #stage');

  const root: HTMLElement = host;
  // The power-up tray is made with the level screens, after the renderer.
  let trayHeight = () => 0;
  const hud = createHud();
  const storage = createStorage();
  const statsQueue = createStatsQueue({
    store: localBackend(),
    online: () => navigator.onLine,
    transport: fetchTransport(),
  });
  // Results that could not be sent (no internet) go out at launch and when the connection is back.
  void statsQueue.flush();
  window.addEventListener('online', () => void statsQueue.flush());
  const installer = createInstaller(browserInstallHost());
  const offline = createOfflineStatus(HAS_WORKER ? 'preparing' : 'none');
  const device = storage.visit(Math.floor(Date.now() / DAY_MS));
  const screen = screenClass(window.innerWidth);
  const lang = (navigator.language || 'en').slice(0, 2).toLowerCase();
  const stats = createStats({
    config: launch.stats,
    version: VERSION,
    device,
    player: {
      read: () => storage.player(),
      write: (log) => {
        storage.savePlayer(log);
      },
      stars: () => storage.totalStars(),
    },
    date: () => new Date(),
    screen,
    lang,
    now: () => performance.now(),
    send: statsQueue.send,
  });
  root.dataset.dev = storage.devMode() ? '1' : '0';
  const settings = createSettings(panelSchema, {
    load: () => storage.settings(),
    save: (text) => {
      storage.saveSettings(text);
    },
  });
  // The feel numbers every module reads. The panel changes them in place.
  const liveFeel = structuredClone(feelTuning);
  let tuning = canonicalTuning;
  const lineY = tuning.gameOver?.lineY ?? null;
  const [renderer] = await Promise.all([
    createRenderer(canvas, {
      host,
      chain: fruitChain,
      cast,
      blocks: blockArt,
      jar: { ...tuning.jar, dropY: tuning.dropY },
      trail: liveFeel.trail,
      lineY,
      hudHeight: () => hud.height(),
      footHeight: () => trayHeight(),
    }),
    initPhysics(),
  ]);

  // The sim needs the physics engine, which the line above loaded.
  let play: Play = endlessPlay(canonicalTuning, randomSeed());
  const audio = createAudio(audioTuning, fruitChain.length, storage.muted());
  let shownScore = 0;

  const clock = createClock();
  const faceFor = () =>
    createFaceDriver({ chain: fruitChain, jar: tuning.jar, lineY, feel: liveFeel });
  let faces = faceFor();
  const phoneCalm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isCalm = () => phoneCalm.matches || storage.calm();
  const makeFeel = feelMaker(liveFeel, audio, isCalm, () => storage.vibration());
  let feel = makeFeel();
  let latest: Snapshot = play.snapshot();
  const hints = createHints(host);
  const teach = createTeach({
    hints,
    storage,
    lineTop: () =>
      lineY === null
        ? null
        : { y: renderer.screenY(lineY), right: renderer.screenX(tuning.jar.width / 2) },
  });
  const held = createFollower(liveFeel.throw.followStiffness, liveFeel.throw.followDamping);
  const appear = createAppear(liveFeel.throw.nextFruitDelay, liveFeel.throw.nextFruitPopSeconds);
  let thrownId: number | null = null;
  /** Fruits popped by the finish show: drawn no more, still in the sim. */
  const popped = new Set<number>();
  /** The look of the blocks in the run on screen: its world's, null in endless mode. */
  let blockSkin: BlockSkin | null = null;
  /** End-of-level bonus points that have reached the score: the counter shows them on top. */
  let paid = 0;
  /** Closes for good the moment a throw can no longer be taken: the held fruit goes, the aim with it. */
  const hand = createHand(PUT_AWAY_SECONDS);
  let showAimLine = true;
  let unlockAll = false;
  /** The panel's radish shake strength (1 = the recipe's own). */
  let radishShake = 1;
  let transitionSpeed = 1;
  let showPerf = true;
  let onUnlockChange: () => void = () => undefined;
  /** The finish show's timing with the panel's sliders in it. */
  const liveFinish = structuredClone(effectsTuning.finish);
  const tuner = createTuner(settings, feelTuning, baseTuning, {
    liveFeel,
    liveFinish,
    feel: () => feel,
    follower: held,
    audio,
    setView: (target, value) => {
      if (target === 'aimLine') showAimLine = value >= 0.5;
      if (target === 'radishShake') radishShake = value;
      if (target === 'transitionSpeed') transitionSpeed = value;
      if (target === 'perfReadout') showPerf = value >= 0.5;
      if (target === 'unlockAll') {
        unlockAll = value >= 0.5;
        onUnlockChange();
      }
    },
  });
  tuner.applyAll();
  held.snap(0, tuning.dropY);
  let paused = true;
  let tapHandler: JarTaps | null = null;
  const aim = createAim({
    tuning: () => tuning,
    snapshot: () => latest,
    held,
    flick: () => input.flick(),
    showLine: () => showAimLine,
  });

  /** Starts a fresh run of whatever is next: the view, effects, sound and score begin again. */
  function begin(next: Play, mode: 'endless' | 'level') {
    play.dispose();
    play = next;
    blockSkin = play.run ? themeFor(play.run.def.world).block : null;
    renderer.setBlocks(blockSkin);
    tuning = play.tuning;
    root.dataset.mode = mode;
    renderer.setJar({ ...tuning.jar, dropY: tuning.dropY });
    faces = faceFor();
    feel = makeFeel();
    tuner.applyAll();
    appear.reset();
    hand.reset();
    popped.clear();
    paid = 0;
    heldScale = 1;
    thrownId = null;
    feel.score.reset(0);
    audio.reset();
    shownScore = 0;
    latest = play.snapshot();
    aim.reset();
    held.snap(0, tuning.dropY);
    end.reset();
    renderer.reset();
    renderer.push(latest);
    clock.reset();
    hud.hideGameOver();
    hud.setScore(0);
    levels.newRun();
    renderer.refit();
    // The daily may be a new player's first game: it teaches the throw like level 1 does.
    const first = levels.isDaily() || play.run?.def.number === 1;
    teach.start(mode === 'endless' ? 'endless' : first ? 'level1' : 'other');
  }

  /** The Next capsule in the top bar shows the coming fruit's picture. */
  function showNext(tier: number, trapped: number) {
    const id = fruitChain[tier]?.id ?? 'blueberry';
    const url =
      trapped > 0 && blockSkin
        ? blockIconUrl(cast, blockArt, id, blockSkin, trapped)
        : fruitIconUrl(cast, id);
    hud.setNext(url, t(`fruitSingular.${id}`));
  }

  let panel: TunePanel | null = null;
  /** Levels fix the physics to the canonical values; endless uses the panel's. */
  const lockPhysics = (on: boolean) => {
    tuner.setLocked(on);
    panel?.setLocked(on);
  };

  const newEndless = () => {
    stats.endlessStarted();
    lockPhysics(false);
    begin(
      endlessPlay(tuner.simTuning(), randomSeed(), () => tuner.powerSettings()),
      'endless',
    );
    paused = false;
  };

  const stage: Stage = {
    startEndless: newEndless,
    startLevel(run: LevelRun) {
      lockPhysics(true);
      begin(levelPlay(run), 'level');
    },
    setScreen(screen) {
      root.dataset.screen = screen;
      if (screen !== 'play') {
        end.reset();
        panel?.closeDrawer();
        paused = true;
        teach.leave();
      }
    },
    setPaused(on) {
      paused = on;
    },
    setBackdrop(hex, jarHex) {
      root.style.setProperty('--world-bg', hex);
      // Every menu surface takes the world's dark tint instead of the fixed purple.
      root.style.setProperty('--plum', hex);
      root.style.setProperty('--plum-light', jarHex);
      renderer.setBackground(hex, jarHex);
    },
    latest: () => latest,
    celebrate: () => {
      feel.trigger('newBest', { x: 0, y: tuning.jar.height / 2 });
    },
    leftovers: () => latest.fruits.map((f) => ({ id: f.id, tier: f.tier, x: f.x, y: f.y })),
    setPaid(points) {
      paid = points;
    },
    scoreSpot() {
      const r = document.getElementById('score')?.getBoundingClientRect();
      return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    },
    finishFx(event, k, colors) {
      if (event === 'confetti') {
        // Along the top edge of the whole screen, not just the jar.
        const r = canvas.getBoundingClientRect();
        const x0 = renderer.worldX(r.left);
        const x1 = renderer.worldX(r.right);
        feel.trigger('confetti', {
          x: (x0 + x1) / 2,
          y: renderer.worldY(r.top),
          radius: (x1 - x0) / 2,
          colors,
        });
      } else feel.trigger(event, { x: 0, y: tuning.jar.height / 2, chain: k });
    },
    payFx(at, pitch) {
      feel.trigger('dropPay', { ...at, chain: pitch, color: 0xffd23f, radius: 0.4 });
    },
    popFruits(ids, pitch, fast) {
      for (const id of ids) {
        popped.add(id);
        if (fast) continue;
        const f = latest.fruits.find((g) => g.id === id);
        const def = f && fruitChain[f.tier];
        if (!f || !def) continue;
        feel.trigger('winPop', {
          x: f.x,
          y: f.y,
          tier: f.tier,
          chain: pitch,
          color: Number.parseInt(def.color.slice(1), 16),
          radius: def.radius,
        });
      }
    },
    calm: isCalm,
    transitionSpeed: () => transitionSpeed,
    finishTiming: liveFinish,
    announce(text) {
      feel.trigger('levelStart', { x: 0, y: tuning.jar.height * 0.62, name: text });
    },
    tapMode(taps) {
      tapHandler = taps;
    },
    tuning: () => tuning,
    powers: () => (latest.over ? null : play.powers),
    toPage: (x, y) => ({ x: renderer.screenX(x), y: renderer.screenY(y) }),
    ppu: () => renderer.pixelsPerUnit(),
    powerSettings: () => tuner.powerSettings(),
    cue(event) {
      feel.trigger(event, { x: 0, y: 0 });
      if (event === 'powerArrive') stats.power('got');
      if (event === 'powerBonk') stats.power('lost');
    },
    fired(id, area) {
      stats.power('used');
      feel.trigger(id, id === 'radish' ? { ...area, shakeScale: radishShake } : area);
    },
  };
  const end = createEndlessEnd({
    host,
    stage,
    hud,
    storage,
    playAgain: () => {
      updater.leave({ to: 'endless' }, newEndless);
    },
    ended: (score, mult, melons) => {
      stats.endlessEnded({
        score,
        mult,
        melons,
        biggest: latest.fruits.reduce((m, f) => Math.max(m, f.tier), 0),
      });
    },
  });
  const dashTaps = createTapCounter({ needed: 10, gapMs: 1500, now: () => performance.now() });
  let setSound: (on: boolean) => void = () => undefined;
  const privacy = createPrivacy(host);
  const installUi = createInstallUi({
    host,
    installer,
    onTap: () => {
      stats.tap('install');
    },
  });
  const openFeedback = wireFeedback({
    host,
    config: launch.stats,
    version: VERSION,
    device,
    stats,
    screen,
    lang,
    place: () => levels.place(),
    store: localBackend(),
  });
  const settingsSheet = createSettingsSheet({
    host,
    sound: {
      get: () => !audio.muted(),
      set: (on) => {
        setSound(on);
      },
    },
    vibration: {
      get: () => storage.vibration(),
      set: (on) => {
        storage.saveVibration(on);
      },
    },
    calm: {
      get: () => storage.calm(),
      set: (on) => {
        storage.saveCalm(on);
        feel.reducedMotion = isCalm();
      },
    },
    version: VERSION,
    offline,
    installButton: installUi.make,
    onFeedback: openFeedback,
    onResetProgress: () => {
      levels.resetProgress();
    },
    onPrivacy: privacy.show,
  });
  // A new version downloads in the background; `updater` says when the page may switch to it.
  let applyUpdate: () => void = () => undefined;
  let goingTo: Resume = { to: 'home' };
  const updater = createUpdater({
    busy: () => levels.busy(),
    here: () => levels.here(),
    apply: (to) => {
      goingTo = to;
      applyUpdate();
    },
  });
  const levels = createLevels({
    leave: updater.leave,
    host,
    hud: document.getElementById('hud') ?? host,
    stage,
    storage,
    hints,
    store: createProgressStore(storage),
    unlockAll: () => unlockAll,
    fruitIcon: (tier) => fruitIconUrl(cast, fruitChain[tier]?.id ?? 'blueberry'),
    blockIcon: (tier, skin, left) =>
      blockIconUrl(cast, blockArt, fruitChain[tier]?.id ?? 'blueberry', skin, left),
    chain: fruitChain,
    openTuning: () => {
      panel?.open();
    },
    toggleTuningDrawer: () => {
      panel?.toggleDrawer();
    },
    openSettings: () => {
      settingsSheet.show();
    },
    openFeedback,
    share: () => {
      stats.tap('share');
      void shareGame(browserShareEnv()).then((note) => {
        if (note) hints.flash(note);
      });
    },
    supportUrl: launch.supportUrl,
    version: VERSION,
    installButton: installUi.make,
    onDash: () => {
      if (!dashTaps.tap()) return;
      const on = !storage.devMode();
      storage.saveDevMode(on);
      root.dataset.dev = on ? '1' : '0';
      // The home screen shows its own "Developer mode on" note; switching off says so once.
      if (!on) hints.flash(t('dev.off'));
    },
    stats,
  });
  onUnlockChange = levels.refresh;
  trayHeight = levels.trayHeight;
  hud.onHome(() => {
    updater.leave({ to: 'home' }, () => {
      hud.hideGameOver();
      levels.showHome();
    });
  });

  const lifetime = new AbortController();
  // The jar is fitted to the room left between the top bar and the tray: refit when either changes.
  const fit = new ResizeObserver(() => {
    root.style.setProperty('--hud-h', `${String(hud.height())}px`);
    renderer.refit();
  });
  for (const node of [document.getElementById('hud'), host.querySelector('.tray')])
    if (node) fit.observe(node);
  phoneCalm.addEventListener(
    'change',
    () => {
      feel.reducedMotion = isCalm();
    },
    { signal: lifetime.signal },
  );
  const timeFeel = DEBUG
    ? installDebugHook(
        () => play,
        () => feel,
        levels.debug,
        (x, y, r) => ({
          x: renderer.screenX(x),
          y: renderer.screenY(y),
          r: r * renderer.pixelsPerUnit(),
        }),
        () => ({
          left: renderer.screenX(-tuning.jar.width / 2),
          right: renderer.screenX(tuning.jar.width / 2),
          top: renderer.screenY(tuning.dropY),
          bottom: renderer.screenY(0),
        }),
        (id) => {
          levels.give(id);
        },
      )
    : null;
  const locate = (id: number) => latest.fruits.find((f) => f.id === id) ?? null;
  const haptics = createWebHaptics(navigator);
  setSound = wireSound(audio, hud, storage, lifetime.signal, () => {
    if (storage.vibration()) haptics.pulse(effectsTuning.haptics.tap ?? []);
  });
  const input = attachInput(
    canvas,
    {
      worldX: (x) => renderer.worldX(x),
      worldY: (y) => renderer.worldY(y),
      aim: (x, dy, snap) => {
        const at = aim.areaSpot(x, tuning.dropY + dy);
        if (snap) held.snap(at.x, at.y);
        else held.target(at.x, at.y);
      },
      drop: (vx, vy) => {
        if (paused || tapHandler || latest.over || hand.closed()) return;
        const at = aim.heldSpot();
        const id = play.launch(at.x, at.y, vx, vy);
        if (id === null) return;
        thrownId = id;
        teach.threw();
        appear.thrown();
        const v = limitLaunch(tuning.launch, vx, vy);
        audio.thrown(Math.hypot(v.x, v.y));
      },
    },
    () => held.x,
    liveFeel.throw,
    lifetime.signal,
  );
  attachJarTaps(
    canvas,
    () => tapHandler,
    (cx, cy) => ({ x: renderer.worldX(cx), y: renderer.worldY(cy) }),
    lifetime.signal,
  );

  let heldScale = 1;

  /** Developer menu: delete every saved thing (developer mode stays on) and start from the home screen. */
  function resetEverything() {
    storage.resetAll();
    settings.resetAll();
    levels.resetProgress();
    setSound(true);
    feel.reducedMotion = isCalm();
    hud.setBest(0);
    panel?.close();
    levels.showHome();
  }

  // The slim bar at the top: slow and eased, never ahead of the real download. The switch to the new
  // version waits until the bar is full, and then for `updater`.
  const updateBar = createUpdateBar(host);
  let smooth = createSmoothProgress();
  let barOn = false;
  const startBar = () => {
    if (barOn) return;
    barOn = true;
    smooth = createSmoothProgress();
    updateBar.run(
      (ms) => smooth.at(ms),
      () => {
        barOn = false;
        updater.setReady();
      },
    );
  };
  if (HAS_WORKER) {
    applyUpdate = registerWorker({
      onDownloading: startBar,
      onProgress: (f) => {
        smooth.setReal(f);
      },
      onReady: () => {
        startBar();
        smooth.setFinished();
      },
      onApplied: () => {
        markUpdated(sessionBackend(), goingTo);
        window.location.reload();
      },
      onOffline: () => {
        offline.setReady();
      },
    });
  }
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) stats.sessionEnd();
    },
    { signal: lifetime.signal },
  );
  window.addEventListener(
    'pagehide',
    () => {
      stats.sessionEnd();
    },
    { signal: lifetime.signal },
  );

  panel = devPanel(host, settings, newEndless, levels, resetEverything);
  renderer.push(latest);
  hud.setBest(storage.best());
  hud.ready();
  levels.showHome();
  // After an update: on to where the player was going, once the note about it is closed.
  const to = takeResume(sessionBackend());
  const goOn = () => {
    if (to) levels.resume(to);
  };
  if (shouldShowUpdated({ fromUpdate: to !== null, version: VERSION }, (id) => storage.seen(id))) {
    storage.markSeen(updatedSeenId(VERSION));
    createUpdatedNotice(host).show(VERSION, goOn);
  } else goOn();

  const perf = createPerfReadout(root, canvas, () => showPerf && root.dataset.dev === '1');
  let last: number | null = null;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = last === null ? 0 : (now - last) / 1000;
    last = now;
    updater.poll();
    const playing = root.dataset.screen === 'play';
    perf.frame(
      dt,
      playing ? { bodies: latest.fruits.length, particles: feel.stats.particles } : null,
    );
    if (document.hidden || !playing) return;

    // Play time for the statistics: real time of frames where the game runs (not paused, not in a menu).
    if (!paused) stats.tick(Math.min(dt, MAX_FRAME_SECONDS));
    // Slow motion only changes how fast the fixed ticks come; each tick is the same.
    const { steps, alpha } = clock.advance(paused ? 0 : dt * feel.timeScale);
    const events: SimEvent[] = [];
    for (let i = 0; i < steps; i++) {
      // The state one tick before the last is the "from" side of the interpolation.
      if (i === steps - 1) renderer.push(play.snapshot());
      events.push(...perf.step(() => play.step()));
    }
    events.push(...play.drain()); // drops made between frames
    if (steps > 0 || events.length > 0) latest = play.snapshot();
    if (steps > 0) renderer.push(latest);

    routeEvents(events, feel, fruitChain, locate, blockSkin, tuning.jar.height / 2);
    // A board clear is celebrated over the whole screen.
    if (events.some((e) => e.type === 'clearStart')) stage.finishFx('confetti', 0, []);
    for (const e of events) {
      if (e.type !== 'thud') continue;
      renderer.wobble(e.id);
      teach.weakHit({ x: renderer.screenX(e.x), y: renderer.screenY(e.y) });
    }
    audio.frame(events, latest.danger);
    faces.update(dt * feel.timeScale, latest, events);
    feel.setDanger(latest.over ? 0 : latest.danger);
    const feelStart = timeFeel ? performance.now() : 0;
    feel.update(dt);
    if (timeFeel) timeFeel(performance.now() - feelStart);
    held.update(dt);
    heldScale = appear.update(dt, aim.thrownClear(thrownId));
    feel.score.set(latest.score + paid);
    hud.setScore(feel.score.value);
    showNext(latest.next, latest.nextTrapped ?? 0);
    if (feel.score.value !== shownScore) {
      shownScore = feel.score.value;
      audio.tick();
    }

    if (play.run) levels.frame(dt);
    else {
      // Nothing may draw over the end show: arrivals land at once.
      if (latest.over) levels.closeOffers();
      end.frame(dt, latest.over);
      levels.endlessFrame(latest.score + end.paid(), latest.boost ?? 1);
    }

    const canThrow = !latest.over && (play.run ? levels.canThrow() : true);
    if (!canThrow) teach.over();
    const hv = hand.update(dt, canThrow);
    const size = heldScale * hv.scale;
    const view = size > 0 ? aim.view(size) : null;
    renderer.draw(alpha, {
      poses: faces.poses,
      ghosts: faces.ghosts,
      fx: feel,
      aim: view && !hv.aim ? { ...view, path: [] } : view,
      dt,
      hidden: popped,
      // In endless mode a watermelon waits for its partner, and shows it.
      ...(play.run ? {} : { waitingTier: fruitChain.length - 1 }),
    });
  }
  requestAnimationFrame(frame);

  // Time away from the tab is not played back: the clock restarts on return.
  document.addEventListener(
    'visibilitychange',
    () => {
      last = null;
      clock.reset();
    },
    { signal: lifetime.signal },
  );
}
