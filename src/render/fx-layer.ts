import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { comboPlace } from './combo-place';
import { toScreenX, toScreenY } from './layout';
import { COLOR, STICKER } from './tokens';
import type { FxView, Layout } from './types';

function canvasTexture(size: number, paint: (ctx: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  paint(ctx);
  return Texture.from(c);
}

export const dotTexture = () =>
  canvasTexture(32, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(16, 16, 15, 0, Math.PI * 2);
    ctx.fill();
  });

/** White at the edges, clear in the middle; tinted red for danger. */
const vignetteTexture = () =>
  canvasTexture(128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 30, 64, 64, 92);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

const stickerStyle = new TextStyle({
  fontFamily: STICKER.font,
  fontSize: STICKER.fontPx,
  fontWeight: '900',
  fill: 0xffffff,
  stroke: { color: COLOR.sticker, width: STICKER.outlinePx, join: 'round' },
  align: 'center',
});

/** Measured once: "Combo x8" has no descenders, so its letters sit above the middle of the box. */
function inkLift(): number {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return 0;
  ctx.font = `900 ${String(STICKER.fontPx)}px ${STICKER.font}`;
  const m = ctx.measureText('Combo x8');
  const ink = m.actualBoundingBoxAscent - m.actualBoundingBoxDescent;
  return (ink - (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)) / 2 || 0;
}

function sticker(): Text {
  const t = new Text({ text: '', style: stickerStyle, resolution: window.devicePixelRatio });
  t.anchor.set(0.5);
  t.visible = false;
  return t;
}

/**
 * Effects drawn by the renderer: particles, shockwave rings and sticker texts in the world (so shake
 * and zoom move them), and the flash and danger vignette on top of the screen, and the combo counter (placed by the renderer, under the
 * held fruit).
 * Every display object is made once and reused.
 */
export function createFxLayer() {
  const world = new Container();
  const screen = new Container();
  const rings = new Graphics();
  const particleLayer = new Container();
  const textLayer = new Container();
  world.addChild(rings, particleLayer, textLayer);
  const dot = dotTexture();
  const dots: Sprite[] = [];
  const texts: Text[] = [];
  const serials: number[] = [];
  /** Unscaled width of each text, measured when its words change. */
  const widths: number[] = [];
  const flash = new Sprite(Texture.WHITE);
  const vignette = new Sprite(vignetteTexture());
  vignette.tint = COLOR.dangerLine;
  const combo = sticker();
  let comboCount = 0;
  screen.addChild(vignette, flash);
  /** How far the letters' middle sits above the middle of the text box, at the raster size. */
  const comboLift = inkLift();
  let hadRings = false;

  function drawParticles(fx: FxView, l: Layout) {
    const p = fx.particles;
    while (dots.length < p.count) {
      const d = new Sprite(dot);
      d.anchor.set(0.5);
      particleLayer.addChild(d);
      dots.push(d);
    }
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      if (!d) continue;
      d.visible = i < p.count;
      if (!d.visible) continue;
      d.position.set(toScreenX(l, p.x[i] ?? 0), toScreenY(l, p.y[i] ?? 0));
      d.width = d.height = (p.size[i] ?? 0) * 2 * l.ppu;
      d.tint = p.color[i] ?? 0xffffff;
      d.alpha = p.alpha[i] ?? 0;
    }
  }

  function drawRings(fx: FxView, l: Layout) {
    const r = fx.rings;
    if (r.count === 0 && !hadRings) return;
    hadRings = r.count > 0;
    rings.clear();
    for (let i = 0; i < r.count; i++) {
      rings
        .circle(toScreenX(l, r.x[i] ?? 0), toScreenY(l, r.y[i] ?? 0), (r.radius[i] ?? 0) * l.ppu)
        .stroke({
          width: (r.width[i] ?? 0) * l.ppu,
          color: r.color[i] ?? 0xffffff,
          alpha: r.alpha[i] ?? 0,
        });
    }
  }

  function drawTexts(fx: FxView, l: Layout) {
    while (texts.length < fx.texts.length) {
      const t = sticker();
      textLayer.addChild(t);
      texts.push(t);
      serials.push(-1);
      widths.push(0);
    }
    fx.texts.forEach((m, i) => {
      const t = texts[i];
      if (!t) return;
      t.visible = m.active;
      if (!m.active) return;
      // A new run's marks count serials from 0 again: the words must match as well.
      if (serials[i] !== m.serial || t.text !== m.text) {
        serials[i] = m.serial;
        t.text = m.text;
        t.tint = m.color;
        t.scale.set(1);
        widths[i] = t.width;
      }
      // Big words shrink to fit the screen and slide inwards, never off the edge.
      const w = widths[i] ?? 0;
      const room = l.width - STICKER.edgePx * 2;
      const fit = Math.min((m.size * l.ppu) / (STICKER.fontPx * STICKER.capRatio), room / w);
      const half = (w * fit) / 2;
      const x = Math.min(
        Math.max(toScreenX(l, m.x), STICKER.edgePx + half),
        l.width - STICKER.edgePx - half,
      );
      t.position.set(x, toScreenY(l, m.y));
      t.scale.set(fit * m.scale);
      t.alpha = m.alpha;
    });
  }

  function drawScreen(fx: FxView, l: Layout, jarHeight: number, lineY: number | null) {
    const c = fx.camera;
    flash.visible = c.flash.alpha > 0.003;
    if (flash.visible) {
      flash.width = l.width;
      flash.height = l.height;
      flash.tint = c.flash.color;
      flash.alpha = c.flash.alpha;
    }
    vignette.visible = c.vignette > 0.003;
    if (vignette.visible) {
      vignette.width = l.width;
      vignette.height = l.height;
      vignette.alpha = c.vignette;
    }
    const k = fx.combo;
    combo.visible = k.shown > 0.01 && k.count > 0;
    if (!combo.visible) return;
    if (k.count !== comboCount) {
      comboCount = k.count;
      combo.text = `Combo x${String(k.count)}`;
    }
    const grow = 1 + STICKER.comboGrow * Math.min(10, k.count);
    const place = comboPlace(l, jarHeight, lineY, (STICKER.comboPx * grow) / STICKER.fontPx);
    const scale = place.scale * (1 + STICKER.comboPulse * k.pulse) * (0.6 + 0.4 * k.shown);
    combo.scale.set(scale);
    combo.alpha = k.shown;
    combo.position.set(l.width / 2, place.y + comboLift * scale);
  }

  return {
    world,
    screen,
    combo,
    /** jarHeight and lineY (world units) bound the gap the combo counter sits in. */
    draw(fx: FxView, l: Layout, jarHeight: number, lineY: number | null) {
      drawRings(fx, l);
      drawParticles(fx, l);
      drawTexts(fx, l);
      drawScreen(fx, l, jarHeight, lineY);
    },
  };
}
