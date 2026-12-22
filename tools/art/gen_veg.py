"""J-SQUISH power-up vegetables, Bold Sticker Pop. Rebuild data/art/veg.json: python3 tools/art/gen_veg.py
(Copied from the approved veg generator of 2026-12-21. Art is unchanged; only the output differs:
the in-game JSON has the ground shadow left out, the cheek colour written into each face, the
cabbage's spinning eye swirls written into its faces, and each effect part kept with its CSS class.)
Reuses the fruit cast's primitives (outline weight, sticker, brows, mouth helpers) by executing
the top of gen_cast.py read-only, so both families share one construction.
Canvas: same 200-unit space as the fruits, body centred near C(100,106). Each veg has its own
true-to-life silhouette. Layers per veg: ground-shadow, sticker, top, body, shade, shine, outline,
top-front, plus a separate EFFECT layer (acting only) drawn around and behind the body.
Faces (idle/ready/acting) are the only part that changes. Rules:
  - eyes sit at VEY; every pupil, swirl and highlight is clipped to its eye shape;
  - mouths start below the eyes (top >= VEY+28), so they never cross them;
  - effects are radial, centred on the body, about 1.6-2x its diameter, flat + thick outline.
Animated parts (effect pieces, eye swirls, body squash) are separate elements of each card SVG,
driven by CSS keyframes; at rest (or with prefers-reduced-motion) they show one good static frame.
Roles: radish=bomb, cabbage=black hole, pea=pops one fruit, tomato=magnet, potato=grows one fruit."""
import math, os
import json, re
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "gen_cast.py")
OUT = os.path.join(HERE, "..", "..", "data", "art", "veg.json")
_src = open(SRC).read()
g = {"__file__": SRC}
exec(_src[:_src.index("shared = [")], g)           # primitives + FRUITS only; writes nothing
CX, CY, R, INK, W = (g[k] for k in ("CX", "CY", "R", "INK", "W"))
st, UP, CHV, BROW, BROWC, SPARK, ANGER, TONGUE = (g[k] for k in (
    "st", "UP", "CHV", "BROW", "BROWC", "SPARK", "ANGER", "TONGUE"))
LEAF_G, top_layers, CLIPS = g["LEAF_G"], g["top_layers"], g["CLIPS"]
CLIPS.clear()
FACES = ["idle", "ready", "acting"]
FLABEL = dict(idle="Idle", ready="Ready", acting="Acting")
EL, ER, VEY = CX - 25, CX + 25, 96          # veg eyes sit a little higher than the fruits'

def P(a, r, cx=CX, cy=CY):
    a = math.radians(a); return cx + r * math.cos(a), cy + r * math.sin(a)

# ---------- clipped eyes: nothing inside an eye ever leaves it ----------
def clip_ell(x, y, rx, ry):
    cid = f"ve{x}_{y}_{rx}_{ry}".replace(".", "p").replace("-", "m")
    CLIPS[cid] = f'<clipPath id="{cid}"><ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}"/></clipPath>'
    return cid
def EYE_D(x, y=VEY, rx=16, ry=20.5):
    c = clip_ell(x, y, rx, ry)
    return (f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{INK}"/>'
            f'<g clip-path="url(#{c})"><circle cx="{x-5}" cy="{y-7}" r="{rx*.37:.1f}" fill="#fff"/><circle cx="{x+6}" cy="{y+8}" r="2.8" fill="#fff"/></g>')
def EYE_BIG(x, y=VEY, rx=17, ry=21.5):
    c = clip_ell(x, y, rx, ry)
    return (f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{INK}"/>'
            f'<g clip-path="url(#{c})"><circle cx="{x-5}" cy="{y-8}" r="7" fill="#fff"/><circle cx="{x+6}" cy="{y+7}" r="3.6" fill="#fff"/><circle cx="{x-6}" cy="{y+9}" r="1.8" fill="#fff"/></g>')
def EYE_W(x, y=VEY - 2, px=0, py=0, pr=6.5, rx=17, ry=21):
    c = clip_ell(x, y, rx - 2.5, ry - 2.5)
    return (f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="#fff"/>'
            f'<g clip-path="url(#{c})"><circle cx="{x+px}" cy="{y+py}" r="{pr}" fill="{INK}"/><circle cx="{x+px-2}" cy="{y+py-2.5}" r="2" fill="#fff"/></g>'
            f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="none" stroke="{INK}" stroke-width="5"/>')
def EYE_LID(x, y=VEY, lvl=.45, tilt=0, rx=16, ry=20.5):
    """Solid eye under an upper lid at lvl of its height; tilt>0 lowers the inner corner of the LEFT eye."""
    ly = y - ry + 2 * ry * lvl
    ce = clip_ell(x, y, rx, ry)
    cid = f"vl{x}_{y}_{lvl}_{tilt}".replace(".", "p").replace("-", "m")
    CLIPS[cid] = f'<clipPath id="{cid}"><rect x="{x-rx-10}" y="{ly}" width="{2*rx+20}" height="{2*ry+20}" transform="rotate({tilt} {x} {ly})"/></clipPath>'
    half = rx * math.sqrt(max(0, 1 - ((ly - y) / ry) ** 2)) + 3
    hy = ly + 9 + abs(math.tan(math.radians(tilt))) * 6
    return (f'<g clip-path="url(#{ce})"><g clip-path="url(#{cid})"><ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{INK}"/>'
            f'<circle cx="{x-4}" cy="{hy:.1f}" r="4.2" fill="#fff"/></g></g>'
            f'<g transform="rotate({tilt} {x} {ly})">{st(f"M{x-half:.1f} {ly+1} Q{x} {ly-3} {x+half:.1f} {ly+1}", 5.5)}</g>')
def EYE_HYPNO(x, y=VEY - 1, rx=17, ry=20.5):
    """White eye; its swirl is a separate (spinning) part, see SWIRL_PART."""
    return (f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="#fff"/>'
            f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="none" stroke="{INK}" stroke-width="5"/>')
def SWIRL(x, y, col, w=3.8, s=1.0, turns=2.5, rmax=13.0):
    """A true round (Archimedean) spiral centred on (x, y)."""
    import math
    n = int(turns * 36)
    pts = []
    for k in range(n + 1):
        t = turns * 2 * math.pi * k / n
        r = rmax * s * k / n
        pts.append(f"{x + r * math.cos(t):.2f} {y + r * math.sin(t):.2f}")
    return st("M" + " L".join(pts), w, col)

def BLUSH(op=1, y=126, rx=12, ry=7.5, dx=47):
    return (f'<g opacity="{op}"><ellipse cx="{CX-dx}" cy="{y}" rx="{rx}" ry="{ry}" style="fill:var(--cheek)"/>'
            f'<ellipse cx="{CX+dx}" cy="{y}" rx="{rx}" ry="{ry}" style="fill:var(--cheek)"/></g>')
def HATCH(y=126, dx=47):
    return "".join(st(f"M{x} {y+5} l6 -10", 3, "#E0475F") for x in (CX-dx-8, CX-dx, CX-dx+8, CX+dx-8, CX+dx, CX+dx+8))

# ---------- mouths (all start at y >= VEY+28) ----------
def FANG(x, y, s=1.0, d=1):
    return f'<path d="M{x-4*s:.1f} {y-1:.1f} L{x+4*s:.1f} {y-1:.1f} L{x+d*s:.1f} {y+8*s:.1f} Z" fill="#fff" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
def M_POUT(y=136, w=10):
    return st(f"M{CX-w} {y+3} Q{CX} {y-5} {CX+w} {y+3}", 6) + FANG(CX+3, y-0.5, .85)
def M_SMIRK_F(y=134):
    return st(f"M{CX-13} {y-2} Q{CX} {y+7} {CX+14} {y-6}", 6) + FANG(CX-4, y+2, .9)
def M_OPEN(y=126, w=20, h=22, teeth=False, dx=0):
    x = CX + dx
    s = f'<path d="M{x-w} {y} Q{x} {y+4} {x+w} {y} Q{x+w*.85} {y+h} {x} {y+h} Q{x-w*.85} {y+h} {x-w} {y} Z" fill="{INK}"/>'
    if teeth:
        s += f'<path d="M{x-w+4} {y+2.5} Q{x} {y+6} {x+w-4} {y+2.5} L{x+w-6} {y+8} Q{x} {y+11} {x-w+6} {y+8} Z" fill="#fff"/>'
    s += f'<path d="M{x-w*.45} {y+h-3} Q{x} {y+h-11} {x+w*.45} {y+h-3} Q{x} {y+h+.5} {x-w*.45} {y+h-3} Z" fill="{TONGUE}"/>'
    return s
def M_SHARP(y=127, w=18, h=17):
    """Pin-sharp grin: dark mouth with a row of pointed teeth, kept well below the eyes."""
    x = CX
    s = f'<path d="M{x-w} {y} Q{x} {y+5} {x+w} {y-3} Q{x+w*.8} {y+h} {x} {y+h} Q{x-w*.85} {y+h} {x-w} {y} Z" fill="{INK}"/>'
    n = 5; pts = []
    for i in range(n + 1):
        t = i / n; pts.append((x - w + 3 + t * (2 * w - 6), y + 1.5 + 3.5 * math.sin(math.pi * t) - 3 * t))
    d = f"M{pts[0][0]:.1f} {pts[0][1]:.1f} "
    for i in range(n):
        (ax, ay), (bx, by) = pts[i], pts[i + 1]
        d += f"L{(ax+bx)/2:.1f} {(ay+by)/2+6:.1f} L{bx:.1f} {by:.1f} "
    s += f'<path d="{d}Z" fill="#fff" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>'
    s += f'<path d="M{x-w*.4} {y+h-3} Q{x} {y+h-9} {x+w*.4} {y+h-3} Q{x} {y+h+.5} {x-w*.4} {y+h-3} Z" fill="{TONGUE}"/>'
    return s
def M_YELL(y=127, w=17, h=26):
    s = (f'<path d="M{CX-w} {y} Q{CX} {y-3} {CX+w} {y} Q{CX+w*1.05} {y+h} {CX} {y+h} Q{CX-w*1.05} {y+h} {CX-w} {y} Z" fill="{INK}"/>'
         f'<path d="M{CX-w*.5} {y+h-4} Q{CX} {y+h-13} {CX+w*.5} {y+h-4} Q{CX} {y+h+.5} {CX-w*.5} {y+h-4} Z" fill="{TONGUE}"/>')
    return s + FANG(CX - w + 6, y + 1.5, 1.0, 1) + FANG(CX + w - 6, y + 1.5, 1.0, -1)
def M_TEETH_GRIT(y=128, w=17, h=14):
    return (f'<rect x="{CX-w}" y="{y}" width="{2*w}" height="{h}" rx="6" fill="#fff" stroke="{INK}" stroke-width="5"/>'
            + st(f"M{CX-w+2} {y+h/2} H{CX+w-2} M{CX-w*.5} {y+1} V{y+h-1} M{CX} {y+1} V{y+h-1} M{CX+w*.5} {y+1} V{y+h-1}", 3))
def M_KISS(y=134, x=CX):
    return st(f"M{x-3} {y-8} Q{x+7} {y-7} {x+2} {y-1} Q{x+8} {y+3} {x-2} {y+8}", 5.5)
def M_LICK(y=134):
    return (st(f"M{CX-14} {y-2} Q{CX} {y+8} {CX+14} {y-2}", 6)
            + f'<path d="M{CX+4} {y+3} Q{CX+19} {y+2} {CX+18} {y-7} Q{CX+17} {y-11} {CX+11} {y-5} Q{CX+8} {y} {CX+3} {y+1}" fill="{TONGUE}" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>')
def M_SMILE(y=132, w=13, d=10):
    return st(f"M{CX-w} {y} Q{CX} {y+d} {CX+w} {y}", 6.5)
VORTEX_Y = 141
def M_VORTEX(y=VORTEX_Y, r=14):
    return f'<circle cx="{CX}" cy="{y}" r="{r}" fill="{INK}"/>'
def HEART(x, y, s=1.0, fill="#FF5C8A", sw=3.5):
    d = (f"M{x} {y+9*s} C{x-14*s} {y} {x-12*s} {y-12*s} {x-5*s} {y-11*s} C{x-2*s} {y-11*s} {x} {y-8*s} {x} {y-6*s} "
         f"C{x} {y-8*s} {x+2*s} {y-11*s} {x+5*s} {y-11*s} C{x+12*s} {y-12*s} {x+14*s} {y} {x} {y+9*s} Z")
    return f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{sw}" stroke-linejoin="round"/>'
def HEART_E(x, y=VEY):
    return HEART(x, y + 3, 1.5, "#FF4F86", 5) + f'<circle cx="{x-7}" cy="{y-4}" r="3.6" fill="#fff"/>'

# ---------- faces ----------
# Each returns {face: markup}. Spinning eye swirls are listed in SPIN (drawn as clipped parts).
SPIN = {}
def faces_radish():   # bomb: hot-headed
    return dict(
      idle=EYE_LID(EL, lvl=.42, tilt=12) + EYE_LID(ER, lvl=.42, tilt=-12) + BROW(EL-14, 68, EL+12, 80, 8) + BROW(ER-12, 80, ER+14, 68, 8)
           + M_POUT(y=137) + BLUSH(1, y=127),
      ready=EYE_W(EL, px=4, py=3, pr=6) + EYE_W(ER, px=-4, py=3, pr=6) + BROW(EL-14, 66, EL+12, 77, 8) + BROW(ER-12, 77, ER+14, 66, 8)
           + M_TEETH_GRIT(y=129) + BLUSH(1, y=127, rx=13, ry=8) + ANGER(CX+50, 60, .9),
      acting=CHV(EL, y=VEY) + CHV(ER, y=VEY, d=-1) + BROW(EL-14, 70, EL+12, 78, 8) + BROW(ER-12, 78, ER+14, 70, 8)
           + M_YELL(y=127, w=17, h=26) + BLUSH(1, y=125, rx=12, ry=7.5, dx=49),
    )
def faces_cabbage():  # black hole: greedy, hypnotic
    SPIN["cabbage"] = [(EL, VEY - 1, 14.5, 18), (ER, VEY - 1, 14.5, 18)]
    return dict(
      idle=EYE_LID(EL, lvl=.5, tilt=6) + EYE_LID(ER, lvl=.5, tilt=-6) + BROWC(EL-13, 72, EL, 66, EL+12, 72, 6) + BROWC(ER-12, 68, ER, 58, ER+14, 62, 6)
           + M_LICK(y=134) + BLUSH(.9, dx=40),
      ready=EYE_HYPNO(EL) + EYE_HYPNO(ER) + BROWC(EL-14, 66, EL, 56, EL+12, 62) + BROWC(ER-12, 62, ER, 56, ER+14, 66)
           + M_SHARP(y=128, w=17, h=16) + BLUSH(.9, dx=40),
      acting=EYE_HYPNO(EL) + EYE_HYPNO(ER) + BROWC(EL-14, 64, EL, 54, EL+12, 60) + BROWC(ER-12, 60, ER, 54, ER+14, 64)
           + M_VORTEX() + BLUSH(.8, y=128, dx=40),
    )
def faces_pea():      # pops one fruit: cheeky prankster
    return dict(
      idle=EYE_LID(EL, lvl=.45, tilt=4) + EYE_D(ER) + BROW(EL-12, 72, EL+10, 74) + BROWC(ER-12, 64, ER, 52, ER+14, 58)
           + M_SMIRK_F(y=134) + BLUSH(.8),
      ready=EYE_LID(EL, lvl=.38, tilt=10) + EYE_LID(ER, lvl=.38, tilt=-10) + BROW(EL-14, 66, EL+12, 75, 7) + BROW(ER-12, 75, ER+14, 66, 7)
           + M_SHARP(y=127, w=18, h=17) + BLUSH(.8),
      acting=EYE_D(EL) + UP(ER, y=VEY + 2) + BROW(ER-11, 70, ER+12, 66) + BROWC(EL-12, 64, EL, 54, EL+12, 60)
           + M_OPEN(y=126, w=19, h=21, teeth=True) + BLUSH(1, y=125),
    )
def faces_tomato():   # magnet: clingy, lovestruck
    return dict(
      idle=EYE_BIG(EL) + EYE_BIG(ER) + BROWC(EL-12, 68, EL, 62, EL+12, 68, 5) + BROWC(ER-12, 68, ER, 62, ER+12, 68, 5)
           + M_SMILE(y=132, w=9, d=8) + BLUSH(1, y=126, rx=14, ry=9),
      ready=HEART_E(EL) + HEART_E(ER) + M_KISS(y=136) + BLUSH(1, y=127, rx=15, ry=9) + HATCH(126),
      acting=UP(EL, w=15) + UP(ER, w=15) + M_KISS(y=134, x=CX+2) + BLUSH(1, y=124, rx=15, ry=9) + HATCH(123),
    )
def faces_potato():   # grows one fruit: proud gardener
    return dict(
      idle=EYE_LID(EL, lvl=.4, tilt=-4) + EYE_LID(ER, lvl=.4, tilt=4) + BROW(EL-14, 70, EL+12, 68, 8) + BROW(ER-12, 68, ER+14, 70, 8)
           + M_SMILE(y=131) + BLUSH(.9),
      ready=EYE_D(EL) + EYE_D(ER) + BROW(EL-14, 66, EL+12, 72, 8) + BROW(ER-12, 72, ER+14, 66, 8)
           + M_OPEN(y=127, w=18, h=18, teeth=True) + BLUSH(),
      acting=UP(EL) + UP(ER) + BROW(EL-14, 68, EL+12, 70, 8) + BROW(ER-12, 70, ER+14, 68, 8)
           + M_OPEN(y=125, w=22, h=24, teeth=True) + BLUSH(1, y=124, dx=50),
    )
def TWINKLE(x, y, r=9):   # small 4-point "squeaky clean" glint
    d = f"M{x} {y-r} Q{x+r*.18:.1f} {y-r*.18:.1f} {x+r} {y} Q{x+r*.18:.1f} {y+r*.18:.1f} {x} {y+r} Q{x-r*.18:.1f} {y+r*.18:.1f} {x-r} {y} Q{x-r*.18:.1f} {y-r*.18:.1f} {x} {y-r} Z"
    return f'<path d="{d}" fill="#fff" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
def M_PRIM(y=131, w=12):   # small prim, smug closed smile tucked up at one corner
    return st(f"M{CX-w} {y+1} Q{CX-2} {y+8} {CX+w} {y-3}", 6) + st(f"M{CX+w-2} {y-6} q4 1 5 5", 4.5)
def faces_onion():    # tidy: sweet, slightly smug clean-freak
    return dict(
      idle=EYE_LID(EL, lvl=.46, tilt=-5) + EYE_LID(ER, lvl=.46, tilt=5) + BROWC(EL-13, 70, EL, 64, EL+11, 68, 6) + BROWC(ER-11, 64, ER, 56, ER+13, 60, 6)
           + M_PRIM(y=131) + BLUSH(.9),
      ready=EYE_BIG(EL) + EYE_BIG(ER) + BROWC(EL-13, 66, EL, 58, EL+12, 62, 6) + BROWC(ER-12, 62, ER, 58, ER+13, 66, 6)
           + M_OPEN(y=127, w=15, h=15, teeth=True) + BLUSH(1, rx=13, ry=8) + TWINKLE(CX+64, 40, 12),
      acting=UP(EL, w=15) + UP(ER, w=15) + BROWC(EL-13, 68, EL, 60, EL+12, 64, 6) + BROWC(ER-12, 64, ER, 60, ER+13, 68, 6)
           + M_OPEN(y=124, w=21, h=22, teeth=True) + BLUSH(1, y=123, rx=13, ry=8, dx=49),
    )

# ---------- bodies ----------
_OC = os.environ.get("ONION", "gold")
ONION_COL = (dict(body="#EEB247", shade="#C9822A", line="#A85F1C", rootc="#F6E4B8", tint="#E39A2E") if _OC == "gold" else
             dict(body="#B23A86", shade="#84205F", line="#FBE3F1", rootc="#F6E4D8", tint="#A8357F"))
def smooth(pts):
    """Closed Catmull-Rom spline through pts -> SVG path."""
    n = len(pts); d = f"M{pts[0][0]:.1f} {pts[0][1]:.1f} "
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f} "
    return d + "Z"
CIRCLE = f"M{CX-R} {CY} A{R} {R} 0 1 0 {CX+R} {CY} A{R} {R} 0 1 0 {CX-R} {CY} Z"
PEA_R = 74
PEA = f"M{CX-PEA_R} {CY} A{PEA_R} {PEA_R} 0 1 0 {CX+PEA_R} {CY} A{PEA_R} {PEA_R} 0 1 0 {CX-PEA_R} {CY} Z"
# radish: round shoulders, belly tapering to a soft point
RADISH = ("M100 32 C148 32 178 62 178 100 C178 136 148 160 112 180 Q100 188 88 180 "
          "C52 160 22 136 22 100 C22 62 52 32 100 32 Z")
# tomato: squat, wider than tall, soft shoulders and a dip where the calyx sits
TOMATO = ("M100 50 C112 40 146 38 166 56 C186 74 188 112 178 136 C166 166 134 180 100 180 "
          "C66 180 34 166 22 136 C12 112 14 74 34 56 C54 38 88 40 100 50 Z")
# cabbage: a clean round head, a touch wider than tall
# cabbage: a clean round head with a soft ruffle where the leaves overlap
CABBAGE = CIRCLE
# potato: a gently irregular lump, wider than tall, with a clear dent on the upper right
POTATO = smooth([(100, 40), (130, 38), (152, 46), (162, 60), (176, 66), (186, 90), (184, 120), (174, 148),
                 (150, 168), (118, 178), (84, 178), (52, 170), (28, 150), (16, 122), (18, 92), (30, 66), (52, 48), (74, 42)])
# onion: a round bulb drawn up into a short pointed papery neck, flat-ish base where the roots come out
ONION = ("M100 26 C103 38 112 44 128 48 C164 58 184 84 184 116 C184 154 150 180 100 180 "
         "C50 180 16 154 16 116 C16 84 36 58 72 48 C88 44 97 38 100 26 Z")
ONION_K = (64, 98)   # how far each root-to-tip skin line bows out from the centre line
def onion_lines(col, w):
    out = ""
    for k in ONION_K:
        for sd in (-1, 1):
            out += st(f"M100 34 C{100+sd*k*.62:.0f} 46 {100+sd*k:.0f} 92 {100+sd*k*.86:.0f} 136 S{100+sd*k*.3:.0f} 176 100 182", w, col)
    return out
ONION_TOP = [("fill", "M95 34 C89 22 93 8 104 -2 C112 10 111 24 105 34 Z", "#7CC65A"), ("detail", "M100 30 C100 20 101 12 103 5")]
ONION_ROOT = "M92 179 q-3 7 -10 10 M100 181 q1 8 -2 14 M108 179 q4 7 11 9"

RADISH_LEAVES = [
    ("line", "M100 36 C98 26 92 18 84 10", "#4E9E4E", 4.5), ("line", "M100 36 C101 24 103 14 106 2", "#4E9E4E", 4.5),
    ("line", "M100 36 C104 28 112 22 122 16", "#4E9E4E", 4.5),
    ("fill", "M86 14 C70 14 52 4 50 -8 C64 -12 84 -4 88 10 Z", "#4CAF58"), ("detail", "M84 10 C76 4 66 -2 56 -6"),
    ("fill", "M120 18 C134 22 152 16 158 4 C146 -4 126 0 118 14 Z", "#4CAF58"), ("detail", "M122 15 C132 10 142 6 152 4"),
    ("fill", "M104 6 C90 -2 90 -14 100 -16 C104 -16 108 -14 112 -10 C118 -2 114 6 104 6 Z", LEAF_G), ("detail", "M104 4 C103 -4 102 -9 101 -13"),
]
CAB_CUSPS = ((185, 67), (156, 63), (126, 62), (97, 64))   # (angle, radius) notches of the leaf margin on the head
CAB_LOBE = 3.5                                                       # how far each lobe bulges over the head
def cab_leaf(sd):
    """Outer leaf cupping the lower side of the head: smooth outer edge on the contour, a rounded curled tip,
    and a margin of three soft lobes running down to the base (sd=1 left, -1 right)."""
    x = lambda v: CX + sd * (v - CX)
    m = lambda a, r: "%.1f %.1f" % (x(P(a, r)[0]), P(a, r)[1])
    d = (f"M{x(104)} 186 C{x(70)} 190 {x(30)} 180 {x(16)} 146 C{x(8)} 126 {x(12)} 104 {x(20)} 90"
         f" C{x(22)} 84 {x(30)} 84 {x(33)} 90 Q{m(186, 70)} {m(*CAB_CUSPS[0])}")
    for (a0, r0), (a1, r1) in zip(CAB_CUSPS, CAB_CUSPS[1:]):
        d += f" Q{m((a0 + a1) / 2, (r0 + r1) / 2 - CAB_LOBE * 2)} {m(a1, r1)}"
    return d + f" L{x(104)} 172 Z"
VEIN = "#D4ABF2"
def _taper(pts, w0, w1, col=VEIN):
    n = len(pts) - 1
    return "".join(st(f"M{pts[i][0]:.1f} {pts[i][1]:.1f} L{pts[i+1][0]:.1f} {pts[i+1][1]:.1f}", w0 + (w1 - w0) * i / max(n - 1, 1), col) for i in range(n))
def _bez(p0, p1, p2, n=8):
    return [((1-t)**2*p0[0] + 2*(1-t)*t*p1[0] + t*t*p2[0], (1-t)**2*p0[1] + 2*(1-t)*t*p1[1] + t*t*p2[1]) for t in (k / n for k in range(n + 1))]
RIB = lambda a: 71.5 + 5 * math.sin(math.radians((a - 98) * 180 / 120))
def cab_vein(sd):
    """One central rib from the base along the leaf toward the tip, one side vein curving into each lobe."""
    x = lambda v: CX + sd * (v - CX)
    m = lambda a, r: (x(P(a, r)[0]), P(a, r)[1])
    out = _taper([m(a, RIB(a)) for a in range(98, 179, 4)], 4.5, 1.8)
    for (a0, r0), (a1, r1) in zip(CAB_CUSPS, CAB_CUSPS[1:]):
        mid = (a0 + a1) / 2; s0 = mid - 12            # branch from the rib behind the lobe, sweep forward into it
        out += _taper(_bez(m(s0, RIB(s0) - 1), m(mid - 3, RIB(mid) - 4), m(mid + 2, (r0 + r1) / 2 - CAB_LOBE + 4)), 3, 1.2)
    return out
CAB_FRONT = "".join(f'<path d="{cab_leaf(sd)}" fill="#A766D6" stroke="{INK}" stroke-width="{W-1}" stroke-linejoin="round"/>' + cab_vein(sd) for sd in (1, -1))
CAB_TOP = [("fill", "M88 38 C86 26 96 20 104 24 C110 18 120 24 116 34 C110 40 96 42 88 38 Z", "#A766D6"),
           ("detail", "M100 36 C100 30 103 26 106 24")]
PEA_TOP = [("line", "M102 34 C102 24 108 16 118 14 C128 12 132 2 125 -3 C119 -7 113 -2 117 3", "#4E9E4E", 4),
           ("fill", "M100 36 C92 26 80 24 70 28 C78 38 92 40 100 36 Z", "#3E9A4E"), ("fill", "M102 36 C110 26 122 24 130 30 C122 38 110 40 102 36 Z", "#3E9A4E")]
def calyx(cx=100, cy=44, rx=38, ry=17, hw=8):
    """Green star-shaped tomato calyx: six plump pointed sepals, kept clear of the brows."""
    out = ""
    for k in range(6):
        a = math.radians(-90 + k * 60)
        tx, ty = cx + rx * math.cos(a), cy + ry * math.sin(a)
        L = math.hypot(tx - cx, ty - cy); ux, uy = (tx - cx) / L, (ty - cy) / L; nx, ny = -uy, ux
        m1 = (cx + ux * L * .45 + nx * hw, cy + uy * L * .45 + ny * hw); m2 = (cx + ux * L * .45 - nx * hw, cy + uy * L * .45 - ny * hw)
        out += (f"M{cx} {cy} Q{m1[0]-ux*L*.25:.1f} {m1[1]-uy*L*.25:.1f} {m1[0]:.1f} {m1[1]:.1f} Q{m1[0]+ux*L*.3:.1f} {m1[1]+uy*L*.3:.1f} {tx:.1f} {ty:.1f} "
                f"Q{m2[0]+ux*L*.3:.1f} {m2[1]+uy*L*.3:.1f} {m2[0]:.1f} {m2[1]:.1f} Q{m2[0]-ux*L*.25:.1f} {m2[1]-uy*L*.25:.1f} {cx} {cy} Z ")
    return out
CALYX = calyx()
TOMATO_TOP = [("line", "M100 44 C100 36 102 30 107 26", "#3E8E4A", 5)]
TOMATO_FRONT = (f'<path d="{CALYX}" fill="none" stroke="{INK}" stroke-width="9" stroke-linejoin="round"/><path d="{CALYX}" fill="#4CAF58"/>'
                f'<circle cx="100" cy="44" r="5" fill="#3E8E4A"/>')

VEG = [
 dict(key="radish", name="Radish", does="Blows nearby fruits apart", body="#E8336A", shade="#B81F50", tip="#FFF6F8", tipshade="#E7C9D5",
      cheek="#FF6F7E", tint="#E8336A", faces=faces_radish, shape=RADISH, foot=186, top=RADISH_LEAVES,
      root="M100 184 Q103 194 97 204"),
 dict(key="cabbage", name="Purple cabbage", does="Sucks fruits together", body="#55247E", cheek="#FF8FD0", tint="#7C3AA8",
      faces=faces_cabbage, shape=CABBAGE, shade="#2A0C44", shade_op=.45, front=CAB_FRONT,
      front_sticker="".join(f'<path d="{cab_leaf(sd)}" fill="#fff" stroke="#fff" stroke-width="{W+14}" stroke-linejoin="round"/>' for sd in (1, -1)), foot=186, top=CAB_TOP, extra="cabbage"),
 dict(key="pea", name="Pea", does="Pops one fruit", body="#5DBE3F", shade="#3E9A2C", cheek="#FF8FA8", tint="#5DBE3F",
      faces=faces_pea, shape=PEA, foot=180, top=PEA_TOP, extra="gloss"),
 dict(key="tomato", name="Tomato", does="Pulls matching fruits together", body="#EE3A22", shade="#BE2416", cheek="#FFA38A", tint="#EE3A22",
      faces=faces_tomato, shape=TOMATO, foot=180, top=TOMATO_TOP, front=TOMATO_FRONT,
      front_sticker=f'<path d="{CALYX}" fill="#fff" stroke="#fff" stroke-width="{W+14}" stroke-linejoin="round"/>', extra="tomato"),
 dict(key="potato", name="Potato", does="Grows one fruit a size", body="#DCA75C", shade="#B07C3A", cheek="#FF8F6E", tint="#C98E45",
      faces=faces_potato, shape=POTATO, foot=178, top=[], extra="potato"),
 dict(key="onion", name="Onion", does="Pops all the small fruits", **ONION_COL, cheek="#FF8A7A",
      faces=faces_onion, shape=ONION, foot=182, top=ONION_TOP, extra="onion"),
]

def extras(v):
    k, s = v.get("extra", ""), v["shade"]
    if k == "cabbage":   # one soft fold line on the head, under the wrapping leaves
        return st(f"M{CX-52} {CY+40} Q{CX} {CY+70} {CX+52} {CY+40}", 4, "#7A3BA6")
    if k == "tomato":
        return st("M80 46 C70 56 64 70 64 84", 4.5, s) + st("M120 46 C130 56 136 70 136 84", 4.5, s)
    if k == "potato":
        out = []
        for x, y, a in ((38, 96, 20), (168, 98, -10), (62, 160, 10), (146, 156, -25), (108, 168, 0), (140, 56, 15), (36, 136, 30)):
            out.append(f'<g transform="rotate({a} {x} {y})">{st(f"M{x-5} {y} q5 4 10 0", 3, s)}<circle cx="{x}" cy="{y+4.5}" r="1.8" fill="{s}"/></g>')
        out += [f'<circle cx="{x}" cy="{y}" r="1.4" fill="{s}" opacity=".6"/>' for x, y in
                ((56, 64), (150, 76), (172, 124), (30, 112), (84, 172), (128, 174), (60, 140), (160, 140), (120, 48), (46, 82))]
        return "".join(out)
    if k == "onion":    # a few bold papery skin lines from root to tip
        return onion_lines(v["line"], 5)
    return ""

def base(v):
    p = v["key"] + "-"; sh = v["shape"]; k = v["key"]
    defs = (f'<clipPath id="{p}clip"><path d="{sh}"/></clipPath>'
            f'<mask id="{p}crescent" maskUnits="userSpaceOnUse" x="-20" y="-20" width="240" height="240"><path d="{sh}" fill="#fff"/><circle cx="{CX-12}" cy="{CY-16}" r="{R-2}" fill="#000"/></mask>')
    fill, shade_fill = v["body"], v["shade"]
    root_sticker = root = ""
    if k == "radish":   # bright pink-red top fading to a white tip
        defs += (f'<linearGradient id="{p}g" gradientUnits="userSpaceOnUse" x1="0" y1="118" x2="0" y2="168">'
                 f'<stop offset="0" stop-color="{v["body"]}"/><stop offset=".55" stop-color="#F59AB6"/><stop offset="1" stop-color="{v["tip"]}"/></linearGradient>'
                 f'<linearGradient id="{p}gs" gradientUnits="userSpaceOnUse" x1="0" y1="118" x2="0" y2="168">'
                 f'<stop offset="0" stop-color="{v["shade"]}"/><stop offset=".55" stop-color="#D97A9C"/><stop offset="1" stop-color="{v["tipshade"]}"/></linearGradient>')
        fill, shade_fill = f"url(#{p}g)", f"url(#{p}gs)"
        root_sticker = st(v["root"], W + 16, "#fff")
        root = st(v["root"], W + 4) + st(v["root"], 3.5, v["tip"])
    elif k == "onion":  # small root tuft under the base
        root_sticker = st(ONION_ROOT, W + 14, "#fff")
        root = st(ONION_ROOT, W + 1) + st(ONION_ROOT, 3.2, v["rootc"])
    shine = {"pea": f'<path d="M{CX-56} {CY-12} A58 58 0 0 1 {CX-32} {CY-48}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="{CX-18}" cy="{CY-57}" r="5" fill="#fff"/>'
                    f'<ellipse cx="{CX+44}" cy="{CY+40}" rx="7" ry="4" transform="rotate(-40 {CX+44} {CY+40})" fill="#fff" opacity=".55"/>',
             "tomato": f'<path d="M{CX-62} {CY-6} A64 64 0 0 1 {CX-44} {CY-40}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="{CX-30}" cy="{CY-50}" r="5" fill="#fff"/>',
             "radish": f'<path d="M{CX-60} {CY-16} A60 60 0 0 1 {CX-38} {CY-50}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="{CX-22}" cy="{CY-60}" r="5" fill="#fff"/>',
             "cabbage": f'<path d="M{CX-48} {CY-36} A58 58 0 0 1 {CX-26} {CY-56}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><circle cx="{CX-10}" cy="{CY-62}" r="4.5" fill="#fff"/>',
             "onion": f'<path d="M{CX-70} {CY+4} A72 72 0 0 1 {CX-58} {CY-30}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><circle cx="{CX-48}" cy="{CY-42}" r="4.5" fill="#fff"/>',
             "potato": f'<path d="M{CX-66} {CY-18} A64 64 0 0 1 {CX-46} {CY-46}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".85"/><circle cx="{CX-30}" cy="{CY-56}" r="4.5" fill="#fff" opacity=".85"/>',
             }.get(k, f'<path d="M{CX-58} {CY-14} A60 60 0 0 1 {CX-34} {CY-50}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="{CX-20}" cy="{CY-60}" r="5" fill="#fff"/>')
    return defs + f'''<g id="{p}base">
<g id="{p}ground-shadow"><ellipse cx="{CX}" cy="{v["foot"]+6}" rx="54" ry="7" fill="#000" opacity=".22"/></g>
<g id="{p}sticker" filter="url(#ds)"><path d="{sh}" fill="#fff" stroke="#fff" stroke-width="{W+14}" stroke-linejoin="round"/>{root_sticker}{top_layers(v["top"], True)}{v.get("front_sticker", "")}</g>
<g id="{p}top">{root}{top_layers([t for t in v["top"] if t[0]=="line"], False)}</g>
<g id="{p}body"><path d="{sh}" fill="{fill}"/></g>
<g id="{p}shade" clip-path="url(#{p}clip)">{extras(v)}<path d="{sh}" fill="{shade_fill}" opacity="{v.get("shade_op", 1)}" mask="url(#{p}crescent)"/></g>
<g id="{p}shine">{shine}</g>
<g id="{p}outline"><path d="{sh}" fill="none" stroke="{INK}" stroke-width="{W}" stroke-linejoin="round"/></g>
<g id="{p}top-front">{top_layers([t for t in v["top"] if t[0]!="line"], False)}{v.get("front", "")}</g>
</g>'''

# ---------- effect layers (acting): radial, centred on the body, ~1.6-2x its diameter ----------
def halo(d, w, col):   # thick-outline stroke: ink, then colour
    return st(d, w + 6, INK) + st(d, w, col)
def star_path(n, r_out, r_in, rot=0, jit=0.0, cx=CX, cy=CY):
    pts = []
    for i in range(2 * n):
        rr = (r_out if i % 2 == 0 else r_in) * (1 + (jit * math.sin(i * 2.3) if i % 2 == 0 else 0))
        pts.append("%.1f %.1f" % P(rot + i * 180 / n, rr, cx, cy))
    return "M" + " L".join(pts) + " Z"
def MINI_BERRY(x, y, s=1.0):
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({s})"><circle r="15" fill="#fff"/><circle r="11" fill="#2459EE" stroke="{INK}" stroke-width="3.5"/>'
            f'<path d="M0 -15 l2 4 4 -1 -2 4 2 3 -6 -1 -6 1 2 -3 -2 -4 4 1 Z" fill="#27306B" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/>'
            f'<circle cx="-4" cy="-3" r="2.6" fill="#fff"/></g>')
def MINI_FRUIT(x, y, s, fill, dark, leaf):
    top = (f'<path d="M0 -11 q6 -9 13 -6 q-3 8 -13 6 Z" fill="#5CC46A" stroke="{INK}" stroke-width="2.4" stroke-linejoin="round"/>' if leaf else
           f'<path d="M0 -15 l2 4 4 -1 -2 4 2 3 -6 -1 -6 1 2 -3 -2 -4 4 1 Z" fill="{dark}" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/>')
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({s})"><circle r="15" fill="#fff"/><circle r="11" fill="{fill}" stroke="{INK}" stroke-width="3.5"/>'
            f'{top}<circle cx="-4" cy="-3" r="2.6" fill="#fff"/></g>')
def SPARK(x, y, r=17):
    d = f"M{x} {y-r} L{x+r*.28:.1f} {y-r*.28:.1f} L{x+r} {y} L{x+r*.28:.1f} {y+r*.28:.1f} L{x} {y+r} L{x-r*.28:.1f} {y+r*.28:.1f} L{x-r} {y} L{x-r*.28:.1f} {y-r*.28:.1f} Z"
    return f'<path d="{d}" fill="#FFF3A6" stroke="{INK}" stroke-width="3.5" stroke-linejoin="round"/>'
def PLUSM(x, y, s=1.0, col="#FFD23F"):
    d = f"M{x-3.5*s:.1f} {y-11*s:.1f} h{7*s:.1f} v{7.5*s:.1f} h{7.5*s:.1f} v{7*s:.1f} h{-7.5*s:.1f} v{7.5*s:.1f} h{-7*s:.1f} v{-7.5*s:.1f} h{-7.5*s:.1f} v{-7*s:.1f} h{7.5*s:.1f} Z"
    return f'<path d="{d}" fill="{col}" stroke="{INK}" stroke-width="3.5" stroke-linejoin="round"/>'
def ARROWM(x, y, s=1.0, col="#5CC46A"):
    d = f"M{x-5*s:.1f} {y+12*s:.1f} V{y:.1f} H{x-11*s:.1f} L{x:.1f} {y-13*s:.1f} L{x+11*s:.1f} {y:.1f} H{x+5*s:.1f} V{y+12*s:.1f} Z"
    return f'<path d="{d}" fill="{col}" stroke="{INK}" stroke-width="3.5" stroke-linejoin="round"/>'

def effect_parts(key):
    """List of (part id, markup, css class, extra style). Order = paint order (all behind the body)."""
    if key == "radish":   # bomb: bold burst ring + chunky rays all round
        outer = f'<path d="{star_path(14, 128, 98, -90, .05)}" fill="#FF8A1F" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
        inner = f'<path d="{star_path(14, 112, 92, -90 + 180/14, .04)}" fill="#FFD23F"/><circle cx="{CX}" cy="{CY}" r="90" fill="#FFF3A6"/>'
        rays = "".join(halo("M%.1f %.1f L%.1f %.1f" % (*P(a, 130), *P(a, 140)), 12, "#FFD23F") for a in range(-90 + 180 // 14, 270, 360 // 14 * 2))
        bits = "".join(f'<circle cx="{P(a, 136)[0]:.1f}" cy="{P(a, 136)[1]:.1f}" r="4.5" fill="#FF8A1F" stroke="{INK}" stroke-width="3"/>' for a in range(-90 + 180 // 14 + 360 // 14, 270, 360 // 14 * 2))
        return [("boom", outer + inner, "fx-boom", ""), ("rays", rays + bits, "fx-rays", "")]
    if key == "cabbage":  # black hole: dark vortex disc + spiral arms converging from all round
        disc = (f'<circle cx="{CX}" cy="{CY}" r="128" fill="#7A3A9E" stroke="{INK}" stroke-width="5"/>'
                f'<circle cx="{CX}" cy="{CY}" r="110" fill="#5A2878"/><circle cx="{CX}" cy="{CY}" r="94" fill="#3A1850"/>')
        arms = []
        for i in range(6):
            a0 = i * 60 + 10
            pts = []
            for k in range(13):
                t = k / 12; r = 138 - 46 * t; a = a0 + t * 115
                pts.append("%.1f %.1f" % P(a, r))
            arms.append(halo("M" + " L".join(pts), 8, "#EBC8FA"))
        bits = []
        for a, r, col in ((40, 136, "#E8384F"), (145, 130, "#FFE45C"), (230, 136, "#97D957"), (320, 128, "#FF9430")):
            x, y = P(a, r); bits.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="{col}" stroke="{INK}" stroke-width="3"/><circle cx="{x-2:.1f}" cy="{y-2:.1f}" r="1.8" fill="#fff"/>')
        return [("disc", disc, "fx-disc", ""), ("arms", "".join(arms), "fx-arms", ""), ("bits", "".join(bits), "fx-bits", "")]
    if key == "pea":      # pop: long needle spikes punching straight out all round, alternating long / short
        spikes = []
        for i in range(16):
            a = -90 + 11.25 + i * 22.5; L, hw = (142, 12.5) if i % 2 == 0 else (114, 9.5)
            d = (f"M70 {-hw} Q{70 + (L - 70) * .45:.0f} {-hw * .42:.1f} {L} 0 Q{70 + (L - 70) * .45:.0f} {hw * .42:.1f} 70 {hw} Z")
            spikes.append(f'<path d="{d}" transform="translate({CX} {CY}) rotate({a})" fill="#FFF8D0" stroke="{INK}" stroke-width="3.5" stroke-linejoin="round"/>')
        return [("spikes", "".join(spikes), "fx-spikes", "")]
    if key == "tomato":   # magnet: two pairs of matching fruits slide together and snap, pull arcs at the sides
        arcs = []
        for a in (0, 180):
            for r, span, w in ((112, 20, 8), (134, 14, 7)):
                x0, y0 = P(a - span, r); x1, y1 = P(a + span, r)
                arcs.append(halo(f"M{x0:.1f} {y0:.1f} A{r} {r} 0 0 1 {x1:.1f} {y1:.1f}", w, "#FF7A93"))
        parts = [("arcs", "".join(arcs), "fx-arcs", "")]
        sc, off, travel = 1.7, 82, 56
        for n, (yy, fill, dark, leaf) in enumerate(((CY - 119, "#2459EE", "#27306B", False), (CY + 121, "#FFA02E", "#E0701A", True))):
            for side in (-1, 1):
                parts.append((f"pair{n}{'l' if side < 0 else 'r'}", MINI_FRUIT(CX + side * off, yy, sc, fill, dark, leaf), "fx-pull",
                              f"--dx:{-side * travel}px;--dy:0px"))
            parts.append((f"snap{n}", SPARK(CX, yy), "fx-snap", f"transform-origin:{CX}px {yy}px"))
        return parts
    if key == "potato":   # grow: expanding rings pulsing up and out, bold up arrows all round
        parts = []
        for i, r in enumerate((104, 124)):
            parts.append((f"ring{i}", halo(f"M{CX-r} {CY} A{r} {r} 0 1 0 {CX+r} {CY} A{r} {r} 0 1 0 {CX-r} {CY}", 7, "#7FD36B"), f"fx-grow fx-grow{i}", ""))
        marks = []
        for a in range(-90, 270, 60):
            x, y = P(a, 126)
            marks.append(ARROWM(x, y + 2, 1.8, "#8BF06A"))
        parts.append(("marks", "".join(marks), "fx-marks", ""))
        return parts
    if key == "onion":    # tidy: one sting ripple rolls out; the four little fruits it touches all pop at once
        FR_R, FR_S = 142, 1.9                     # fruits sit on the diagonals, clear of sprout, roots and frame
        ring = halo(f"M{CX-FR_R} {CY} A{FR_R} {FR_R} 0 1 0 {CX+FR_R} {CY} A{FR_R} {FR_R} 0 1 0 {CX-FR_R} {CY}", 7, "#E4F08E")
        parts = [("ring", ring, "fx-oring", "")]
        for n, a in enumerate((-135, -45, 45, 135)):
            x, y = P(a, FR_R)
            sty = f"transform-origin:{x:.1f}px {y:.1f}px"
            fruit = (MINI_FRUIT(x, y, FR_S, "#2459EE", "#27306B", False) if n % 2 == 0 else MINI_CHERRY(x, y, FR_S, flip=x < CX))   # stems lean outward
            dashes = "".join(halo("M%.1f %.1f L%.1f %.1f" % (*P(d, 30, x, y), *P(d, 37, x, y)), 4.5, "#FFF3A6") for d in range(-90, 270, 60))
            parts.append((f"fruit{n}", fruit, "fx-ofruit", sty))
            parts.append((f"burst{n}", dashes, "fx-oburst", sty))
        return parts
    return []

def MINI_CHERRY(x, y, s, flip=False):
    stick = st("M0 -10 C0 -16 3 -20 8 -22", 7, "#fff") + st("M0 -10 C0 -16 3 -20 8 -22", 5.5) + st("M0 -10 C0 -16 3 -20 8 -22", 2.5, "#9A5E3E")
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({s})"><g transform="scale({-1 if flip else 1} 1)">{stick}</g><circle r="15" fill="#fff"/><circle r="11" fill="#E8384F" stroke="{INK}" stroke-width="3.5"/>'
            f'<circle cx="-4" cy="-3" r="2.6" fill="#fff"/></g>')

# ---------- in-game data ----------
VBS = [-14, -22, 228, 232]          # tight frame: slots, cards
VBW = [-52, -46, 304, 304]          # wide frame: room for the effect at ~1.9x the body
EFFECT_R = 140                      # svg units from the body centre to the effect's outer edge
def spin_inline(key, face):
    """The cabbage's eye swirls (and its vortex mouth when acting), clipped, as spinning groups."""
    if key != "cabbage" or face == "idle":
        return ""
    speed = "fast" if face == "acting" else "slow"
    out = []
    for x, y, rx, ry in SPIN["cabbage"]:
        c = clip_ell(x, y, rx, ry)
        out.append(f'<g clip-path="url(#{c})"><g class="spin {speed}" style="transform-origin:{x}px {y}px">{SWIRL(x, y, "#A040C8")}</g></g>')
    if face == "acting":
        c = clip_ell(CX, VORTEX_Y, 12, 12)
        out.append(f'<g clip-path="url(#{c})"><g class="spin fast" style="transform-origin:{CX}px {VORTEX_Y}px">{SWIRL(CX, VORTEX_Y, "#D9A6F0", 3, .78)}</g></g>')
    return "".join(out)
shared = ['<filter id="ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#2A1A20" flood-opacity=".28"/></filter>']
veg = {}
for v in VEG:
    k = v["key"]
    b = base(v)
    cut = b.index(f'<g id="{k}-base">')
    shared.append(b[:cut])                                              # its clip and mask
    b = re.sub(r'<g id="[a-z]+-ground-shadow">.*?</g>\n', "", b[cut:])  # no ground shadow in the game
    faces = {face: f'<g id="face-{k}-{face}">{m}{spin_inline(k, face)}</g>'.replace("var(--cheek)", v["cheek"])
             for face, m in v["faces"]().items()}
    veg[k] = dict(base=b, faces=faces, foot=v["foot"], tint=v["tint"],
                  effect=[dict(id=pid, svg=m, cls=cls, style=sty) for pid, m, cls, sty in effect_parts(k)])
shared += list(CLIPS.values())
doc = dict(viewBox=VBS, wideViewBox=VBW, body=dict(cx=CX, cy=CY, r=R), effectRadius=EFFECT_R,
           shared="".join(shared), veg=veg)
json.dump(doc, open(OUT, "w"), separators=(",", ":"))
print(OUT, os.path.getsize(OUT))
