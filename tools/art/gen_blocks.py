"""Draws the blocks round trapped fruit (crate, sand) in the Bold Sticker Pop style: thick dark
outline, white sticker edge, flat colours. Writes data/art/blocks.json (then run Prettier on it).
Same frame as the fruit cast: body centre (100, 106), radius 84 with the sticker edge.
Usage: python3 tools/art/gen_blocks.py
"""

import json
INK='#2A1A20'
def sticker(d): return f'<path d="{d}" fill="#fff" stroke="#fff" stroke-width="13" stroke-linejoin="round"/>'
def shape(d,fill,sw=6,extra=''): return f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{sw}" stroke-linejoin="round" {extra}/>'
def line(d,c=INK,sw=4.5): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>'
def rr(x,y,w,h,r): return f'M{x+r} {y}H{x+w-r}Q{x+w} {y} {x+w} {y+r}V{y+h-r}Q{x+w} {y+h} {x+w-r} {y+h}H{x+r}Q{x} {y+h} {x} {y+h-r}V{y+r}Q{x} {y} {x+r} {y}Z'
# Crate. Stage 3 has steel corners, stage 2 plain planks with a crack, stage 1 is falling apart.
X0,Y0,S=27,33,146
wood,dark,light='#D9924A','#A8652C','#F0B873'
steel,steelL='#8FA3B5','#C9D6E0'
nail=lambda x,y:f'<circle cx="{x}" cy="{y}" r="3.6" fill="{INK}"/>'
back_ok=sticker(rr(X0,Y0,S,S,20))+shape(rr(X0,Y0,S,S,20),'#6B3D1E')
top=shape(rr(27,33,146,19,8),wood); bot=shape(rr(27,160,146,19,8),wood)
left=shape(rr(27,44,18,124,7),wood); right=shape(rr(155,44,18,124,7),wood)
grain=line('M66 40H112',light,4)+line('M70 168H128',light,4)+line('M34 74V112',light,4)+line('M161 88V126',light,4)
nails=nail(37,43)+nail(163,43)+nail(37,169)+nail(163,169)
def strap(x,y,sx,sy):
    return f'<g transform="translate({x} {y}) scale({sx*0.72} {sy*0.72})">'+shape('M-4 4Q-4 -4 4 -4H40Q45 -4 45 2V17Q45 22 40 22H22V40Q22 45 17 45H2Q-4 45 -4 40Z',steel)+line('M6 4H32',steelL,4.5)+nail(33,12)+nail(9,33)+'</g>'
straps=strap(27,33,1,1)+strap(173,33,-1,1)+strap(27,179,1,-1)+strap(173,179,-1,-1)
low=shape(rr(36,148,128,14,6),wood)+line('M58 153H104',light,4)
crack1=line('M84 34L92 44L86 52')+line('M155 104L166 112L161 122L173 130')
crate3=left+right+low+top+bot+grain+straps
crate2=left+right+low+top+bot+grain+nails+crack1+line('M108 148L101 154L110 161')
back1=sticker('M46 34H70L78 48L88 36H150Q172 36 173 54V92L166 104L173 116V160Q173 179 154 179H46Q27 179 27 160V54Q27 34 46 34Z')+shape('M46 34H70L78 48L88 36H150Q172 36 173 54V92L166 104L173 116V160Q173 179 154 179H46Q27 179 27 160V54Q27 34 46 34Z','#6B3D1E')
t1=shape('M38 33H82L76 39L86 43L74 47L80 52H38Q27 52 27 44V42Q27 33 38 33Z',wood)+f'<g transform="rotate(9 150 48)">'+shape('M112 36L162 34Q173 34 173 42V45Q173 53 162 53H106L116 47L106 42Z',wood)+'</g>'
r1=shape('M155 56Q155 50 161 50H167Q173 50 173 56V94L168 88L164 100L160 90L155 98Z',wood)+shape('M155 122L159 114L164 124L169 113L173 120V160Q173 166 167 166H161Q155 166 155 160Z',wood)
l1=left+line('M28 92L40 100L33 110L51 118')
low1='<g transform="rotate(-10 52 154)">'+shape('M44 147H92L86 152L96 156L88 161H44Q38 161 38 156V152Q38 147 44 147Z',wood)+'</g>'
b1=bot+line('M118 153L110 164L120 178')+line('M58 178L64 168L56 160')
crate1=l1+r1+low1+t1+b1+line('M44 42H62',light,4.5)+line('M72 161H100',light,4.5)+nail(40,47)+nail(161,49)+nail(40,166)+nail(160,166)
# Sand. Stage 3 is a castle with a flag, stage 2 a cracked mound, stage 1 a low heap.
sand,sandD,sandL='#F2C76B','#D79E3F','#FFE6A6'
def dots(ps,c=sandD): return ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>' for x,y,r in ps)
# castle silhouette: battlements on top, wide base
cas='M24 178Q18 140 30 104V38H50V52H66V38H88V52H112V38H134V52H150V38H170V104Q182 140 176 178Q100 188 24 178Z'
win='M42 106Q42 58 100 58Q158 58 158 106Q158 154 100 154Q42 154 42 106Z'
def holed(d,h,fill): return f'<path d="{d}{h}" fill="{fill}" fill-rule="evenodd" stroke="{INK}" stroke-width="6" stroke-linejoin="round"/>'
flag=line('M100 46V6',INK,5.5)+shape('M101 6L126 14L101 23Z','#FF5A5F',5)
sback3=line('M100 46V4','#fff',17)+'<path d="M101 6L126 14L101 23Z" fill="#fff" stroke="#fff" stroke-width="16" stroke-linejoin="round"/>'+sticker(cas)+shape(cas,sandD)+flag
s3=holed(cas,win,sand)+line('M38 54V76',sandL)+line('M50 166Q76 170 104 170',sandL)+dots([(46,124,3),(158,118,3.4),(150,158,3.4),(126,166,2.8),(160,80,3),(66,150,2.6)])+line('M156 140H170M30 134H42',sandD,4)
mid='M22 178Q16 140 34 106Q34 74 46 62L58 68L70 48Q100 34 126 48L136 64L152 60Q168 78 168 106Q184 140 178 178Q100 188 22 178Z'
win2='M42 108Q42 60 100 60Q158 60 158 108Q158 152 118 152L104 158L88 152Q42 152 42 108Z'
sback2=sticker(mid)+shape(mid,sandD)
s2=holed(mid,win2,sand)+line('M46 162Q70 170 104 170',sandL)+dots([(38,118,3),(162,122,3.4),(152,160,3.4),(128,168,2.8),(60,160,2.6)])+line('M152 126L142 140L152 150L144 166')+line('M52 66L62 76L56 88')
lowm='M16 178Q18 150 32 134L44 140L54 122L70 134L84 128L100 142L118 130L132 138L148 120L158 138L168 134Q182 150 184 178Q100 190 16 178Z'
sback1=sticker('M16 178Q18 150 32 134Q100 100 168 134Q182 150 184 178Q100 190 16 178Z')
s1=shape(lowm,sand)+line('M36 158Q60 168 92 168',sandL)+dots([(60,150,3),(140,156,3.4),(118,166,2.8),(156,166,2.6)])+line('M108 144L100 156L110 168')+shape('M26 74Q30 62 42 66Q52 72 46 82Q34 90 26 74Z',sand,5)+shape('M150 60Q160 52 168 62Q170 76 158 76Q148 72 150 60Z',sand,5)
out={"note":"Blocks round trapped fruit, in the cast's frame (same viewBox and body circle as cast.json). Stage 1 to 3 = hits left. back is drawn behind the fruit, front over it; fruitScale is how big the fruit is inside, chips are the burst colours.",
"blocks":{
 "crate":{"fruitScale":0.86,"chips":["#D9924A","#F0B873","#A8652C"],"stages":[{"back":back1,"front":crate1},{"back":back_ok,"front":crate2},{"back":back_ok,"front":crate3}]},
 "sand":{"fruitScale":0.84,"chips":["#F2C76B","#FFE6A6","#D79E3F"],"stages":[{"back":sback1,"front":s1},{"back":sback2,"front":s2},{"back":sback3,"front":s3}]}}}
json.dump(out,open('data/art/blocks.json','w'),indent=2)
