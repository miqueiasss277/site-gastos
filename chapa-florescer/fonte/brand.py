import math
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.varLib import instancer

import os
FD=os.environ.get('FONTS_DIR', os.path.join(os.path.dirname(__file__), 'fonts'))+'/'
RED='#7A0A12'; CREAM='#E9DAB0'; WINE='#3D0408'; POLLEN='#F2A23A'; ROSE='#F1C9C1'; INK='#1A0B0C'

def pol(r,deg):
    a=math.radians(deg); return (r*math.cos(a), r*math.sin(a))
def f(v): return ('%.2f'%v).rstrip('0').rstrip('.')
def P(p): return f(p[0])+' '+f(p[1])

def catmull(pts):
    """smooth open curve through pts -> list of cubic segments (c1,c2,end)"""
    n=len(pts); segs=[]
    ext=[pts[0]]+pts+[pts[-1]]
    for i in range(1,n):
        p0,p1,p2,p3=ext[i-1],ext[i],ext[i+1],ext[i+2]
        c1=(p1[0]+(p2[0]-p0[0])/6, p1[1]+(p2[1]-p0[1])/6)
        c2=(p2[0]-(p3[0]-p1[0])/6, p2[1]-(p3[1]-p1[1])/6)
        segs.append((c1,c2,p2))
    return segs

def body_path(th):
    # relative polar (deg, r) — redraw of the original figure, cleaned
    outer=[(-34,83.5),(-19,86.4),(-5,88.4),(10.5,93.5)]
    edge=[(10.5,93.5),(20,78),(31,65.5)]
    inner=[(31,65.5),(20,66.2),(9.5,68.4),(-5,72.6),(-14,76.4),(-24,80.4),(-34,83.5)]
    d=''
    for k,seq in enumerate([outer,edge,inner]):
        pts=[pol(r,th+a) for a,r in seq]
        if k==0: d+='M'+P(pts[0])
        for c1,c2,e in catmull(pts): d+='C'+P(c1)+' '+P(c2)+' '+P(e)
    return d+'Z'

def head(th): 
    c=pol(99.5,th); return c
HEAD_R=10.6
ANG=[-120+60*k for k in range(6)]

def ring_paths():
    d=''
    for th in ANG:
        d+=body_path(th)
        cx,cy=head(th); r=HEAD_R
        d+='M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 %s 0Z'%(f(cx-r),f(cy),f(r),f(r),f(2*r),f(r),f(r),f(-2*r))
    return d

def rot(p,deg):
    a=math.radians(deg); c,s=math.cos(a),math.sin(a); return (p[0]*c-p[1]*s, p[0]*s+p[1]*c)

def tepal(deg, L, W, spots=True):
    R=lambda p: rot(p,deg)
    b=(6.5,0)
    d='M'+P(R(b))+'C'+P(R((12,-W*0.9)))+' '+P(R((L*0.5,-W*1.12)))+' '+P(R((L*0.86,-W*0.35)))
    d+='Q'+P(R((L*0.97,-W*0.05)))+' '+P(R((L,W*0.32)))
    d+='Q'+P(R((L*0.9,W*0.32)))+' '+P(R((L*0.78,W*0.62)))
    d+='C'+P(R((L*0.55,W*1.05)))+' '+P(R((14,W*0.95)))+' '+P(R(b))+'Z'
    sp=[]
    if spots:
        for (x,y,r) in [(18,-2.4,1.5),(24,2.3,1.4),(30,-1.2,1.25)]:
            c=R((x*L/54,y*W/13.5)); sp.append((c,r))
    return d,sp

def lily_paths(detail=True):
    d=''; spots=[]
    for k,th in enumerate(ANG):
        outerT=(k%2==0)
        dd,sp=tepal(th+3, 55 if outerT else 50, 14 if outerT else 11.5, spots=detail)
        d+=dd; spots+=sp
    # spots as holes (same evenodd path)
    for (c,r) in spots:
        d+='M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 %s 0Z'%(f(c[0]-r),f(c[1]),f(r),f(r),f(2*r),f(r),f(r),f(-2*r))
    return d

def stamen_paths(detail=True):
    out=[]
    if not detail:
        return [('circle',0,0,5.5)]
    for th in ANG:
        a=th+33
        p0=pol(3,a-10); p1=pol(31,a+3); c=pol(17,a-7)
        out.append(('curve',p0,c,p1))
        out.append(('anther',p1[0],p1[1],a+4))
    out.append(('circle',0,0,4.2))
    return out

_mid=[0]
def symbol_svg_group(fg, accent=None, detail=True, bg=None):
    """symbol markup in a -112..112 box. stamens knocked out of tepals (mask) so they read in mono."""
    acc=accent or fg
    _mid[0]+=1; mid='stm%d'%_mid[0]
    st=''; ko=''
    for it in stamen_paths(detail):
        if it[0]=='curve':
            dd='M%sQ%s %s'%(P(it[1]),P(it[2]),P(it[3]))
            st+='<path d="%s" stroke="%s" stroke-width="2" stroke-linecap="round" fill="none"/>'%(dd,acc)
            ko+='<path d="%s" stroke="#000" stroke-width="5.6" stroke-linecap="round" fill="none"/>'%dd
        elif it[0]=='anther':
            el='<ellipse cx="%s" cy="%s" rx="%s" ry="%s" transform="rotate(%s %s %s)" fill="%s"/>'
            args=(f(it[1]),f(it[2]),f(it[3]+62),f(it[1]),f(it[2]))
            st+=el%(args[0],args[1],'5.2','2.3',args[2],args[3],args[4],acc)
            ko+=el%(args[0],args[1],'7','4',args[2],args[3],args[4],'#000')
        else:
            st+='<circle cx="0" cy="0" r="%s" fill="%s"/>'%(f(it[3]),acc)
            ko+='<circle cx="0" cy="0" r="%s" fill="#000"/>'%f(it[3]+2.2)
    s='<path fill="%s" fill-rule="evenodd" d="%s"/>'%(fg, ring_paths())
    s+='<mask id="%s" maskUnits="userSpaceOnUse" x="-120" y="-120" width="240" height="240"><rect x="-120" y="-120" width="240" height="240" fill="#fff"/>%s</mask>'%(mid,ko)
    s+='<path fill="%s" fill-rule="evenodd" mask="url(#%s)" d="%s"/>'%(fg,mid,lily_paths(detail))
    return s+st

# ---------- type to curves ----------
_fonts={}
def font(key):
    if key in _fonts: return _fonts[key]
    m={
     'fr900i':'fontsource-fraunces-5.3.1/package/files/fraunces-latin-900-italic.woff2',
     'fr900':'fontsource-fraunces-5.3.1/package/files/fraunces-latin-900-normal.woff2',
     'fr700':'fontsource-fraunces-5.3.1/package/files/fraunces-latin-700-normal.woff2',
     'fr600':'fontsource-fraunces-5.3.1/package/files/fraunces-latin-600-normal.woff2',
     'fr600i':'fontsource-fraunces-5.3.1/package/files/fraunces-latin-600-italic.woff2',
     'fr400i':'fontsource-fraunces-5.3.1/package/files/fraunces-latin-400-italic.woff2',
     'ar400':'fontsource-archivo-5.3.1/package/files/archivo-latin-400-normal.woff2',
     'ar600':'fontsource-archivo-5.3.1/package/files/archivo-latin-600-normal.woff2',
     'ar800':'fontsource-archivo-5.3.1/package/files/archivo-latin-800-normal.woff2',
    }
    if key in m:
        ft=TTFont(FD+m[key])
    elif key.startswith('arc'):  # condensed: arc<wght>
        w=int(key[3:])
        ft=TTFont(FD+'fontsource-variable-archivo-5.3.1/package/files/archivo-latin-wdth-normal.woff2')
        ft=instancer.instantiateVariableFont(ft,{'wght':w,'wdth':62})
    elif key.startswith('arw'):  # wide
        w=int(key[3:])
        ft=TTFont(FD+'fontsource-variable-archivo-5.3.1/package/files/archivo-latin-wdth-normal.woff2')
        ft=instancer.instantiateVariableFont(ft,{'wght':w,'wdth':125})
    _fonts[key]=ft; return ft

def text_width(txt,key,size,track=0):
    ft=font(key); cmap=ft.getBestCmap(); hm=ft['hmtx']; upm=ft['head'].unitsPerEm
    w=0
    for ch in txt:
        g=cmap.get(ord(ch)); 
        if g is None: g=cmap.get(32)
        w+=hm[g][0]*size/upm+track
    return w-track if txt else 0

def text_path(txt,key,size,x,y,anchor='start',track=0):
    ft=font(key); cmap=ft.getBestCmap(); gs=ft.getGlyphSet(); hm=ft['hmtx']; upm=ft['head'].unitsPerEm
    sc=size/upm; W=text_width(txt,key,size,track)
    if anchor=='middle': x-=W/2
    elif anchor=='end': x-=W
    d=''
    for ch in txt:
        g=cmap.get(ord(ch)) or cmap.get(32)
        pen=SVGPathPen(gs, ntos=lambda v: ('%.2f'%v).rstrip('0').rstrip('.'))
        tp=TransformPen(pen,(sc,0,0,-sc,x,y))
        gs[g].draw(tp); d+=pen.getCommands()
        x+=hm[g][0]*sc+track
    return d

def text_el(txt,key,size,x,y,fill,anchor='start',track=0,extra=''):
    return '<path fill="%s" d="%s"%s/>'%(fill,text_path(txt,key,size,x,y,anchor,track),extra)

def arc_text(txt,key,size,r,start_deg,fill,track=0,outside=True):
    """text along circle, centered at 0,0, centered on start_deg (top = -90)"""
    ft=font(key); cmap=ft.getBestCmap(); hm=ft['hmtx']; upm=ft['head'].unitsPerEm; sc=size/upm
    W=text_width(txt,key,size,track); total=math.degrees(W/r)
    a=start_deg-total/2 if outside else start_deg+total/2
    out=''
    for ch in txt:
        g=cmap.get(ord(ch)) or cmap.get(32); adv=hm[g][0]*sc
        mid=a+math.degrees((adv/2)/r)*(1 if outside else -1)
        d=text_path(ch,key,size,-adv/2,0)
        if outside:
            x,y=pol(r,mid); out+='<path fill="%s" transform="translate(%s %s) rotate(%s)" d="%s"/>'%(fill,f(x),f(y),f(mid+90),d)
        else:
            x,y=pol(r,mid); out+='<path fill="%s" transform="translate(%s %s) rotate(%s)" d="%s"/>'%(fill,f(x),f(y),f(mid-90),d)
        a+=math.degrees((adv+track)/r)*(1 if outside else -1)
    return out

def svg(w,h,body,vb=None):
    vb=vb or '0 0 %s %s'%(f(w),f(h))
    return '<svg xmlns="http://www.w3.org/2000/svg" width="%s" height="%s" viewBox="%s">%s</svg>'%(f(w),f(h),vb,body)
