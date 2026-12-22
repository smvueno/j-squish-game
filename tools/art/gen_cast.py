"""Bold Sticker Pop cast: 11 fruits x 6 situations. Rebuild data/art/cast.json: python3 tools/art/gen_cast.py
(Copied from the approved cast generator of 2026-12-20. Art is unchanged; only the output differs:
the in-game JSON has the ground shadow left out and the cheek colour written into each face.)
Every fruit shares one 200-unit canvas: body circle C(100,106) r76. The kiwi (oval), the
lemon (pointed both ends) and the grape bunch are their own shapes inside that circle. Layers per fruit:
ground-shadow, sticker, top (decoration), body, shade (crescent + pattern), shine, outline.
Faces live in separate groups (face-<fruit>-<situation>) and are the only part that changes."""
import math
import random
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
OUT = os.environ.get("OUT") or os.path.join(ROOT, "data", "art", "cast.json")
CX, CY, R = 100, 106, 76
INK = "#3A1F2B"; W = 7
EL, ER, EY = CX - 25, CX + 25, 100
SITS = ["idle", "falling", "squished", "merge", "danger", "sleep"]
SIT_LABEL = dict(idle="Idle", falling="Falling", squished="Squished", merge="Merge!", danger="Danger", sleep="Sleeping")

# ---------- face primitives ----------
def st(d, w=6, c=INK):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def E(x, y=EY, rx=16, ry=20.5, gx=0):
    return (f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{INK}"/>'
            f'<circle cx="{x-5+gx}" cy="{y-7}" r="{rx*.37:.1f}" fill="#fff"/><circle cx="{x+6+gx}" cy="{y+8}" r="2.8" fill="#fff"/>')
def STAR_E(x, y=EY-2):
    cx, cy = x - 4, y - 6
    return (f'<ellipse cx="{x}" cy="{y}" rx="16" ry="20.5" fill="{INK}"/>'
            f'<path d="M{cx} {cy-10} Q{cx+1.6} {cy-1.6} {cx+10} {cy} Q{cx+1.6} {cy+1.6} {cx} {cy+10} Q{cx-1.6} {cy+1.6} {cx-10} {cy} Q{cx-1.6} {cy-1.6} {cx} {cy-10} Z" fill="#fff"/>'
            f'<circle cx="{x+6}" cy="{y+9}" r="3" fill="#fff"/>')
def EW(x, y=EY-2, rx=17, ry=21, px=0, py=0, pr=6.5):
    return (f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="#fff" stroke="{INK}" stroke-width="5"/>'
            f'<circle cx="{x+px}" cy="{y+py}" r="{pr}" fill="{INK}"/><circle cx="{x+px-2}" cy="{y+py-2.5}" r="2" fill="#fff"/>')
CLIPS = {}
def LID(x, y=EY, lvl=.45, tilt=0, rx=16, ry=20.5, gx=0):
    """Solid eye cut by an upper lid at lvl of its height (clip, so patterns behind stay intact).
    tilt>0 lowers the inner corner of the LEFT eye; pass mirrored values per eye."""
    ly = y - ry + 2 * ry * lvl
    cid = f"lid{x}_{y}_{lvl}_{tilt}_{rx}_{ry}".replace(".", "p").replace("-", "m")
    CLIPS[cid] = f'<clipPath id="{cid}"><rect x="{x-rx-8}" y="{ly}" width="{2*rx+16}" height="{2*ry+16}" transform="rotate({tilt} {x} {ly})"/></clipPath>'
    return (f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{INK}" clip-path="url(#{cid})"/>'
            f'<g transform="rotate({tilt} {x} {ly})">{st(f"M{x-rx-2} {ly+1} Q{x} {ly-3} {x+rx+2} {ly+1}", 5.5)}</g>'
            f'<circle cx="{x-5+gx}" cy="{ly+7}" r="4.4" fill="#fff"/>')
def UP(x, y=EY, w=14):   # happy closed eye ^
    return st(f"M{x-w} {y+6} Q{x} {y-14} {x+w} {y+6}", 7)
def DN(x, y=EY, w=15):   # sleeping closed eye
    return st(f"M{x-w} {y} Q{x} {y+16} {x+w} {y}", 7.5)
def CHV(x, y=EY, d=1):   # > (d=1) or < (d=-1)
    return st(f"M{x-13*d} {y-12} L{x+11*d} {y} L{x-13*d} {y+12}", 7)
def SPIRAL(x, y=EY):
    return (f'<ellipse cx="{x}" cy="{y}" rx="17" ry="20" fill="#fff" stroke="{INK}" stroke-width="5"/>'
            + st(f"M{x} {y} m-2 0 a3 3 0 1 1 5 2 a7 7 0 1 1 -11 -6 a11 11 0 1 1 18 10", 3.6))
def BROW(x1, y1, x2, y2, w=6.5):
    return st(f"M{x1} {y1} L{x2} {y2}", w)
def BROWC(x1, y1, xm, ym, x2, y2, w=6.5):
    return st(f"M{x1} {y1} Q{xm} {ym} {x2} {y2}", w)
def LASH(x, y, side):  # side=-1 left eye, +1 right eye
    ox = x + side * 14
    return st(f"M{ox} {y-14} l{side*9} -7 M{ox+side*3} {y-6} l{side*11} -2", 4.5)
def BLUSH(op=1, y=128, rx=12, ry=7.5):
    return (f'<g opacity="{op}"><ellipse cx="{CX-47}" cy="{y}" rx="{rx}" ry="{ry}" style="fill:var(--cheek)"/>'
            f'<ellipse cx="{CX+47}" cy="{y}" rx="{rx}" ry="{ry}" style="fill:var(--cheek)"/></g>')
def HATCH(y=128):
    return "".join(st(f"M{x} {y+5} l6 -10", 3, "#E0475F") for x in (CX-55, CX-47, CX-39, CX+39, CX+47, CX+55))
def SWEAT(x=CX+52, y=62, s=1.0):
    return (f'<path transform="translate({x} {y}) scale({s})" d="M0 0 Q10 16 0 24 Q-10 16 0 0 Z" fill="#7FD3FF" stroke="{INK}" stroke-width="3.5" stroke-linejoin="round"/>'
            f'<circle cx="{x-2*s}" cy="{y+16*s}" r="{2.2*s}" fill="#fff"/>')
def GLOOM():
    return (f'<rect x="20" y="28" width="160" height="70" fill="url(#gloom)" clip-path="url(#bodyclip)"/>'
            + "".join(st(f"M{x} {y} v{h}", 9, "#fff") + st(f"M{x} {y} v{h}", 5, "#3E4BC9") for x, y, h in ((CX-14, 44, 14), (CX, 40, 18), (CX+14, 44, 14))))
def ZZ():
    def z(x, y, s, w):
        d = f"M{x} {y} h{s} l{-s} {s*1.1:.1f} h{s}"
        return st(d, w + 5, "#fff") + st(d, w)
    return z(CX+26, 46, 20, 6) + z(CX+52, 26, 12, 4.5)
def ANGER(x=CX+44, y=58, s=1.0):
    p = lambda a, b, c, d: f"M{x+a*s} {y+b*s} Q{x+c*s} {y+c*s*0+d*s} {x+c*s} {y+d*s}"
    d = (f"M{x-12*s} {y-4*s} Q{x-4*s} {y-4*s} {x-4*s} {y-12*s} M{x+4*s} {y-12*s} Q{x+4*s} {y-4*s} {x+12*s} {y-4*s} "
         f"M{x+12*s} {y+4*s} Q{x+4*s} {y+4*s} {x+4*s} {y+12*s} M{x-4*s} {y+12*s} Q{x-4*s} {y+4*s} {x-12*s} {y+4*s}")
    return st(d, 9, "#fff") + st(d, 5, "#E8323F")
def SPARK(x, y, s=1.0):
    d = f"M{x} {y-11*s} Q{x+2*s} {y-2*s} {x+11*s} {y} Q{x+2*s} {y+2*s} {x} {y+11*s} Q{x-2*s} {y+2*s} {x-11*s} {y} Q{x-2*s} {y-2*s} {x} {y-11*s} Z"
    return f'<path d="{d}" fill="#FFD23F" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
def NOTE(x, y, s=1.0):
    return (f'<g transform="translate({x} {y}) scale({s})"><path d="M0 0 V-20 L12 -24 V-6" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round"/>'
            f'<path d="M0 0 V-20 L12 -24 V-6" fill="none" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>'
            f'<ellipse cx="-4" cy="0" rx="6" ry="4.5" fill="{INK}" stroke="#fff" stroke-width="2"/><ellipse cx="8" cy="-6" rx="6" ry="4.5" fill="{INK}" stroke="#fff" stroke-width="2"/></g>')
def TEARS():
    return "".join(f'<path d="M{x} 112 Q{x+d*3} 130 {x+d*1} 146" fill="none" stroke="#7FD3FF" stroke-width="7" stroke-linecap="round"/>' for x, d in ((EL, -1), (ER, 1)))
def BUBBLE(x=CX+22, y=128, r=11):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="#BDEBFF" fill-opacity=".85" stroke="{INK}" stroke-width="3"/><circle cx="{x-r*.35}" cy="{y-r*.35}" r="{r*.25}" fill="#fff"/>'

# ---------- mouths ----------
TONGUE = "#FF7E95"
def M_SMILE(y=126, w=9, d=8):
    return st(f"M{CX-w} {y} Q{CX} {y+d} {CX+w} {y}", 6)
def M_D(y=124, w=12, h=16, tongue=True, dx=0):
    x = CX + dx
    s = f'<path d="M{x-w} {y} Q{x} {y+1} {x+w} {y} Q{x+w*.9} {y+h} {x} {y+h} Q{x-w*.9} {y+h} {x-w} {y} Z" fill="{INK}"/>'
    if tongue:
        s += f'<path d="M{x-w*.5} {y+h-3} Q{x} {y+h-10} {x+w*.5} {y+h-3} Q{x} {y+h+.5} {x-w*.5} {y+h-3} Z" fill="{TONGUE}"/>'
    return s
def M_GRIN(y=120, w=21, h=22, teeth=True):
    s = f'<path d="M{CX-w} {y} Q{CX} {y+4} {CX+w} {y} Q{CX+w*.85} {y+h} {CX} {y+h} Q{CX-w*.85} {y+h} {CX-w} {y} Z" fill="{INK}"/>'
    if teeth:
        s += f'<path d="M{CX-w+4} {y+2.5} Q{CX} {y+6} {CX+w-4} {y+2.5} L{CX+w-6} {y+8} Q{CX} {y+11} {CX-w+6} {y+8} Z" fill="#fff"/>'
    s += f'<path d="M{CX-w*.45} {y+h-3} Q{CX} {y+h-11} {CX+w*.45} {y+h-3} Q{CX} {y+h+.5} {CX-w*.45} {y+h-3} Z" fill="{TONGUE}"/>'
    return s
def M_O(y=137, rx=8, ry=10):
    return f'<ellipse cx="{CX}" cy="{y}" rx="{rx}" ry="{ry}" fill="{INK}"/>'
def M_FROWN(y=136, w=11, d=8):
    return st(f"M{CX-w} {y} Q{CX} {y-d} {CX+w} {y}", 6)
def M_FLAT(y=132, w=11, tilt=0):
    return st(f"M{CX-w} {y+tilt} L{CX+w} {y-tilt}", 6)
def M_SMIRK(y=130):
    return st(f"M{CX-12} {y} Q{CX+2} {y+6} {CX+15} {y-7}", 6)
def M_WAVY(y=134, w=16):
    return st(f"M{CX-w} {y+2} Q{CX-w*.6} {y-6} {CX-w*.3} {y} Q{CX} {y+6} {CX+w*.3} {y} Q{CX+w*.6} {y-6} {CX+w} {y+2}", 5.5)
def M_TEETH(y=121, w=17, h=16):
    return (f'<rect x="{CX-w}" y="{y}" width="{2*w}" height="{h}" rx="6" fill="#fff" stroke="{INK}" stroke-width="5"/>'
            + st(f"M{CX-w*.45} {y+1} V{y+h-1} M{CX} {y+1} V{y+h-1} M{CX+w*.45} {y+1} V{y+h-1}", 3))
def M_GRIMACE(y=122, w=20, h=18):
    """Danger mouth: wide open, chattering teeth zigzag."""
    return (f'<rect x="{CX-w}" y="{y}" width="{2*w}" height="{h}" rx="8" fill="#fff" stroke="{INK}" stroke-width="5"/>'
            + st(f"M{CX-w+3} {y+h/2} l5 -5 l5 5 l5 -5 l5 5 l5 -5 l5 5 l5 -5 l4 4", 3.4))
def M_TONGUE_OUT(y=126, side=0):
    return (st(f"M{CX-12} {y} Q{CX} {y+8} {CX+12} {y}", 6)
            + f'<path d="M{CX-5+side} {y+3} Q{CX-6+side} {y+17} {CX+1+side} {y+17} Q{CX+8+side} {y+17} {CX+7+side} {y+3}" fill="{TONGUE}" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>'
            + st(f"M{CX+1+side} {y+5} V{y+11}", 2.5, "#D9506B"))
def M_SIDE_GRIN(y=124):
    return (f'<path d="M{CX-12} {y+4} Q{CX+6} {y+6} {CX+20} {y-6} Q{CX+20} {y+14} {CX+4} {y+16} Q{CX-8} {y+15} {CX-12} {y+4} Z" fill="{INK}"/>'
            f'<path d="M{CX-8} {y+5} Q{CX+6} {y+7} {CX+17} {y-2} L{CX+16} {y+3} Q{CX+5} {y+11} {CX-7} {y+9} Z" fill="#fff"/>')
def M_SMALL(y=132):
    return st(f"M{CX-5} {y} Q{CX} {y+4} {CX+5} {y}", 5)

# ---------- the cast ----------
# danger convention for everyone except Coconut: gloom (blue wash + lines) + sweat drop + grimace.
# falling convention: no blue, raised brows, round/open mouth.
# sleep convention: thick closed eyes + big outlined Z.
def faces_blueberry():
    return dict(
      idle=LID(EL, lvl=.38, tilt=6) + E(ER) + BROW(EL-14, 74, EL+10, 80) + BROWC(ER-12, 70, ER, 60, ER+14, 64) + M_GRIN(y=121, w=20, h=19) + BLUSH(.9),
      falling=EW(EL, px=4, py=-3) + EW(ER, px=4, py=-3) + BROWC(EL-14, 70, EL, 60, EL+12, 66) + BROWC(ER-12, 66, ER, 60, ER+14, 70) + M_GRIN(y=124, w=17, h=20),
      squished=CHV(EL) + CHV(ER, d=-1) + M_GRIN(y=120, w=21, h=20) + BLUSH(),
      merge=UP(EL) + UP(ER) + M_GRIN(y=119, w=23, h=25) + SPARK(CX+60, 60) + SPARK(CX-62, 68, .7) + BLUSH(),
      danger=GLOOM() + EW(EL, px=-6, py=2, pr=5) + EW(ER, px=-6, py=2, pr=5) + BROW(EL-13, 76, EL+10, 68) + BROW(ER-10, 68, ER+13, 76) + M_GRIMACE() + SWEAT(),
      sleep=DN(EL) + DN(ER) + M_SMIRK(y=130) + ZZ() + BLUSH(.8),
    )
def faces_cherry():
    return dict(
      idle=E(EL) + UP(ER, y=EY+2) + BROW(ER-10, 74, ER+12, 70) + M_TONGUE_OUT(side=4) + BLUSH(),
      falling=EW(EL) + EW(ER) + BROWC(EL-14, 70, EL, 60, EL+12, 66) + BROWC(ER-12, 66, ER, 60, ER+14, 70) + M_D(y=122, w=13, h=20) ,
      squished=CHV(EL) + CHV(ER, d=-1) + M_TONGUE_OUT(y=124, side=-6) + BLUSH(),
      merge=LID(EL, lvl=.5, tilt=4) + LID(ER, lvl=.5, tilt=-4) + BROW(EL-12, 74, EL+10, 76) + BROWC(ER-10, 70, ER, 62, ER+13, 66) + M_SMIRK() + SPARK(CX+58, 62) + BLUSH(.8),
      danger=GLOOM() + EW(EL, py=-8, pr=5.5) + EW(ER, py=-8, pr=5.5) + BROW(EL-13, 76, EL+10, 68) + BROW(ER-10, 68, ER+13, 76) + M_GRIMACE() + SWEAT(),
      sleep=DN(EL) + DN(ER) + M_TONGUE_OUT(y=128, side=3) + ZZ(),
    )
def faces_grape():
    return dict(
      idle=EW(EL, px=7, py=4, pr=7.5) + EW(ER, px=7, py=4, pr=7.5) + BROW(EL-12, 70, EL+10, 64) + BROW(ER-10, 64, ER+12, 70) + M_WAVY(y=136, w=9) + BLUSH(1, y=127, rx=14, ry=9) + HATCH(126),
      falling=EW(EL, pr=5) + EW(ER, pr=5) + BROWC(EL-14, 70, EL, 60, EL+12, 66) + BROWC(ER-12, 66, ER, 60, ER+14, 70) + M_O(y=136, rx=6, ry=8) + BLUSH(.8, y=127, rx=14, ry=9),
      squished=CHV(EL) + CHV(ER, d=-1) + M_WAVY(y=134, w=10) + BLUSH(1, y=127, rx=16, ry=10) + HATCH(126) + SWEAT(CX+56, 66, .7),
      merge=UP(EL) + UP(ER) + M_SMILE(y=128, w=8, d=7) + BLUSH(1, y=127, rx=15, ry=9) + HATCH(126) + SPARK(CX+60, 62, .8),
      danger=GLOOM() + EW(EL, px=0, py=2, pr=6) + EW(ER, px=0, py=2, pr=6) + BROW(EL-13, 76, EL+10, 68) + BROW(ER-10, 68, ER+13, 76) + TEARS() + M_GRIMACE(w=15) + SWEAT(),
      sleep=DN(EL) + DN(ER) + M_SMALL() + BLUSH(1, y=125, rx=14, ry=9) + ZZ(),
    )
def faces_lemon():
    return dict(
      idle=LID(EL, lvl=.42, tilt=10) + LID(ER, lvl=.3, tilt=-4) + BROW(EL-14, 72, EL+12, 82, 8) + BROWC(ER-12, 72, ER, 60, ER+14, 66, 8) + M_FROWN(),
      falling=EW(EL, pr=5.5) + EW(ER, pr=5.5) + BROW(EL-14, 70, EL+12, 80, 8) + BROW(ER-12, 80, ER+14, 70, 8) + M_O(y=138, rx=7, ry=7),
      squished=CHV(EL) + CHV(ER, d=-1) + BROW(EL-14, 72, EL+12, 82, 8) + BROW(ER-12, 82, ER+14, 72, 8) + M_TEETH() + ANGER(),
      merge=LID(EL, lvl=.5, tilt=6) + LID(ER, lvl=.5, tilt=-6) + BROW(EL-14, 76, EL+12, 80, 8) + BROWC(ER-12, 72, ER, 62, ER+14, 68, 8) + M_FLAT(y=132, w=8, tilt=-2) + SPARK(CX+60, 64, .6),
      danger=GLOOM() + EW(EL, py=-7, pr=5) + EW(ER, py=-7, pr=5) + BROW(EL-14, 70, EL+12, 80, 8) + BROW(ER-12, 80, ER+14, 70, 8) + M_GRIMACE() + SWEAT(),
      sleep=DN(EL) + DN(ER) + BROW(EL-14, 80, EL+12, 86, 7) + BROW(ER-12, 86, ER+14, 80, 7) + M_FROWN(y=134, w=8, d=6) + ZZ(),
    )
def faces_kiwi():
    faces = dict(
      idle=LID(EL, lvl=.55, tilt=-10) + LID(ER, lvl=.55, tilt=10) + BROWC(EL-12, 70, EL, 64, EL+11, 70, 5) + BROWC(ER-11, 70, ER, 64, ER+12, 70, 5) + M_O(y=134, rx=6, ry=7) + BLUSH(.9),
      falling=LID(EL, lvl=.3, tilt=-8) + LID(ER, lvl=.3, tilt=8) + BROWC(EL-14, 70, EL, 62, EL+12, 66) + BROWC(ER-12, 66, ER, 62, ER+14, 70) + M_O(y=136, rx=6, ry=8),
      squished=CHV(EL) + CHV(ER, d=-1) + M_WAVY(y=134, w=12) + BLUSH(.8),
      merge=LID(EL, lvl=.5, tilt=-10) + LID(ER, lvl=.5, tilt=10) + M_D(y=124, w=11, h=14) + SPARK(CX+58, 62, .7) + BLUSH(),
      danger=GLOOM() + EW(EL, py=4, pr=5) + EW(ER, py=4, pr=5) + BROW(EL-13, 76, EL+10, 68) + BROW(ER-10, 68, ER+13, 76) + M_GRIMACE(w=16) + SWEAT(),
      sleep=DN(EL) + DN(ER) + M_O(y=130, rx=5, ry=5) + BUBBLE(CX+24, 134, 13) + ZZ(),
    )
    # a little smaller than on a round fruit, so it sits inside the oval
    fit = f"translate({CX} 110) scale(.92) translate({-CX} -110)"
    return {sit: f'<g transform="{fit}">{body.replace("url(#bodyclip)", "url(#kiwiclip)")}</g>' for sit, body in faces.items()}
def faces_orange():
    return dict(
      idle=E(EL) + E(ER) + BROWC(EL-12, 72, EL, 64, EL+12, 70) + BROWC(ER-12, 70, ER, 64, ER+12, 72) + M_GRIN(y=119, w=24, h=24) + BLUSH(),
      falling=EW(EL) + EW(ER) + BROWC(EL-14, 70, EL, 58, EL+12, 64) + BROWC(ER-12, 64, ER, 58, ER+14, 70) + M_GRIN(y=121, w=22, h=22, teeth=False),
      squished=CHV(EL) + CHV(ER, d=-1) + M_GRIN(y=120, w=22, h=20) + BLUSH(),
      merge=STAR_E(EL) + STAR_E(ER) + M_GRIN(y=118, w=26, h=27) + SPARK(CX+60, 58) + SPARK(CX-60, 60, .8) + BLUSH(),
      danger=GLOOM() + E(EL, rx=13, ry=17) + E(ER, rx=13, ry=17) + BROW(EL-13, 76, EL+10, 68) + BROW(ER-10, 68, ER+13, 76) + M_GRIMACE(w=22) + SWEAT(),
      sleep=DN(EL) + DN(ER) + M_SMILE(y=126, w=12, d=10) + ZZ() + BLUSH(.8),
    )
def faces_apple():
    return dict(
      idle=LID(EL, lvl=.4, tilt=4) + E(ER) + BROW(EL-12, 74, EL+10, 76) + BROWC(ER-12, 68, ER, 56, ER+14, 62) + M_SMIRK() + SPARK(CX+60, 60, .8),
      falling=EW(EL) + EW(ER) + BROWC(EL-14, 70, EL, 60, EL+12, 66) + BROWC(ER-12, 66, ER, 60, ER+14, 70) + M_O(y=136, rx=7, ry=9),
      squished=CHV(EL) + CHV(ER, d=-1) + M_TEETH() + BLUSH(.6),
      merge=UP(EL) + UP(ER) + BROWC(ER-10, 70, ER, 62, ER+13, 66) + M_SIDE_GRIN() + SPARK(CX+60, 60) + SPARK(CX-60, 62, .8) + SPARK(CX+44, 36, .6),
      danger=GLOOM() + EW(EL, px=4, py=-4, pr=5.5) + EW(ER, px=4, py=-4, pr=5.5) + BROW(EL-13, 76, EL+10, 68) + BROW(ER-10, 68, ER+13, 76) + M_GRIMACE() + SWEAT(),
      sleep=DN(EL) + DN(ER) + M_SMIRK(y=130) + ZZ(),
    )
def faces_peach():
    lashes = LASH(EL, EY, -1) + LASH(ER, EY, 1)
    return dict(
      idle=E(EL, rx=17, ry=21.5) + E(ER, rx=17, ry=21.5) + lashes + M_D(y=125, w=9, h=12) + BLUSH(),
      falling=EW(EL, rx=18, ry=23, pr=5) + EW(ER, rx=18, ry=23, pr=5) + LASH(EL, EY-4, -1) + LASH(ER, EY-4, 1) + BROWC(EL-14, 68, EL, 56, EL+12, 62) + BROWC(ER-12, 62, ER, 56, ER+14, 68) + M_O(y=138, rx=10, ry=12),
      squished=CHV(EL) + CHV(ER, d=-1) + TEARS() + M_D(y=122, w=15, h=20) + BLUSH(),
      merge=STAR_E(EL) + STAR_E(ER) + lashes + M_GRIN(y=120, w=20, h=22, teeth=False) + SPARK(CX+60, 60) + BLUSH(),
      danger=GLOOM() + SPIRAL(EL) + SPIRAL(ER) + M_WAVY(y=134, w=16) + SWEAT() + SWEAT(CX-60, 76, .7),
      sleep=DN(EL) + DN(ER) + st(f"M{EL-15} {EY} l-8 3 M{ER+15} {EY} l8 3", 4.5) + M_SMALL() + BLUSH(.8) + ZZ(),
    )
def faces_coconut():
    # never scared: danger = annoyed (anger mark + sweat), no gloom
    return dict(
      idle=LID(EL, lvl=.45, tilt=8) + LID(ER, lvl=.45, tilt=-8) + BROW(EL-15, 74, EL+12, 82, 9) + BROW(ER-12, 82, ER+15, 74, 9) + M_FLAT(y=132, w=12),
      falling=LID(EL, lvl=.35, tilt=4) + LID(ER, lvl=.35, tilt=-4) + BROW(EL-15, 74, EL+12, 80, 9) + BROWC(ER-12, 72, ER, 62, ER+15, 66, 9) + M_FLAT(y=132, w=9, tilt=-3),
      squished=CHV(EL) + CHV(ER, d=-1) + BROW(EL-15, 72, EL+12, 82, 9) + BROW(ER-12, 82, ER+15, 72, 9) + M_TEETH(w=19),
      merge=LID(EL, lvl=.45, tilt=6) + LID(ER, lvl=.45, tilt=-6) + BROW(EL-15, 76, EL+12, 82, 9) + BROW(ER-12, 82, ER+15, 76, 9) + M_SMIRK(y=131) + SPARK(CX+60, 62, .6),
      danger=LID(EL, lvl=.4, tilt=12) + LID(ER, lvl=.4, tilt=-12) + BROW(EL-15, 70, EL+12, 84, 9) + BROW(ER-12, 84, ER+15, 70, 9) + M_TEETH(w=19) + ANGER(CX+48, 54, 1.25) + SWEAT(CX-64, 64),
      sleep=DN(EL) + DN(ER) + BROW(EL-15, 80, EL+12, 84, 8) + BROW(ER-12, 84, ER+15, 80, 8) + M_FLAT(y=132, w=9) + ZZ(),
    )
def faces_pineapple():
    return dict(
      idle=LID(EL, lvl=.55, tilt=-4) + LID(ER, lvl=.55, tilt=-4) + BROW(EL-12, 74, EL+10, 72) + BROW(ER-10, 70, ER+13, 66) + M_SIDE_GRIN(),
      falling=EW(EL) + EW(ER) + BROWC(EL-14, 70, EL, 60, EL+12, 66) + BROWC(ER-12, 66, ER, 60, ER+14, 70) + M_D(y=122, w=14, h=20) + NOTE(CX+58, 74, .8),
      squished=CHV(EL) + CHV(ER, d=-1) + M_SIDE_GRIN(y=122),
      merge=LID(EL, lvl=.55, tilt=-4) + LID(ER, lvl=.55, tilt=-4) + BROW(ER-10, 68, ER+13, 62) + M_GRIN(y=120, w=21, h=21) + NOTE(CX+58, 74) + NOTE(CX-56, 60, .7),
      danger=GLOOM() + EW(EL, py=-8, pr=5) + EW(ER, py=-8, pr=5) + BROW(EL-13, 76, EL+10, 68) + BROW(ER-10, 68, ER+13, 76) + M_GRIMACE() + SWEAT(),
      sleep=DN(EL) + DN(ER) + M_SMIRK(y=130) + ZZ(),
    )
def faces_watermelon():
    return dict(
      idle=UP(EL, y=EY+2, w=15) + UP(ER, y=EY+2, w=15) + BROWC(EL-13, 76, EL, 70, EL+12, 74, 5) + BROWC(ER-12, 74, ER, 70, ER+13, 76, 5) + M_D(y=122, w=14, h=15) + BLUSH(1, y=126, rx=13, ry=8),
      falling=EW(EL) + EW(ER) + BROWC(EL-14, 70, EL, 60, EL+12, 66) + BROWC(ER-12, 66, ER, 60, ER+14, 70) + M_O(y=136, rx=7, ry=8) + BLUSH(.7),
      squished=CHV(EL) + CHV(ER, d=-1) + BROW(EL-12, 74, EL+10, 70) + BROW(ER-10, 70, ER+12, 74) + M_WAVY(y=134, w=12) + BLUSH() + SWEAT(CX+56, 66, .7),
      merge=UP(EL) + UP(ER) + M_GRIN(y=119, w=24, h=25, teeth=False) + SPARK(CX+60, 58) + SPARK(CX-60, 60) + SPARK(CX+44, 34, .6) + BLUSH(),
      danger=GLOOM() + EW(EL, py=3, pr=5.5) + EW(ER, py=3, pr=5.5) + BROW(EL-13, 76, EL+10, 68) + BROW(ER-10, 68, ER+13, 76) + M_GRIMACE(w=17) + SWEAT(),
      sleep=DN(EL) + DN(ER) + M_SMILE(y=126, w=10, d=8) + BLUSH(.8) + ZZ(),
    )

# ---------- bodies ----------
# top decoration items: ("fill", d, colour) | ("line", d, colour, width) | ("detail", d)
LEAF_G = "#5CC46A"
# The lemon's outline: a nearly round, mirror-even body with two small soft tips, gently tilted.
# a/b: half-axes of the body; fruits collide as circles, so b stays at 92% of R or more.
# nip: how far the pointed end stands out; bud: the same for the stem end; lean: the leaf's turn
LEMON = dict(a=72.5, b=70, nip=10.5, bud=3, leaf=.85, tilt=-18, lean=-6)
KIWI = dict(rx=70, ry=R, tilt=-22)
# The two smallest fruits must be named at about 28 to 50 px, so each carries a few big signs.
CALYX, STEM = "#27306B", "#8A5A3C"

def calyx(y, rx, ry):
    """The blueberry's five-point star seen a little from above, with its dark hollow."""
    pts = []
    for i in range(10):
        a, k = math.radians(36 * i - 90), 1 if i % 2 == 0 else .48
        pts.append(f"{CX + rx*k*math.cos(a):.1f} {y + ry*k*math.sin(a):.1f}")
    hx, hy = rx * .25, ry * .25
    return [("fill", "M" + " L".join(pts) + " Z", CALYX),
            ("fill", f"M{CX-hx} {y} a{hx} {hy} 0 1 0 {2*hx} 0 a{hx} {hy} 0 1 0 {-2*hx} 0 Z", "#121634")]

BLUEBERRY = dict(body="#2459EE", shade="#173CB4", pattern="frost", matte=True,
    top=[("fill", "M112 38 C118 14 142 6 164 14 C156 36 134 46 112 38 Z", LEAF_G), ("detail", "M118 35 C130 25 142 20 154 18")]
        + calyx(39, 40, 22))

def vine_leaf(x, y, k):
    """A jagged vine leaf growing up and to the left from (x, y), k times full size."""
    at = lambda dx, dy: f"{x + dx*k:.1f} {y + dy*k:.1f}"
    tips = [(0, 0), (-18, 5), (-22, -5), (-42, -6), (-32, -16), (-38, -29), (-19, -24), (-12, -36), (-4, -19)]
    return [("fill", "M" + " L".join(at(*t) for t in tips) + " Z", LEAF_G), ("detail", f"M{at(-3, -3)} L{at(-27, -17)}")]

PHI = (1 + math.sqrt(5)) / 2

def vine(x, y, r, start, turns, leaf):
    """One golden spiral from stem to tip: from (x, y), at angle start and distance r from its centre,
    it winds in clockwise, and every quarter turn the radius shrinks by the golden ratio.
    leaf: the foot of its leaf, joined to the stem by a short stalk."""
    k = math.log(PHI) / (math.pi / 2)
    a0 = math.radians(start)
    cx, cy = x - r * math.cos(a0), y - r * math.sin(a0)
    def at(t):
        a, q = a0 + t, r * math.exp(-k * t)
        return cx + q*math.cos(a), cy + q*math.sin(a), q*(-k*math.cos(a) - math.sin(a)), q*(-k*math.sin(a) + math.cos(a))
    n = round(turns * 24); h = turns * 2 * math.pi / n
    d = f"M{x} {y}"
    for i in range(n):   # a smooth curve every 15 degrees, tangents taken from the spiral itself
        (ax, ay, ux, uy), (bx, by, vx, vy) = at(i * h), at((i + 1) * h)
        d += f" C{ax+ux*h/3:.2f} {ay+uy*h/3:.2f} {bx-vx*h/3:.2f} {by-vy*h/3:.2f} {bx:.2f} {by:.2f}"
    sx, sy, *_ = at(.58)
    return [("line", f"M{leaf[0]} {leaf[1]} Q{sx-5:.2f} {leaf[1]} {sx:.2f} {sy:.2f} {d}", "#7ED957", 4.5)]

# Grapes are slightly oval: half-axes per unit of size, 9% taller than wide.
OVAL_X, OVAL_Y = .96, 1.046

def bunch(body, mid, shade, bloom):
    """A big front grape with the face and a few (x, y, size) behind it, in paint order."""
    return dict(body=body, mid=mid, shade=shade, bloom=bloom, front=(88, 120, 56),
                back=[(48, 101, 24), (71, 66, 29), (118, 62, 31), (148, 102, 29), (126, 146, 31)],
                top=vine(104, 50, 45, 136, 1.5, (86, 19)) + vine_leaf(89, 20, .75))

GRAPE = bunch("#924C88", "#7F3C75", "#602A58", "#D6A2D0")
FRONT = GRAPE["front"]
# the bunch's face, sized to its front grape; the shift puts the middle of the drawn face (brows to mouth) on its centre
FACE_S = FRONT[2] / 68
FACE_X, FACE_Y = FRONT[0], FRONT[1] + 9

def edge(*bumps):
    """A body outline that is the circle with a few soft bumps (+) and dips (-): (degrees clockwise
    from the top, height, width in degrees). Fruits collide as circles, so its reach stays at 92% of R or more."""
    pts = []
    for i in range(120):
        r = R + sum(h * math.exp(-(((3*i - a + 180) % 360 - 180) / w) ** 2) for a, h, w in bumps)
        pts.append((r * math.sin(math.radians(3*i)), -r * math.cos(math.radians(3*i))))
    for i in range(72):
        c, q = math.cos(math.radians(5*i)), math.sin(math.radians(5*i))
        assert max(x*c + y*q for x, y in pts) >= .92 * R, "this outline leaves a gap in its circle"
    return "M" + " L".join(f"{CX+x:.1f} {CY+y:.1f}" for x, y in pts) + " Z"

# the classic round yellow-orange peach with a red cheek
PEACH = dict(body="#F4B78C", shade="#F0806C", blush="#F0405C", crease="#A92B42",
             edge=edge((0, -8, 11), (-32, 1.5, 22), (32, 2.5, 22)),
             seam="M100 40 C130 40 153 70 150 110 C147 142 126 168 101 186")
APPLE = dict(body="#52B847", shade="#2C8236", hollow="#1B5C2A", patch="#A6E25C", dots="#DDF7A6", depth=((.4, 0), (1, .6)))
APPLE_EDGE = edge((0, -13, 13), (-38, 4, 24), (38, 4, 24), (-115, -3, 30), (115, -3, 30), (-157, 3, 16), (157, 3, 16), (180, -6, 9))
# The coconut is a smooth ball: its fibres lie inside the outline (the kiwi is the fuzzy one).
# long: fibre lengths to try, in degrees round the ball; wide: stroke width; gap: least clear space between fibres
COCONUT = dict(long=(22, 16, 11), wide=3.2, gap=5)

FRUITS = [
 dict(key="blueberry", name="Blueberry", trait="The troublemaker", cheek="#FF9CC2", d=17, faces=faces_blueberry, **BLUEBERRY),
 dict(key="cherry", name="Cherry", trait="The joker", body="#F51D30", shade="#C10023", cheek="#FFA3B3", d=22, faces=faces_cherry,
      top=[("line", "M98 34 C97 20 104 6 118 -2", "#9A5E3E", 4), ("fill", "M112 6 C124 -8 146 -8 158 2 C146 16 126 18 112 6 Z", LEAF_G), ("detail", "M116 6 C128 1 140 0 152 2")]),
 dict(key="grape", name="Grape", trait="The shy one", cheek="#FF8FC0", d=28, faces=faces_grape, **GRAPE),
 dict(key="lemon", name="Lemon", trait="The grump", body="#FFFA40", shade="#F3D500", cheek="#FFA27A", d=34, faces=faces_lemon,
      top=[], pattern="pores", lemon=LEMON),
 dict(key="kiwi", name="Kiwi", trait="The sleepy one", body="#658032", shade="#49581F", cheek="#FF8A70", d=40, faces=faces_kiwi,
      top=[], oval=KIWI),
 dict(key="orange", name="Orange", trait="The optimist", body="#FB8210", shade="#E25E00", cheek="#FF6464", d=47, faces=faces_orange,
      top=[("fill", "M92 32 L100 22 L108 32 Z", "#4E9E4E"), ("fill", "M104 26 C110 8 132 4 146 12 C138 28 118 32 104 26 Z", LEAF_G), ("detail", "M108 24 C118 17 130 13 141 12")], pattern="pores"),
 dict(key="apple", name="Apple", trait="The show-off", cheek="#FF8A8A", d=54, faces=faces_apple, pattern="apple", edge=APPLE_EDGE, **APPLE,
      top=[("fill", "M96 52 C97 36 94 22 86 10 L98 5 C105 18 107 36 105 52 Q100 55 96 52 Z", "#8A5236"), ("fill", "M106 28 C112 8 136 2 154 10 C144 28 122 36 106 28 Z", "#4CAF58"), ("detail", "M111 26 C122 19 134 14 146 12")]),
 dict(key="peach", name="Peach", trait="The drama queen", cheek="#FF6F8B", d=62, faces=faces_peach, pattern="peach", matte=True, **PEACH,
      behind=True, top=[("line", "M99 40 C99 28 101 22 105 17", "#9A5E3E", 4), ("fill", "M104 26 C114 10 136 8 150 16 C140 32 120 36 104 26 Z", LEAF_G), ("detail", "M108 25 C120 20 132 17 145 17")]),
 dict(key="coconut", name="Coconut", trait="The tough guy", body="#84410A", shade="#622A02", cheek="#E8806A", d=70, faces=faces_coconut,
      matte=True, top=[], pattern="husk", **COCONUT),
 dict(key="pineapple", name="Pineapple", trait="The rocker", body="#F6BF23", shade="#DC9A00", cheek="#FF8F6B", d=79, faces=faces_pineapple,
      top=[("fill", "M84 40 Q62 30 50 18 Q72 18 92 34 Z", "#3E9A4E"), ("fill", "M116 40 Q138 30 150 18 Q128 18 108 34 Z", "#3E9A4E"),
           ("fill", "M88 38 Q72 16 72 -2 Q90 14 98 34 Z", LEAF_G), ("fill", "M112 38 Q128 16 128 -2 Q110 14 102 34 Z", LEAF_G),
           ("fill", "M92 38 Q96 8 100 -14 Q104 8 108 38 Z", "#7AD36A")], pattern="hatch"),
 dict(key="watermelon", name="Watermelon", trait="The gentle king", body="#42AB72", shade="#288C5A", cheek="#FF7F9A", d=88, faces=faces_watermelon,
      top=[("fill", "M78 38 L76 14 L88 26 L100 8 L112 26 L124 14 L122 38 Z", "#FFD23F"), ("detail", "M80 32 H120")], pattern="stripes"),
]

def pattern(kind, f):
    rnd = random.Random(kind)
    s = f["shade"]
    if kind == "peach":   # the lobe beside the crease carries the blush, a pale rim is the velvet
        side = f["seam"] + " L200 200 L200 0 Z"
        return (f'<circle cx="150" cy="118" r="74" fill="url(#peachblush)"/><path d="{side}" fill="{f["blush"]}" opacity=".5"/>'
                f'<circle cx="{CX}" cy="{CY}" r="{R+6}" fill="url(#peachfuzz)"/>' + st(f["seam"], 5.5, f["crease"]))
    if kind == "apple":   # a soft light patch, freckles, and the hollow the stem grows from
        out = [f'<circle cx="80" cy="86" r="112" fill="url(#appledepth)"/><circle cx="62" cy="84" r="50" fill="url(#applepatch)"/>']
        for x, y in ((48, 122), (62, 144), (84, 160), (112, 164), (138, 150), (156, 128), (160, 100), (144, 62), (74, 58), (38, 98), (126, 52)):
            out.append(f'<ellipse cx="{x}" cy="{y}" rx="2.6" ry="2.6" fill="{f["dots"]}"/>')
        return "".join(out) + f'<path d="M70 28 C78 48 88 57 100 57 C112 57 122 48 130 28 Z" fill="{f["hollow"]}"/>'
    if kind == "pores":
        return "".join(f'<circle cx="{rnd.uniform(28,172):.1f}" cy="{rnd.uniform(34,180):.1f}" r="1.6" fill="{s}" opacity=".7"/>' for _ in range(34))
    if kind == "frost":   # the waxy bloom of a fresh blueberry
        return (f'<ellipse cx="{CX-12}" cy="{CY-18}" rx="54" ry="44" fill="url(#berrybloom)"/>'
                + "".join(f'<circle cx="{rnd.uniform(34,166):.1f}" cy="{rnd.uniform(48,170):.1f}" r="2.4" fill="#fff" opacity=".3"/>' for _ in range(22)))
    if kind == "hatch":
        out = []
        for k in range(-200, 260, 26):
            out.append(st(f"M{k} 30 l170 170", 3.5, s)); out.append(st(f"M{k+170} 30 l-170 170", 3.5, s))
        return f'<g opacity=".75">{"".join(out)}</g>'
    if kind == "husk":   # fibres run from the three holes round the ball, like lines on a globe
        tip = math.asin((CY - 54) / R)   # how far the holes lean from the middle towards the top
        def at(turn, down):
            x, y, z = math.sin(down) * math.sin(turn), math.sin(down) * math.cos(turn), math.cos(down)
            return CX + R*x, CY + R*(y*math.cos(tip) - z*math.sin(tip)), z*math.cos(tip) + y*math.sin(tip)
        out = [f'<ellipse cx="{CX-10}" cy="{CY-8}" rx="58" ry="56" fill="#A65A20" opacity=".45"/>']
        def free(x, y, z):   # in front, inside the outline, and clear of the holes, brows, eyes, mouth and shine
            side = abs(x - CX)
            return (z > .05 and math.hypot(x-CX, y-CY) < R-6 and not (side < 32 and y < 60) and not (side < 45 and 59 < y < 89)
                    and math.hypot((side-25) / 23, (y-EY) / 25) > 1 and not (side < 14 and y < 120) and not (side < 26 and 114 < y < 145)
                    and not (42 < x < 66 and 57 < y < 92))
        laid = []
        for long in f["long"]:   # long fibres first, then shorter ones where there is still room
            for _ in range(4000):
                turn, down, half = rnd.uniform(0, 2 * math.pi), rnd.uniform(24, 130), long * rnd.uniform(.85, 1.1) / 2
                line = [at(turn + .008 * half * d / 6, math.radians(down + half * d / 6)) for d in range(-6, 7)]   # a light twist
                room = f["wide"] + f["gap"]
                if not all(free(*q) for q in line) or any(math.dist(q[:2], o[:2]) < room for q in line for l, _ in laid for o in l):
                    continue
                near = min(laid, key=lambda l: math.dist(l[0][6][:2], line[6][:2]), default=(line, 1))
                laid.append((line, 1 - near[1]))   # light beside dark
                a, m, b = line[0], line[6], line[12]
                qx, qy = 2*m[0] - (a[0]+b[0])/2, 2*m[1] - (a[1]+b[1])/2
                out.append(st(f"M{a[0]:.1f} {a[1]:.1f} Q{qx:.1f} {qy:.1f} {b[0]:.1f} {b[1]:.1f}", f["wide"], ("#D0904E", "#4F2002")[laid[-1][1]]))
        for x, y, a in ((83, 47, -24), (117, 47, 24), (100, 61, 0)):
            out.append(f'<ellipse cx="{x}" cy="{y}" rx="10.5" ry="7.5" fill="#34160A" stroke="#5A2703" stroke-width="3" transform="rotate({a} {x} {y})"/>')
        return "".join(out)
    if kind == "stripes":
        out = []
        for x in (36, 68, 100, 132, 164):
            out.append(f'<path d="M{x} 20 q-10 20 0 40 q10 20 0 40 q-10 20 0 40 q10 20 0 50" fill="none" stroke="#278F5C" stroke-width="11" stroke-linejoin="round"/>')
        return "".join(out)
    return ""

def top_layers(items, sticker):
    out = []
    for it in items:
        if it[0] == "fill":
            if sticker: out.append(f'<path d="{it[1]}" fill="#fff" stroke="#fff" stroke-width="{W+14}" stroke-linejoin="round"/>')
            else: out.append(f'<path d="{it[1]}" fill="{it[2]}" stroke="{INK}" stroke-width="{W-1}" stroke-linejoin="round"/>')
        elif it[0] == "line":
            if sticker: out.append(st(it[1], it[3] + W + 18, "#fff"))
            else: out.append(st(it[1], it[3] + W + 1) + st(it[1], it[3], it[2]))
        elif it[0] == "detail" and not sticker:
            out.append(st(it[1], 3))
    return "".join(out)

# The kiwi is whole: a tilted oval inside the body circle (long half-axis = R), fuzzy skin, dry stem.
def kiwi_skin(o, shade):
    rnd = random.Random("fuzz"); rx, ry = o["rx"], o["ry"]
    out = [f'<ellipse cx="{CX-7}" cy="{CY-9}" rx="{rx-14}" ry="{ry-16}" fill="#647F30" opacity=".75"/>',
           f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="{shade}" mask="url(#crescent)"/>']
    # short strokes on a jittered grid, all lying away from the stem
    for y in range(CY - ry, CY + ry, 13):
        for x in range(CX - rx, CX + rx + 6, 13):
            px, py = x + rnd.uniform(-4, 4), y + rnd.uniform(-4, 4)
            out.append(st(f"M{px:.1f} {py:.1f} l{(px-CX)*.04+rnd.uniform(-1.5,1.5):.1f} {rnd.uniform(5,7.5):.1f}", 2.6,
                          rnd.choice(("#635019", "#635019", "#D9DE8C"))))
    return "".join(out)

def kiwi_bristles(o):
    """Uneven hairs crossing the outline: the fuzzy silhouette."""
    rnd = random.Random("bristles"); rx, ry = o["rx"] + 1.5, o["ry"] + 1.5
    out = []
    for i in range(52):
        a = 2 * math.pi * (i + rnd.uniform(-.2, .2)) / 52
        x, y = CX + rx * math.cos(a), CY + ry * math.sin(a)
        nx, ny = math.cos(a) / rx, math.sin(a) / ry; n = math.hypot(nx, ny); nx, ny = nx / n, ny / n
        l, j = rnd.uniform(4, 6.5), rnd.uniform(-3.5, 3.5)
        out.append(st(f"M{x:.1f} {y:.1f} l{nx*l-ny*j:.1f} {ny*l+nx*j:.1f}", 2.8, "#5E4A18"))
    return "".join(out)

def oval_base(f):
    p, o = f["key"] + "-", f["oval"]
    rx, ry, turn = o["rx"], o["ry"], f'transform="rotate({o["tilt"]} {CX} {CY})"'
    el = f'<ellipse cx="{CX}" cy="{CY}" rx="{rx}" ry="{ry}"'
    top = CY - ry
    stem = f"M{CX-10} {top+4} L{CX-7} {top-9} Q{CX} {top-12} {CX+7} {top-9} L{CX+10} {top+4} Z"
    return f'''<g id="{p}base">
<g id="{p}sticker" filter="url(#ds)"><g {turn}>{el} fill="#fff" stroke="#fff" stroke-width="{W+14}"/><path d="{stem}" fill="#fff" stroke="#fff" stroke-width="{W+12}" stroke-linejoin="round"/></g></g>
<g id="{p}top"></g>
<g id="{p}body">{el} fill="{f["body"]}" {turn}/></g>
<g id="{p}shade" clip-path="url(#{f["key"]}clip)">{kiwi_skin(o, f["shade"])}</g>
<g id="{p}shine" {turn}><path d="M{CX-rx+16} {CY-18} Q{CX-rx+22} {CY-ry+30} {CX-18} {CY-ry+18}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/></g>
<g id="{p}outline" {turn}>{el} fill="none" stroke="{INK}" stroke-width="{W}"/>{kiwi_bristles(o)}</g>
<g id="{p}top-front" {turn}><ellipse cx="{CX}" cy="{top+4}" rx="19" ry="8" fill="#C3D860"/><path d="{stem}" fill="#6B4A22" stroke="{INK}" stroke-width="{W-1.5}" stroke-linejoin="round"/></g>
</g>'''

def turned(o, x, y):
    """A point given along the lemon's own axis, on the canvas."""
    a = math.radians(o["tilt"])
    return f"{CX + x*math.cos(a) - y*math.sin(a):.1f} {CY + x*math.sin(a) + y*math.cos(a):.1f}"

def lemon_points(o):
    """The outline in the lemon's own frame, mirror-even about its axis: an ellipse whose two ends
    swell smoothly into the nipple (-x) and the smaller stem end (+x)."""
    pts = []
    for i in range(180):
        t = 2 * math.pi * i / 180
        c, s = math.cos(t), math.sin(t)
        r = 1 / math.hypot(c / o["a"], s / o["b"])
        r += o["bud"] * math.exp(-(math.atan2(s, c) / .17) ** 2) + o["nip"] * math.exp(-(math.atan2(s, -c) / .18) ** 2)
        pts.append((r * c, r * s))
    return pts

def lemon_path(o):
    return "M" + " L".join(turned(o, x, y) for x, y in lemon_points(o)) + " Z"

def lemon_base(f):
    p, o = f["key"] + "-", f["lemon"]
    end, b = o["a"] + o["bud"], o["b"]
    d = lemon_path(o)
    stem = (f"M{turned(o, end-5, -7)} L{turned(o, end+6, -6)} Q{turned(o, end+9, 0)} {turned(o, end+6, 6)} "
            f"L{turned(o, end-5, 7)} Z")
    leaf = detail = ""
    if o["leaf"]:
        # grows straight up from the stem, whatever the tilt
        x, y = map(float, turned(o, end-1, -3).split())
        at = f'transform="translate({x} {y}) rotate({o["lean"]}) scale({o["leaf"]})"'
        shape = "M0 0 C-14 -16 -10 -40 16 -52 C30 -32 24 -8 0 0 Z"
        leaf = (at, shape)
        detail = f'<g {at}>{st("M2 -5 C6 -18 9 -30 13 -41", 3)}</g>'
    sticker_leaf = f'<g {leaf[0]}>{st(leaf[1], (W+14)/o["leaf"], "#fff")}<path d="{leaf[1]}" fill="#fff"/></g>' if leaf else ""
    front_leaf = f'<g {leaf[0]}><path d="{leaf[1]}" fill="{LEAF_G}" stroke="{INK}" stroke-width="{(W-1)/o["leaf"]:.1f}" stroke-linejoin="round"/></g>{detail}' if leaf else ""
    # gloss: follows the upper left of the outline, a little inside it
    gloss = sorted((math.atan2(y, x) % (2*math.pi), x, y) for x, y in
                   (map(lambda v, c: float(v) - c, turned(o, px, py).split(), (CX, CY)) for px, py in lemon_points(o)))
    arc = [f"{CX + .77*x:.1f} {CY + .77*y:.1f}" for t, x, y in gloss if math.radians(197) <= t <= math.radians(244)]
    shine = "M" + " L".join(arc)
    dot = next((CX + .77*x, CY + .77*y) for t, x, y in gloss if t >= math.radians(260))
    return f'''<g id="{p}base">
<g id="{p}sticker" filter="url(#ds)"><path d="{d}" fill="#fff" stroke="#fff" stroke-width="{W+14}" stroke-linejoin="round"/><path d="{stem}" fill="#fff" stroke="#fff" stroke-width="{W+12}" stroke-linejoin="round"/>{sticker_leaf}</g>
<g id="{p}top"></g>
<g id="{p}body"><path d="{d}" fill="{f["body"]}"/></g>
<g id="{p}shade" clip-path="url(#lemonclip)">{pattern(f["pattern"], f)}<path d="{d}" fill="{f["shade"]}" mask="url(#lemoncrescent)"/></g>
<g id="{p}shine">{st(shine, 9, "#fff")}<circle cx="{dot[0]:.1f}" cy="{dot[1]:.1f}" r="5" fill="#fff"/></g>
<g id="{p}outline"><path d="{d}" fill="none" stroke="{INK}" stroke-width="{W}" stroke-linejoin="round"/></g>
<g id="{p}top-front"><path d="{stem}" fill="#7E9A3C" stroke="{INK}" stroke-width="{W-2}" stroke-linejoin="round"/>{front_leaf}</g>
</g>'''

def grape(x, y, r, more):
    return f'<ellipse cx="{x}" cy="{y}" rx="{r*OVAL_X:.1f}" ry="{r*OVAL_Y:.1f}" {more}/>'

def crescent_of(x, y, r, colour):
    """The shaded lower right of one grape."""
    rx, ry = r * OVAL_X, r * OVAL_Y
    at = lambda deg: f"{x + rx*math.cos(math.radians(deg)):.1f} {y + ry*math.sin(math.radians(deg)):.1f}"
    return f'<path d="M{at(-35)} A{rx:.1f} {ry:.1f} 0 0 1 {at(125)} A{rx*1.3:.1f} {ry*1.3:.1f} 0 0 0 {at(-35)} Z" fill="{colour}"/>'

# A bunch: the vine grows from behind it, the back grapes make the round outline, the front one carries the face.
def bunch_base(f):
    p, (fx, fy, fr) = f["key"] + "-", f["front"]
    white = "".join(grape(*g, f'fill="#fff" stroke="#fff" stroke-width="{W+14}"') for g in [f["front"]] + f["back"])
    bloom = lambda x, y, r: f'<ellipse cx="{x-r*.25:.1f}" cy="{y-r*.32:.1f}" rx="{r*.68:.1f}" ry="{r*.64:.1f}" fill="url(#grapebloom)"/>'
    back = "".join(grape(x, y, r, f'fill="{f["mid"]}"') + crescent_of(x, y, r, f["shade"]) + bloom(x, y, r)
                   + grape(x, y, r, f'fill="none" stroke="{INK}" stroke-width="{W-1}"')
                   + st(f"M{x-r*.63:.1f} {y-r*.12:.1f} A{r*.64:.1f} {r*.7:.1f} 0 0 1 {x-r*.12:.1f} {y-r*.69:.1f}", 6, "#fff")
                   for x, y, r in f["back"])
    return f'''<g id="{p}base">
<g id="{p}sticker" filter="url(#ds)">{white}{top_layers(f["top"], True)}</g>
<g id="{p}top">{top_layers(f["top"], False)}{back}</g>
<g id="{p}body">{grape(fx, fy, fr, f'fill="{f["body"]}"')}</g>
<g id="{p}shade" clip-path="url(#grapeclip)">{grape(fx, fy, fr, f'fill="{f["shade"]}" mask="url(#grapecrescent)"')}{bloom(fx, fy, fr)}</g>
<g id="{p}shine">{st(f"M{fx-fr+14} {fy-10} Q{fx-fr+19} {fy-fr+23} {fx-21} {fy-fr+12}", 8, "#fff")}</g>
<g id="{p}outline">{grape(fx, fy, fr, f'fill="none" stroke="{INK}" stroke-width="{W}"')}</g>
</g>'''

def base(f):
    p = f["key"] + "-"
    fill = pattern(f.get("pattern", ""), f)
    if f.get("oval"): return oval_base(f)
    if f.get("lemon"): return lemon_base(f)
    if f.get("front"): return bunch_base(f)
    d = f.get("edge")
    shape = (lambda more: f'<path d="{d}" {more}/>') if d else (lambda more: f'<circle cx="{CX}" cy="{CY}" r="{R}" {more}/>')
    own = f["key"] if d else ""
    crescent = shape(f'fill="{f["shade"]}" mask="url(#{own}crescent)"')
    shade = crescent + fill if f.get("pattern") == "husk" else fill + crescent   # fibres show in the shade too
    shine = f'<path d="M{CX-58} {CY-14} A60 60 0 0 1 {CX-34} {CY-50}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="{CX-20}" cy="{CY-60}" r="5" fill="#fff"/>'
    if f.get("matte"):   # one short, soft highlight
        shine = f'<path d="M{CX-55} {CY-20} A60 60 0 0 1 {CX-40} {CY-43}" fill="none" stroke="#fff" stroke-width="7.5" stroke-linecap="round" opacity=".5"/>'
    return f'''<g id="{p}base">
<g id="{p}sticker" filter="url(#ds)">{shape(f'fill="#fff" stroke="#fff" stroke-width="{W+14}"')}{top_layers(f["top"], True)}</g>
<g id="{p}top">{top_layers([t for t in f["top"] if f.get("behind") or t[0]=="line"], False)}</g>
<g id="{p}body">{shape(f'fill="{f["body"]}"')}</g>
<g id="{p}shade" clip-path="url(#{own or "body"}clip)">{shade}</g>
<g id="{p}shine">{shine}</g>
<g id="{p}outline">{shape(f'fill="none" stroke="{INK}" stroke-width="{W}" stroke-linejoin="round"' if d else f'fill="none" stroke="{INK}" stroke-width="{W}"')}</g>
<g id="{p}top-front">{top_layers([t for t in f["top"] if not f.get("behind") and t[0]!="line"], False)}</g>
</g>'''

shared = ['<filter id="ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#2A1A20" flood-opacity=".28"/></filter>',
        f'<clipPath id="bodyclip"><circle cx="{CX}" cy="{CY}" r="{R}"/></clipPath>',
        f'<clipPath id="kiwiclip"><ellipse cx="{CX}" cy="{CY}" rx="{KIWI["rx"]}" ry="{KIWI["ry"]}" transform="rotate({KIWI["tilt"]} {CX} {CY})"/></clipPath>',
        f'<clipPath id="lemonclip"><path d="{lemon_path(LEMON)}"/></clipPath>',
        f'<clipPath id="grapeclip">{grape(*FRONT, "")}</clipPath>',
        # the same oval as grapeclip, given in the shrunk face's own coordinates
        f'<clipPath id="grapegloom">{grape(CX, round(112 + (FRONT[1]-FACE_Y)/FACE_S, 1), FRONT[2]/FACE_S, "")}</clipPath>',
        f'<mask id="grapecrescent">{grape(*FRONT, 'fill="#fff"')}{grape(FRONT[0]-11, FRONT[1]-13, FRONT[2]-2, 'fill="#000"')}</mask>',
        f'<radialGradient id="grapebloom"><stop offset="0" stop-color="{GRAPE["bloom"]}" stop-opacity=".6"/><stop offset="1" stop-color="{GRAPE["bloom"]}" stop-opacity="0"/></radialGradient>',
        f'<mask id="lemoncrescent"><path d="{lemon_path(LEMON)}" fill="#fff"/><path d="{lemon_path(LEMON)}" fill="#000" transform="translate(-11 -13)"/></mask>',
        f'<mask id="crescent"><circle cx="{CX}" cy="{CY}" r="{R}" fill="#fff"/><circle cx="{CX-12}" cy="{CY-14}" r="{R-2}" fill="#000"/></mask>',
        '<radialGradient id="berrybloom"><stop offset="0" stop-color="#C6D6FF" stop-opacity=".42"/><stop offset=".55" stop-color="#C6D6FF" stop-opacity=".24"/><stop offset="1" stop-color="#C6D6FF" stop-opacity="0"/></radialGradient>',
        '<linearGradient id="gloom" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F1850" stop-opacity=".62"/><stop offset="1" stop-color="#1F1850" stop-opacity="0"/></linearGradient>']
fade = lambda key, colour, *stops: (f'<radialGradient id="{key}">' + "".join(f'<stop offset="{o}" stop-color="{colour}" stop-opacity="{a}"/>' for o, a in stops) + '</radialGradient>')
shared += [fade("peachblush", PEACH["blush"], (0, .75), (1, 0)), fade("peachfuzz", "#fff", (.78, 0), (1, .55)), fade("appledepth", APPLE["shade"], *APPLE["depth"]), fade("applepatch", APPLE["patch"], (0, 1), (.35, .8), (1, 0))]
for f in FRUITS:
    if "edge" in f:
        shared += [f'<clipPath id="{f["key"]}clip"><path d="{f["edge"]}"/></clipPath>',
                   f'<mask id="{f["key"]}crescent"><path d="{f["edge"]}" fill="#fff"/><path d="{f["edge"]}" fill="#000" transform="translate(-11 -13)"/></mask>']
cast = {}
for f in FRUITS:
    cast[f["key"]] = dict(
        base=base(f),
        faces={sit: f'<g id="face-{f["key"]}-{sit}">{body.replace("var(--cheek)", f["cheek"])}</g>' for sit, body in f["faces"]().items()},
    )
# the danger gloom stays on a fruit with its own outline, not on its whole body circle
for key in ("lemon", "apple", "peach"):
    cast[key]["faces"] = {sit: g.replace("url(#bodyclip)", f"url(#{key}clip)") for sit, g in cast[key]["faces"].items()}
# on the bunch the face sits on the front grape, and so does the danger gloom
fit = f"translate({FACE_X} {FACE_Y}) scale({FACE_S:.3f}) translate({-CX} -112)"
cast["grape"]["faces"] = {sit: g.replace("url(#bodyclip)", "url(#grapegloom)").replace(">", f' transform="{fit}">', 1)
                          for sit, g in cast["grape"]["faces"].items()}
# in the game the face turns less than the body: this is the point it turns around and stays on (default: the body centre)
cast["grape"]["faceAt"] = FRONT[:2]
# the blueberry's face sits a touch lower, clear of the crown
low = f"translate({CX} 112) scale(.94) translate({-CX} -106)"
cast["blueberry"]["faces"] = {sit: g.replace(">", f' transform="{low}">', 1) for sit, g in cast["blueberry"]["faces"].items()}
shared += list(CLIPS.values())
doc = dict(viewBox=[-12, -20, 224, 228], body=dict(cx=CX, cy=CY, r=R), shared="".join(shared), fruits=cast)
json.dump(doc, open(OUT, "w"), separators=(",", ":"))
print(OUT, os.path.getsize(OUT))
