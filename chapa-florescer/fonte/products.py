from mock import *
import os; os.makedirs('out',exist_ok=True)
def save(name,w,h,body): open('out/'+name,'w').write(svg(w,h,body))
OFF='#F3ECDD'; RAW='#E9DFC7'
def grain(op=.10,freq=.9,id=None):
    i=id or uid('gr')
    return i,'<filter id="%s" x="0" y="0" width="100%%" height="100%%"><feTurbulence type="fractalNoise" baseFrequency="%s" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 %s 0"/></filter>'%(i,freq,op*1.6)
def shadow_filter(sd=12):
    i=uid('sh'); return i,'<filter id="%s" x="-40%%" y="-40%%" width="180%%" height="180%%"><feGaussianBlur stdDeviation="%s"/></filter>'%(i,sd)

# ---------- ECOBAG ----------
def ecobag(color,printm,ink):
    cid=uid('bc'); gid=uid('bg'); shid,shf=shadow_filter(16); grid,grf=grain(.09,1.1)
    body='M108 210 L492 210 L500 650 Q300 658 100 650 Z'
    o='<defs>%s%s<clipPath id="%s"><path d="%s"/></clipPath>'%(shf,grf,cid,body)
    o+='<linearGradient id="%s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset=".18" stop-color="#000" stop-opacity="0"/><stop offset=".55" stop-color="#fff" stop-opacity=".06"/><stop offset=".85" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient></defs>'%gid
    # handles (behind)
    hd=dark(color,.12)
    for x0,x1 in [(170,250),(350,430)]:
        o+='<path d="M%s 214 C%s 40 %s 40 %s 214" stroke="%s" stroke-width="26" fill="none"/>'%(x0,x0+4,x1-4,x1,hd)
        o+='<path d="M%s 214 C%s 40 %s 40 %s 214" stroke="%s" stroke-width="1" stroke-dasharray="4 3" fill="none" opacity=".5" transform="translate(0 0)"/>'%(x0,x0+4,x1-4,x1,dark(color,.35))
    o+='<path d="%s" fill="#000" opacity=".22" filter="url(#%s)" transform="translate(10 18)"/>'%(body,shid)
    o+='<path d="%s" fill="%s"/>'%(body,color)
    o+='<g clip-path="url(#%s)">%s'%(cid,printm)
    o+='<rect width="600" height="700" fill="url(#%s)"/>'%gid
    o+='<rect width="600" height="700" filter="url(#%s)"/>'%grid
    for d,op in [('M150 230 Q170 420 140 640',.10),('M455 228 Q430 400 462 646',.09),('M300 600 Q330 630 380 650',.07)]:
        o+='<path d="%s" stroke="#000" stroke-opacity="%s" stroke-width="12" fill="none" filter="url(#%s)"/>'%(d,op,shid)
    o+='</g>'
    o+='<path d="M108 244 L492 244" stroke="%s" stroke-width="1.2" stroke-dasharray="5 3" opacity=".6"/>'%dark(color,.35)
    o+='<path d="M108 210 L492 210" stroke="%s" stroke-width="2" opacity=".5"/>'%dark(color,.3)
    # handle stitch boxes
    for x in (170,250,350,430):
        o+='<rect x="%s" y="214" width="26" height="22" fill="none" stroke="%s" stroke-width="1" stroke-dasharray="3 2" opacity=".6"/><path d="M%s 214 l26 22 M%s 214 l-26 22" stroke="%s" stroke-width=".8" opacity=".45"/>'%(x-13,dark(color,.4),x-13,x+13,dark(color,.4))
    o+='<path d="%s" fill="none" stroke="%s" stroke-width="1.4"/>'%(body,dark(color,.28))
    return o
# bag 1: raw cotton, red 1-color
p1=lily(300,390,190,RED)
p1+=text_el('Aqui dentro','fr900i',46,300,540,RED,'middle',0)
p1+=text_el('tem semente.','fr900i',46,300,586,RED,'middle',0)
p1+=text_el('CHAPA FLORESCER','ar600',10,300,620,RED,'middle',3.5)
save('ecobag_1.svg',600,700,ecobag(RAW,p1,RED))
# bag 2: red, cream ring + text
p2=ring_only(300,432,350,CREAM)
p2+=text_el('florescer','fr900i',30,300,428,CREAM,'middle',0)
p2+=text_el('é coletivo.','fr900i',30,300,460,CREAM,'middle',0)
save('ecobag_2.svg',600,700,ecobag(RED,p2,CREAM))

# ---------- CUPS ----------
def cup(color,printm,translucent=False):
    cid=uid('cc'); gid=uid('cg'); shid,shf=shadow_filter(10)
    body='M190 90 L410 90 L388 600 Q300 612 212 600 Z'
    o='<defs>%s<clipPath id="%s"><path d="%s"/></clipPath>'%(shf,cid,body)
    o+='<linearGradient id="%s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".12" stop-color="#000" stop-opacity=".05"/><stop offset=".26" stop-color="#fff" stop-opacity=".38"/><stop offset=".33" stop-color="#fff" stop-opacity=".05"/><stop offset=".72" stop-color="#000" stop-opacity="0"/><stop offset=".9" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>'%gid
    o+='<ellipse cx="306" cy="612" rx="110" ry="14" fill="#000" opacity=".28" filter="url(#%s)"/>'%shid
    o+='<path d="%s" fill="%s"/>'%(body,color)
    o+='<g clip-path="url(#%s)">%s<rect width="600" height="700" fill="url(#%s)"/></g>'%(cid,printm,gid)
    o+='<ellipse cx="300" cy="90" rx="110" ry="13" fill="%s"/><ellipse cx="300" cy="90" rx="104" ry="9.5" fill="%s"/>'%(light(color,.25),dark(color,.35))
    o+='<path d="M196 104 Q300 120 404 104" stroke="%s" stroke-width="1.2" fill="none" opacity=".5"/>'%light(color,.4)
    o+='<path d="M213 560 Q300 572 387 560" stroke="%s" stroke-width="1" fill="none" opacity=".35"/>'%dark(color,.4)
    return o
c1=symbol(300,200,150,CREAM,POLLEN)
y=310
c1+='<g transform="translate(300 430) rotate(-90)">'+text_el('FLORESCER','arc900',64,0,22,CREAM,'middle',2)+'</g>'
save('cup_1.svg',600,700,cup(RED,c1))
c2=lily(300,240,170,RED,POLLEN)
for i,t in enumerate(['Juntos','a gente','floresce.']):
    c2+=text_el(t,'fr900i',40,300,390+i*40,RED,'middle',0)
c2+=heads_row(300-25,530,6,3.6,10,RED)
save('cup_2.svg',600,700,cup(OFF,c2))

# ---------- BUTTONS (44mm) ----------
def button(cx,cy,R,bg,inner):
    gid=uid('bt'); shid,shf=shadow_filter(R*0.08); cid=uid('bk')
    o='<defs>%s<radialGradient id="%s" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".35" stop-color="#fff" stop-opacity=".06"/><stop offset=".8" stop-color="#000" stop-opacity=".0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient><clipPath id="%s"><circle cx="%s" cy="%s" r="%s"/></clipPath></defs>'%(shf,gid,cid,f(cx),f(cy),f(R))
    o+='<circle cx="%s" cy="%s" r="%s" fill="#000" opacity=".3" filter="url(#%s)"/>'%(f(cx+R*.05),f(cy+R*.09),f(R),shid)
    o+='<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(f(cx),f(cy),f(R),bg)
    o+='<g clip-path="url(#%s)"><g transform="translate(%s %s)">%s</g></g>'%(cid,f(cx),f(cy),inner(R))
    o+='<circle cx="%s" cy="%s" r="%s" fill="url(#%s)"/>'%(f(cx),f(cy),f(R),gid)
    o+='<circle cx="%s" cy="%s" r="%s" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="1"/>'%(f(cx),f(cy),f(R-.5))
    return o
btns=[
 (RED, lambda R: symbol(0,0,R*1.45,CREAM,POLLEN)),
 (POLLEN, lambda R: text_el('eu','fr900i',R*0.42,0,-R*0.08,RED,'middle')+text_el('floresço','fr900i',R*0.42,0,R*0.32,RED,'middle')+heads_row(-R*0.25,R*0.58,6,R*0.035,R*0.1,RED)),
 (CREAM, lambda R: lily(0,0,R*1.5,RED,POLLEN,rotate=10)),
 (WINE, lambda R: arc_text('JUNTOS A GENTE FLORESCE · JUNTOS A GENTE FLORESCE · ','ar600',R*0.104,R*0.80,-90,CREAM,R*0.028)+symbol(0,0,R*1.0,CREAM,POLLEN)),
 (ROSE, lambda R: figure(0,R*0.04,R*1.25,RED)),
]
bb=''
for i,(bg,fn) in enumerate(btns):
    bb+=button(110+i*200,120,82,bg,fn)
save('buttons.svg',1000,250,bb)

# ---------- STICKERS ----------
def diecut(markup,shape,stroke=10):
    """shape: markup of the silhouette (used for white border)"""
    shid,shf=shadow_filter(5)
    o='<defs>%s</defs>'%shf
    o+='<g filter="url(#%s)" opacity=".28" transform="translate(3 6)">%s</g>'%(shid,shape.replace('FILL','#000').replace('STROKEW',f(stroke)))
    o+=shape.replace('FILL','#fff').replace('STROKEW',f(stroke))
    return o+markup
def sh(d):  # shape path to border template
    return '<path d="%s" fill="FILL" stroke="FILL" stroke-width="STROKEW" stroke-linejoin="round"/>'%d
def circ(cx,cy,r): return 'M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 %s 0Z'%(f(cx-r),f(cy),f(r),f(r),f(2*r),f(r),f(r),f(-2*r))
st=''
# 1 symbol round
st+=diecut('<circle cx="150" cy="150" r="105" fill="%s"/>'%RED+symbol(150,150,190,CREAM,POLLEN),sh(circ(150,150,105)))
# 2 wordmark pill
st+=diecut('<rect x="300" y="95" width="330" height="110" rx="55" fill="%s"/>'%RED+wordmark(465,172,64,CREAM),sh('M355 95 H575 a55 55 0 0 1 0 110 H355 a55 55 0 0 1 0 -110Z'))
# 3 lily diecut (shape = lily itself in thick stroke)
lil=lily(790,150,230,POLLEN,RED,rotate=-6)
lsil=lily(790,150,230,'#000',rotate=-6,detail=False)
st+='<g>'+diecut(lil, lsil.replace('fill="#000"','fill="FILL" stroke="FILL" stroke-width="STROKEW" stroke-linejoin="round"'),16/2.05)+'</g>'
# 4 speech bubble
bub='M120 330 H330 a28 28 0 0 1 28 28 V440 a28 28 0 0 1 -28 28 H180 L140 505 L148 468 H120 a28 28 0 0 1 -28 -28 V358 a28 28 0 0 1 28 -28Z'
st+=diecut('<path d="%s" fill="%s"/>'%(bub,CREAM)+text_el('eu floresço!','fr900i',44,225,413,RED,'middle')+text_el('CHAPA FLORESCER','ar600',10,225,445,RED,'middle',3),sh(bub))
# 5 seal
def seal(cx,cy,R,bg,fg,acc):
    s='<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(f(cx),f(cy),f(R),bg)
    s+='<g transform="translate(%s %s)">'%(f(cx),f(cy))
    s+='<circle r="%s" fill="none" stroke="%s" stroke-width="%s"/>'%(f(R*0.9),fg,f(R*0.025))
    s+=arc_text('CHAPA FLORESCER','ar800',R*0.15,R*0.70,-90,fg,R*0.035)
    s+=arc_text('GRÊMIO ESTUDANTIL','ar600',R*0.11,R*0.70+R*0.11*0.72,90,fg,R*0.03,outside=False)
    for a in (180,0):
        x,y=pol(R*0.74,a); s+='<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(f(x),f(y),f(R*0.03),acc)
    s+=symbol(0,0,R*1.05,fg,acc)+'</g>'
    return s
st+=diecut(seal(500,410,95,CREAM,RED,POLLEN),sh(circ(500,410,95)))
# 6 single figure (rose)
st+=diecut('<rect x="640" y="320" width="170" height="180" rx="34" fill="%s"/>'%ROSE+figure(725,412,130,RED),sh('M674 320 H776 a34 34 0 0 1 34 34 V466 a34 34 0 0 1 -34 34 H674 a34 34 0 0 1 -34 -34 V354 a34 34 0 0 1 34 -34Z'))
# 7 rectangle slogan
st+=diecut('<rect x="90" y="560" width="420" height="120" rx="10" fill="%s"/>'%WINE+text_el('JUNTOS A GENTE','arc800',46,300,615,CREAM,'middle',2)+text_el('floresce.','fr900i',46,300,662,POLLEN,'middle'),sh('M100 560 H500 a10 10 0 0 1 10 10 V670 a10 10 0 0 1 -10 10 H100 a10 10 0 0 1 -10 -10 V570 a10 10 0 0 1 10 -10Z'))
# 8 ring of heads die-cut (ring only)
rg=ring_only(700,620,190,RED)
rsil='<g transform="translate(700 620) scale(%s)"><path fill-rule="evenodd" d="%s" fill="FILL" stroke="FILL" stroke-width="STROKEW" stroke-linejoin="round"/></g>'%(f(190/224),ring_paths())
st+=diecut(rg,rsil,16/(190/224))
save('stickers_art.svg',900,740,st)
def sticker_sheet():
    shid,shf=shadow_filter(14)
    o='<defs>%s</defs><rect x="40" y="40" width="980" height="820" rx="14" fill="#000" opacity=".2" filter="url(#%s)" transform="translate(6 12)"/>'%(shf,shid)
    o+='<rect x="40" y="40" width="980" height="820" rx="14" fill="#FBF8F2"/>'
    o+='<g transform="translate(80 70)">'+st+'</g>'
    o+=text_el('CHAPA FLORESCER · CARTELA DE ADESIVOS','ar600',11,70,840,'#8b7f73','start',2.5)
    return o
save('stickers_sheet.svg',1060,900,sticker_sheet())

# ---------- BADGES (CR80 54x86 -> 270x430) ----------
def badge(x,y,front,back_color):
    cid=uid('cr'); shid,shf=shadow_filter(10); W,H=270,430
    o='<defs>%s<clipPath id="%s"><rect x="%s" y="%s" width="%s" height="%s" rx="16"/></clipPath></defs>'%(shf,cid,x,y,W,H)
    o+='<rect x="%s" y="%s" width="%s" height="%s" rx="16" fill="#000" opacity=".25" filter="url(#%s)" transform="translate(5 10)"/>'%(x,y,W,H,shid)
    o+='<g clip-path="url(#%s)"><g transform="translate(%s %s)">%s</g></g>'%(cid,x,y,front)
    o+='<rect x="%s" y="%s" width="56" height="12" rx="6" fill="#d9d2c7" stroke="#0002"/>'%(x+W/2-28,y+18)
    return o
def badge_front(bg,fg,acc,band,bandfg,role,name='NOME SOBRENOME'):
    o='<rect width="270" height="430" fill="%s"/>'%bg
    o+=symbol(135,140,150,fg,acc)
    o+=text_el('CHAPA','ar600',9,135,243,fg,'middle',4)+wordmark(135,272,34,fg)
    o+='<rect y="300" width="270" height="130" fill="%s"/>'%band
    if name: o+=text_el(name,'arc800',30,135,350,bandfg,'middle',1)
    if role: o+=text_el(role,'ar600',11,135,375,bandfg,'middle',3)
    o+=heads_row(135-25,402,6,3.4,10,acc if band!=POLLEN else RED)
    return o
def lanyard(x0,x1,ytop,ybot,color,txtcolor):
    o=''
    for xa,xb in [(x0,x1)]:
        pass
    # two straps converging to clip
    cx=(x0+x1)/2
    o+='<path d="M%s %s L%s %s" stroke="%s" stroke-width="34"/>'%(f(x0),f(ytop),f(cx-8),f(ybot),dark(color,.1))
    o+='<path d="M%s %s L%s %s" stroke="%s" stroke-width="34"/>'%(f(x1),f(ytop),f(cx+8),f(ybot),color)
    ang=math.degrees(math.atan2(ybot-ytop,(cx+8)-x1))
    L=math.hypot(ybot-ytop,(cx+8)-x1)
    t=''
    xx=10
    while xx<L-40:
        t+=text_el('FLORESCER','ar800',12,xx,4.5,txtcolor,'start',2.2); xx+=text_width('FLORESCER','ar800',12,2.2)+14
        t+='<g transform="translate(%s 0)">%s</g>'%(f(xx+2),symbol(0,0,15,txtcolor)) ; xx+=22
    o+='<g transform="translate(%s %s) rotate(%s)">%s</g>'%(f(x1),f(ytop),f(ang),t)
    o+='<rect x="%s" y="%s" width="40" height="30" rx="5" fill="#b9b2a6" stroke="#8f887d"/><rect x="%s" y="%s" width="12" height="34" rx="3" fill="#cfc8bc" stroke="#8f887d"/>'%(f(cx-20),f(ybot-6),f(cx-6),f(ybot+20))
    return o
bd=''
bd+=lanyard(120,340,-10,140,RED,CREAM)+badge(95,180,badge_front(RED,CREAM,POLLEN,CREAM,RED,'PRESIDÊNCIA'),RED)
bd+=lanyard(470,690,-10,140,RED,CREAM)+badge(445,180,badge_front(OFF,RED,POLLEN,RED,CREAM,'COMUNICAÇÃO'),OFF)
save('badges.svg',820,640,bd)

# ---------- FANS ----------
def fan(cx,cy,R,r0,a0,a1,color,printm,n=18):
    cid=uid('fc'); shid,shf=shadow_filter(12)
    def sector(ra,rb,aa,ab):
        p1=pol(rb,aa);p2=pol(rb,ab);p3=pol(ra,ab);p4=pol(ra,aa)
        return 'M%s %s A%s %s 0 0 1 %s %s L%s %s A%s %s 0 0 0 %s %sZ'%(f(cx+p1[0]),f(cy+p1[1]),f(rb),f(rb),f(cx+p2[0]),f(cy+p2[1]),f(cx+p3[0]),f(cy+p3[1]),f(ra),f(ra),f(cx+p4[0]),f(cy+p4[1]))
    # scalloped outer edge via small arcs per pleat
    leaf=sector(r0,R,a0,a1)
    o='<defs>%s<clipPath id="%s"><path d="%s"/></clipPath></defs>'%(shf,cid,leaf)
    o+='<path d="%s" fill="#000" opacity=".22" filter="url(#%s)" transform="translate(6 14)"/>'%(leaf,shid)
    # sticks
    for i in range(n+1):
        a=a0+(a1-a0)*i/n; p=pol(r0+16,a)
        o+='<path d="M%s %s L%s %s" stroke="#5a3a22" stroke-width="7" stroke-linecap="round"/>'%(f(cx),f(cy),f(cx+p[0]),f(cy+p[1]))
    o+='<path d="%s" fill="%s"/>'%(leaf,color)
    o+='<g clip-path="url(#%s)">%s'%(cid,printm)
    for i in range(n):
        aa=a0+(a1-a0)*i/n; ab=a0+(a1-a0)*(i+.5)/n; ac=a0+(a1-a0)*(i+1)/n
        o+='<path d="%s" fill="#000" opacity=".10"/>'%sector(r0,R+2,aa,ab)
        o+='<path d="%s" fill="#fff" opacity=".07"/>'%sector(r0,R+2,ab,ac)
    o+='</g>'
    o+='<path d="%s" fill="none" stroke="%s" stroke-width="1.5"/>'%(leaf,dark(color,.3))
    o+='<circle cx="%s" cy="%s" r="9" fill="#3d2616"/><circle cx="%s" cy="%s" r="3.5" fill="#c9b79a"/>'%(f(cx),f(cy),f(cx),f(cy))
    return o
fa=lily(300,225,230,RED,POLLEN,rotate=-90+3)
fa+=text_el('Florescer','fr900i',30,300,352,RED,'middle')
f1=fan(300,520,420,150,-165,-15,OFF,fa)
fb=''
fb+='<g transform="translate(300 520)">'+arc_text('JUNTOS A GENTE FLORESCE','fr900i',40,350,-90,CREAM,1)+'</g>'
for k in range(7):
    a=-150+k*20; x,y=pol(262,a); fb+=figure(300+x,520+y,44,CREAM,rotate=a+90)
fb+=text_el('CHAPA FLORESCER','ar600',12,300,350,POLLEN,'middle',4)
f2=fan(300,520,420,150,-165,-15,RED,fb)
save('fan_1.svg',600,560,f1); save('fan_2.svg',600,560,f2)

# ---------- POSTERS A3 (594x840) ----------
def poster_frame(art,W=594,H=840):
    shid,shf=shadow_filter(16); cid=uid('pc')
    o='<defs>%s<clipPath id="%s"><rect width="%s" height="%s"/></clipPath></defs>'%(shf,cid,W,H)
    o+='<rect width="%s" height="%s" fill="#000" opacity=".25" filter="url(#%s)" transform="translate(8 14)"/>'%(W,H,shid)
    o+='<g clip-path="url(#%s)">%s</g>'%(cid,art)
    return o
grid1,grf1=grain(.08,.8)
P1='<defs>%s</defs><rect width="594" height="840" fill="%s"/>'%(grf1,RED)
P1+=symbol(297,300,560,light(RED,.07))  # ghost big
P1+=symbol(297,250,250,CREAM,POLLEN)
P1+=text_el('Juntos a gente','fr900i',64,297,505,CREAM,'middle')
P1+=text_el('floresce.','fr900i',64,297,572,CREAM,'middle')
P1+=text_el('CHAPA FLORESCER · GRÊMIO ESTUDANTIL','ar600',13,297,622,CREAM,'middle',4)
P1+='<rect x="0" y="720" width="594" height="120" fill="%s"/>'%WINE
P1+=text_el('ELEIÇÃO [DATA]','arc800',30,48,790,POLLEN,'start',1)
P1+=text_el('VOTE CHAPA [Nº]','arc800',30,546,790,CREAM,'end',1)
P1+='<rect width="594" height="840" filter="url(#%s)"/>'%grid1
P2='<rect width="594" height="840" fill="%s"/>'%OFF
P2+=lily(412,330,420,POLLEN,'#C8641E',rotate=12)  # a pétala da direita sai pela sangria, sem tangenciar o corte
for i,t in enumerate(['Flo','res','cer.']):
    P2+=text_el(t,'fr900i',230,40,250+i*205,RED,'start',-4)
P2+=lockup_h(40,730,70,RED,POLLEN)
P2+=text_el('GRÊMIO ESTUDANTIL','ar600',12,554,775,RED,'end',3)
P3='<rect width="594" height="840" fill="%s"/>'%WINE
P3+=symbol(500,96,92,CREAM,POLLEN)
P3+=text_el('O que a gente','fr900i',52,48,120,CREAM,'start')
P3+=text_el('vai plantar:','fr900i',52,48,178,POLLEN,'start')
for i in range(4):
    y=262+i*102
    P3+='<line x1="48" x2="546" y1="%s" y2="%s" stroke="%s" stroke-opacity=".35"/>'%(y-40,y-40,CREAM)
    P3+=text_el('0%d'%(i+1),'arc800',40,48,y+8,POLLEN,'start',1)
    P3+=text_el('[Proposta — título curto]','ar600',22,120,y,CREAM,'start',0)
    P3+=text_el('[uma linha explicando a proposta]','ar400',15,120,y+26,light(WINE,.6),'start',0)
P3+='<line x1="48" x2="546" y1="630" y2="630" stroke="%s" stroke-opacity=".35"/>'%CREAM
P3+='<rect x="48" y="670" width="120" height="120" rx="6" fill="none" stroke="%s" stroke-dasharray="6 5"/>'%CREAM
P3+=text_el('[QR CODE]','ar600',12,108,735,CREAM,'middle',2)
P3+=lockup_h(200,690,80,CREAM,POLLEN)
for n,a in [('poster_1',P1),('poster_2',P2),('poster_3',P3)]:
    save(n+'.svg',610,860,poster_frame(a))
    save(n+'_flat.svg',594,840,a)
print('ok')
