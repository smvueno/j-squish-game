import { overlayFor, overlays } from './overlays';
import type { SliderDef, Settings } from '../settings';
import { t } from '../text';
import { clampStep, dragIntent, valueFromDrag } from './slider-math';

/** What the panel needs from the settings: reads, writes, resets and the copyable text. */
export type PanelSettings = Pick<
  Settings,
  'schema' | 'get' | 'set' | 'resetSection' | 'resetAll' | 'json' | 'onChange'
>;

/** A button the app adds to a section (for example "Reset progress"). `confirm` makes it need a second tap. */
export interface PanelAction {
  section: string;
  label: string;
  confirm?: string;
  /** Inline SVG shown on the button; the label then names it for screen readers. */
  icon?: string;
  /** Buttons with the same `row` sit side by side under that caption. */
  row?: string;
  run: () => void;
  /** Put this element in the section instead of a button (for example a number field). */
  node?: HTMLElement;
}

export interface TunePanel {
  /** The full sheet over everything (from the pause menu or the home screen). */
  open(): void;
  /**
   * The compact drawer for use during play: no dimming, the game keeps running, it covers only the
   * strip under the jar and turns see-through while a slider is dragged. Called again, it hides.
   */
  toggleDrawer(): void;
  /** Hides the drawer (but not the full sheet); used when the play screen is left. */
  closeDrawer(): void;
  close(): void;
  /** In a level the canonical (physics) sliders are disabled and show the fixed values. */
  setLocked(on: boolean): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** A section button; with `confirm` the first tap asks, the second runs, and it goes back after a moment. */
function actionButton(a: PanelAction): HTMLButtonElement {
  const b = el('button', 'tune-action', a.icon ? '' : a.label);
  b.type = 'button';
  if (a.icon) {
    b.classList.add('tune-pic');
    b.innerHTML = a.icon;
    b.setAttribute('aria-label', a.label);
    b.title = a.label;
  }
  let asking: ReturnType<typeof setTimeout> | undefined;
  const settle = () => {
    clearTimeout(asking);
    asking = undefined;
    if (!a.icon) b.textContent = a.label;
  };
  b.addEventListener('click', () => {
    if (a.confirm && asking === undefined) {
      b.textContent = a.confirm;
      asking = setTimeout(settle, 3000);
      return;
    }
    settle();
    a.run();
  });
  return b;
}

const show = (d: SliderDef, v: number) =>
  d.format === 'percent' ? `${String(Math.round(v * 100))}%` : String(Math.round(v * 100) / 100);

/**
 * The tuning panel: a bottom sheet (opened from the pause menu or the home screen) of big sliders in collapsible sections, built
 * from the settings' schema. Changes go straight to the settings. A section note says when its
 * values take effect (for example, from the next game).
 */
export function createTunePanel(
  host: HTMLElement,
  settings: PanelSettings,
  onRestart: () => void,
  actions: readonly PanelAction[] = [],
  /** The one plain line shown in a section with canonical sliders while a level is played. */
  lockNote = '',
): TunePanel {
  let locked = false;
  const fixed = (d: SliderDef) => locked && d.canonical;
  const lockLines: HTMLElement[] = [];
  const lockables: HTMLButtonElement[] = [];
  const sheet = el('section', 'tune');
  sheet.hidden = true;
  sheet.setAttribute('aria-label', t('tune.title'));
  const head = el('header', 'tune-head');
  const title = el('h2', 'tune-title', t('tune.title'));
  const closeBtn = el('button', 'tune-close', 'Close');
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.type = 'button';
  // The drawer shows these instead of the title: one tab per section, the section opens under it.
  const tabs = el('nav', 'tune-tabs');
  head.append(title, tabs, closeBtn);
  const boxes: HTMLDetailsElement[] = [];
  const tabButtons: HTMLButtonElement[] = [];
  let active = -1;
  const activate = (i: number) => {
    active = i;
    boxes.forEach((b, k) => {
      b.open = k === i;
      tabButtons[k]?.setAttribute('aria-pressed', String(k === i));
    });
  };
  const body = el('div', 'tune-body');

  // On the one overlay stack: over the pause menu it covers it; closing returns to it.
  const item = overlayFor(sheet, () => {
    setMode('closed');
  });
  let mode: 'closed' | 'sheet' | 'drawer' = 'closed';
  function setMode(next: 'closed' | 'sheet' | 'drawer') {
    if (mode === 'sheet' && next !== 'sheet') overlays().close(item);
    mode = next;
    sheet.hidden = next === 'closed';
    sheet.classList.toggle('compact', next === 'drawer');
    sheet.classList.remove('seethrough');
    if (next === 'drawer') activate(-1);
    if (next !== 'sheet') sheet.style.zIndex = '';
    if (next === 'sheet') overlays().open(item);
  }
  const setOpen = (open: boolean) => {
    setMode(open ? 'sheet' : 'closed');
  };
  const refreshers: (() => void)[] = [];
  for (const section of settings.schema.sections) {
    const box = el('details', 'tune-section');
    box.append(el('summary', undefined, section.title));
    const at = boxes.length;
    boxes.push(box);
    const tab = el('button', 'tune-tab', section.title);
    tab.type = 'button';
    tab.setAttribute('aria-pressed', 'false');
    tab.addEventListener('click', () => {
      activate(active === at ? -1 : at);
    });
    tabButtons.push(tab);
    tabs.append(tab);
    if (section.note) box.append(el('p', 'tune-note', section.note));
    if (section.sliders.some((d) => d.canonical)) {
      const line = el('p', 'tune-note tune-lock', lockNote);
      line.hidden = true;
      lockLines.push(line);
      box.append(line);
    }
    for (const d of section.sliders) {
      if (d.control === 'toggle') {
        const row = el('div', 'tune-row tune-toggle-row');
        const name = el('span', 'tune-name', d.label);
        const sw = el('button', 'tune-switch');
        sw.type = 'button';
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-label', d.label);
        sw.append(el('span', 'tune-switch-dot'));
        const refreshSwitch = () => {
          const on = settings.get(d.id) >= 0.5;
          sw.setAttribute('aria-checked', String(on));
          row.classList.toggle('moved', settings.get(d.id) !== d.default);
        };
        sw.addEventListener('click', () => {
          settings.set(d.id, settings.get(d.id) >= 0.5 ? 0 : 1);
          refreshSwitch();
        });
        row.append(name, sw);
        box.append(row);
        refreshers.push(refreshSwitch);
        continue;
      }
      const row = el('div', 'tune-row');
      const name = el('span', 'tune-name', d.label);
      const value = el('output', 'tune-value');
      const track = el('div', 'tune-track');
      const knob = el('div', 'tune-knob');
      knob.tabIndex = 0;
      knob.setAttribute('role', 'slider');
      knob.setAttribute('aria-label', d.label);
      knob.setAttribute('aria-orientation', 'horizontal');
      knob.setAttribute('aria-valuemin', String(d.min));
      knob.setAttribute('aria-valuemax', String(d.max));
      knob.append(el('span', 'tune-knob-dot'));
      track.append(knob);
      const refresh = () => {
        const v = fixed(d) ? d.default : settings.get(d.id);
        row.classList.toggle('locked', fixed(d));
        knob.tabIndex = fixed(d) ? -1 : 0;
        knob.setAttribute('aria-disabled', String(fixed(d)));
        knob.style.setProperty('--pos', String((v - d.min) / (d.max - d.min)));
        knob.setAttribute('aria-valuenow', String(v));
        knob.setAttribute('aria-valuetext', show(d, v));
        value.textContent = show(d, v);
        row.classList.toggle('moved', v !== d.default);
      };
      const change = (v: number) => {
        settings.set(d.id, clampStep(d, v));
        refresh();
      };
      // Only a drag that starts on the knob and goes sideways changes the value. Everything else
      // (track, row, vertical drags) is left to the browser, so the list scrolls.
      let drag: { id: number; x: number; y: number; v: number; slide: boolean } | null = null;
      knob.addEventListener('pointerdown', (e) => {
        if (fixed(d)) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, v: settings.get(d.id), slide: false };
      });
      knob.addEventListener('pointermove', (e) => {
        const st = drag;
        if (!st || e.pointerId !== st.id) return;
        const dx = e.clientX - st.x;
        if (!st.slide) {
          const intent = dragIntent(dx, e.clientY - st.y);
          if (intent === 'scroll') drag = null;
          if (intent !== 'slide') return;
          st.slide = true;
          knob.setPointerCapture(e.pointerId);
          // In the drawer the panel fades while the knob moves, so the jar shows the change.
          sheet.classList.add('seethrough');
        }
        // The track is measured in page pixels, the pointer on screen (they differ when the UI is zoomed out).
        const zoom = track.clientWidth / (track.getBoundingClientRect().width || track.clientWidth);
        const travel = (track.clientWidth - knob.offsetWidth) / zoom;
        change(valueFromDrag(d, st.v, dx, travel));
      });
      const end = () => {
        drag = null;
        sheet.classList.remove('seethrough');
      };
      knob.addEventListener('pointerup', end);
      knob.addEventListener('pointercancel', end);
      knob.addEventListener('keydown', (e) => {
        if (fixed(d)) return;
        const v = settings.get(d.id);
        const big = (d.max - d.min) / 10;
        const to: Partial<Record<string, number>> = {
          ArrowRight: v + d.step,
          ArrowUp: v + d.step,
          ArrowLeft: v - d.step,
          ArrowDown: v - d.step,
          PageUp: v + big,
          PageDown: v - big,
          Home: d.min,
          End: d.max,
        };
        const next = to[e.key];
        if (next === undefined) return;
        e.preventDefault();
        change(next);
      });
      row.append(name, value, track);
      box.append(row);
      refreshers.push(refresh);
    }
    if (section.restart) {
      const again = el('button', 'tune-reset', 'New game now');
      again.type = 'button';
      lockables.push(again);
      again.addEventListener('click', () => {
        onRestart();
        setOpen(false);
      });
      box.append(again);
    }
    const rows = new Map<string, HTMLElement>();
    for (const a of actions.filter((x) => x.section === section.id)) {
      if (a.node) {
        box.append(a.node);
        continue;
      }
      if (!a.row) {
        box.append(actionButton(a));
        continue;
      }
      let row = rows.get(a.row);
      if (!row) {
        row = el('div', 'tune-picrow');
        box.append(el('p', 'tune-note tune-rowcaption', a.row), row);
        rows.set(a.row, row);
      }
      row.append(actionButton(a));
    }
    const reset = el('button', 'tune-reset', `Reset ${section.title}`);
    reset.type = 'button';
    if (section.sliders.some((d) => d.canonical)) lockables.push(reset);
    reset.addEventListener('click', () => {
      settings.resetSection(section.id);
    });
    box.append(reset);
    body.append(box);
  }

  const foot = el('footer', 'tune-foot');
  const copy = el('button', 'tune-copy', 'Copy settings');
  copy.type = 'button';
  const all = el('button', 'tune-reset-all', 'Reset all');
  all.type = 'button';
  const status = el('p', 'tune-status');
  status.setAttribute('role', 'status');
  const box = el('textarea', 'tune-json');
  box.readOnly = true;
  box.rows = 3;
  box.hidden = true;
  box.setAttribute('aria-label', 'Changed settings as JSON');
  foot.append(copy, all, status, box);
  sheet.append(head, body, foot);

  copy.addEventListener('click', () => {
    const text = settings.json();
    box.value = text;
    box.hidden = false;
    box.select();
    // Clipboard writes may be refused in a sandboxed frame; the text box above is the fallback.
    navigator.clipboard.writeText(text).then(
      () => {
        status.textContent = 'Copied. Paste it to your developer.';
      },
      () => {
        status.textContent = 'Copy was blocked. Select the text below and copy it.';
      },
    );
  });
  all.addEventListener('click', () => {
    settings.resetAll();
    status.textContent = 'Everything is back to normal.';
  });
  settings.onChange(() => {
    for (const r of refreshers) r();
    if (!box.hidden) box.value = settings.json();
  });
  for (const r of refreshers) r();

  closeBtn.addEventListener('click', () => {
    setOpen(false);
  });
  host.append(sheet);
  return {
    setLocked(on) {
      locked = on;
      for (const l of lockLines) l.hidden = !on;
      for (const b of lockables) b.disabled = on;
      for (const r of refreshers) r();
    },
    open: () => {
      setOpen(true);
    },
    toggleDrawer: () => {
      setMode(mode === 'drawer' ? 'closed' : 'drawer');
    },
    closeDrawer: () => {
      if (mode === 'drawer') setMode('closed');
    },
    close: () => {
      setOpen(false);
    },
  };
}
