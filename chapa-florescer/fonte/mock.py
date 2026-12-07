from brand import *
import itertools
_id=itertools.count(1)
def uid(p='i'): return '%s%d'%(p,next(_id))

def hx(c): c=c.lstrip('#'); return tuple(int(c[i:i+2],16) for i in (0,2,4))
def mix(a,b,t):
    A,B=hx(a),hx(b); return '#%02x%02x%02x'%tuple(round(A[i]+(B[i]-A[i])*t) for i in range(3))
def dark(c,t): return mix(c,'#000000',t)
def light(c,t): return mix(c,'#ffffff',t)

def symbol(x,y,size,fg,acc=None,detail=True,rotate=0):
    s=size/224
    return '<g transform="translate(%s %s) rotate(%s) scale(%s)">%s</g>'%(f(x),f(y),f(rotate),f(s),symbol_svg_group(fg,acc,detail))

def lily(x,y,size,fg,acc=None,detail=True,rotate=0,bg=None):
    """lily only (no ring), size = diameter"""
    s=size/112
    acc=acc or fg
    mid=uid('lm'); st=''; ko=''
    for it in stamen_paths(detail):
        if it[0]=='curve':
            dd='M%sQ%s %s'%(P(it[1]),P(it[2]),P(it[3]))
            st+='<path d="%s" stroke="%s" stroke-width="2" stroke-linecap="round" fill="none"/>'%(dd,acc)
            ko+='<path d="%s" stroke="#000" stroke-width="5.6" stroke-linecap="round" fill="none"/>'%dd
        elif it[0]=='anther':
            a=(f(it[1]),f(it[2]),f(it[3]+62))
            st+='<ellipse cx="%s" cy="%s" rx="5.2" ry="2.3" transform="rotate(%s %s %s)" fill="%s"/>'%(a[0],a[1],a[2],a[0],a[1],acc)
            ko+='<ellipse cx="%s" cy="%s" rx="7" ry="4" transform="rotate(%s %s %s)" fill="#000"/>'%(a[0],a[1],a[2],a[0],a[1])
        else:
            st+='<circle r="%s" fill="%s"/>'%(f(it[3]),acc); ko+='<circle r="%s" fill="#000"/>'%f(it[3]+2.2)
    g='<mask id="%s" maskUnits="userSpaceOnUse" x="-70" y="-70" width="140" height="140"><rect x="-70" y="-70" width="140" height="140" fill="#fff"/>%s</mask>'%(mid,ko)
    g+='<path fill="%s" fill-rule="evenodd" mask="url(#%s)" d="%s"/>'%(fg,mid,lily_paths(detail))+st
    return '<g transform="translate(%s %s) rotate(%s) scale(%s)">%s</g>'%(f(x),f(y),f(rotate),f(s),g)

def figure(x,y,size,fg,rotate=0):
    """one person of the ring, normalized so head points up"""
    th=-90
    d=body_path(th); cx,cy=head(th); r=HEAD_R
    d+='M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 %s 0Z'%(f(cx-r),f(cy),f(r),f(r),f(2*r),f(r),f(r),f(-2*r))
    pts=[pol(r,th+a) for a,r in [(-34,83.5),(-19,86.4),(-5,88.4),(10.5,93.5),(20,78),(31,65.5),(20,66.2),(9.5,68.4),(-5,72.6),(-14,76.4),(-24,80.4)]]
    xs=[p[0] for p in pts]+[cx-r,cx+r]; ys=[p[1] for p in pts]+[cy-r,cy+r]
    bx=(min(xs)+max(xs))/2; by=(min(ys)+max(ys))/2; bw=max(max(xs)-min(xs),max(ys)-min(ys))
    s=size/bw
    return '<g transform="translate(%s %s) rotate(%s) scale(%s) translate(%s %s)"><path fill="%s" d="%s"/></g>'%(f(x),f(y),f(rotate),f(s),f(-bx),f(-by),fg,d)

def ring_only(x,y,size,fg):
    s=size/224
    return '<g transform="translate(%s %s) scale(%s)"><path fill="%s" fill-rule="evenodd" d="%s"/></g>'%(f(x),f(y),f(s),fg,ring_paths())

def heads_row(x,y,n,r,gap,fg):
    return ''.join('<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(f(x+i*gap),f(y),f(r),fg) for i in range(n))

def lockup_v(x,y,w,fg,acc=None):
    """vertical lockup, w = symbol width; returns markup; total height ~ w*1.55"""
    s=w/224
    g=symbol(x,y+w/2,w,fg,acc)
    g+=text_el('CHAPA','ar600',w*0.068,x,y+w*1.10,fg,'middle',w*0.032)
    g+=text_el('Florescer','fr900i',w*0.27,x,y+w*1.38,fg,'middle',0)
    return g

def lockup_h(x,y,h,fg,acc=None):
    """horizontal lockup, h=symbol height, (x,y)=top-left. width ~ h*2.7"""
    g=symbol(x+h/2,y+h/2,h,fg,acc)
    g+=text_el('CHAPA','ar600',h*0.12,x+h*1.13,y+h*0.40,fg,'start',h*0.05)
    g+=text_el('Florescer','fr900i',h*0.42,x+h*1.10,y+h*0.76,fg,'start',0)
    return g

def wordmark(x,y,size,fg,anchor='middle'):
    return text_el('Florescer','fr900i',size,x,y,fg,anchor,0)

# ---------------- shirts ----------------
def tee_geom(kind):
    if kind=='tee':
        return dict(nl=(224,48),nr=(376,48),fd=104,bd=64,sl=(130,74),sr=(470,74),
                    ol=(38,178),hl=(92,240),ul=(134,206),or_=(562,178),hr=(508,240),ur=(466,206),
                    bl=(136,624),br=(464,624),hem=632)
    else:
        return dict(nl=(232,44),nr=(368,44),fd=96,bd=60,sl=(98,96),sr=(502,96),
                    ol=(8,300),hl=(98,340),ul=(112,248),or_=(592,300),hr=(502,340),ur=(488,248),
                    bl=(106,664),br=(494,664),hem=672)

def tee_path(g):
    nl,nr,sl,sr=g['nl'],g['nr'],g['sl'],g['sr']
    d='M%s Q300 %s %s'%(P(nl),f(g['bd']-20),P(nr))  # top line (back neck) - collar drawn over
    d+='L%s'%P(sr)
    d+='Q%s %s %s'%(f((sr[0]+g['or_'][0])/2+18),f((sr[1]+g['or_'][1])/2-14),P(g['or_']))
    d+='L%s L%s'%(P(g['hr']),P(g['ur']))
    d+='Q%s %s %s'%(f(g['ur'][0]-4),f((g['ur'][1]+g['br'][1])/2),P(g['br']))
    d+='Q300 %s %s'%(f(g['hem']+8),P(g['bl']))
    d+='Q%s %s %s'%(f(g['ul'][0]+4),f((g['ul'][1]+g['bl'][1])/2),P(g['ul']))
    d+='L%s L%s'%(P(g['hl']),P(g['ol']))
    d+='Q%s %s %s Z'%(f((sl[0]+g['ol'][0])/2-18),f((sl[1]+g['ol'][1])/2-14),P(sl))
    return d

def tee(kind,view,color,prints='',sleeve='',label=True):
    g=tee_geom(kind); cid=uid('tc'); gid=uid('tg'); fid=uid('tf')
    body=tee_path(g)
    nl,nr=g['nl'],g['nr']
    isdark = sum(hx(color))<300
    o='<defs><clipPath id="%s"><path d="%s"/></clipPath>'%(cid,body)
    o+='<linearGradient id="%sx" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".2" stop-color="#000" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>'%gid
    o+='<linearGradient id="%sy" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>'%gid
    o+='<filter id="%s" x="-30%%" y="-30%%" width="160%%" height="160%%"><feGaussianBlur stdDeviation="7"/></filter>'%fid
    o+='<filter id="%ss" x="-20%%" y="-20%%" width="140%%" height="140%%"><feGaussianBlur stdDeviation="14"/></filter></defs>'%fid
    # drop shadow
    o+='<path d="%s" fill="#000" opacity=".18" transform="translate(8 16)" filter="url(#%ss)"/>'%(body,fid)
    o+='<path d="%s" fill="%s"/>'%(body,color)
    o+='<g clip-path="url(#%s)">'%cid
    o+=prints
    o+=sleeve
    # folds
    fold='#000'; hi='#fff'
    folds=[('M%s Q%s %s %s'%(P(g['ul']),f(g['ul'][0]+60),f(g['ul'][1]+70),'%s %s'%(f(g['ul'][0]+70),f(g['ul'][1]+170))),fold,.13,9),
           ('M%s Q%s %s %s'%(P(g['ur']),f(g['ur'][0]-50),f(g['ur'][1]+90),'%s %s'%(f(g['ur'][0]-40),f(g['ur'][1]+220))),fold,.11,9),
           ('M%s %s Q%s %s %s %s'%(f(g['bl'][0]+40),f(g['hem']-6),f(g['bl'][0]+90),f(g['hem']-60),f(g['bl'][0]+70),f(g['hem']-140)),fold,.09,8),
           ('M%s %s Q%s %s %s %s'%(f(g['br'][0]-70),f(g['hem']-4),f(g['br'][0]-110),f(g['hem']-80),f(g['br'][0]-150),f(g['hem']-120)),fold,.08,8),
           ('M%s Q%s %s %s'%('%s %s'%(f(g['ul'][0]+28),f(g['ul'][1]+40)),f(g['ul'][0]+85),f(g['ul'][1]+110),'%s %s'%(f(g['ul'][0]+96),f(g['ul'][1]+230))),hi,.07,10),
           ('M%s %s Q%s %s %s %s'%(f(g['ol'][0]+24),f(g['ol'][1]+8),f(g['ol'][0]+50),f(g['ol'][1]+20),f(g['hl'][0]+10),f(g['hl'][1]-6)),fold,.10,6)]
    for d,c,op,w in folds:
        o+='<path d="%s" stroke="%s" stroke-opacity="%s" stroke-width="%s" fill="none" stroke-linecap="round" filter="url(#%s)"/>'%(d,c,op,w,fid)
    o+='<rect width="600" height="700" fill="url(#%sx)"/><rect width="600" height="700" fill="url(#%sy)"/>'%(gid,gid)
    o+='</g>'
    st=light(color,.22) if isdark else dark(color,.18)
    # seams & stitches
    sl,sr=g['sl'],g['sr']
    o+='<path d="M%s L%s M%s L%s" stroke="%s" stroke-width="1.4" opacity=".7" fill="none"/>'%(P(nl),P(sl),P(nr),P(sr),dark(color,.22))
    # armhole seams
    o+='<path d="M%s Q%s %s %s" stroke="%s" stroke-width="1.3" opacity=".55" fill="none"/>'%(P(sl),f(sl[0]+14),f((sl[1]+g['ul'][1])/2),P(g['ul']),dark(color,.25))
    o+='<path d="M%s Q%s %s %s" stroke="%s" stroke-width="1.3" opacity=".55" fill="none"/>'%(P(sr),f(sr[0]-14),f((sr[1]+g['ur'][1])/2),P(g['ur']),dark(color,.25))
    # sleeve hem stitch
    def off(a,b,t,dx,dy): return (a[0]+(b[0]-a[0])*t+dx, a[1]+(b[1]-a[1])*t+dy)
    for (o1,h1,sgn) in [(g['ol'],g['hl'],1),(g['or_'],g['hr'],-1)]:
        u=g['ul'] if sgn==1 else g['ur']
        o+='<path d="M%s L%s" stroke="%s" stroke-width="1.1" stroke-dasharray="4 3" opacity=".8" fill="none"/>'%(P(off(o1,o1,0,sgn*9,-11)),P(off(h1,u,0.0,sgn*8,-14)),st)
    o+='<path d="M%s %s Q300 %s %s %s" stroke="%s" stroke-width="1.1" stroke-dasharray="4 3" opacity=".8" fill="none"/>'%(f(g['bl'][0]+2),f(g['hem']-22),f(g['hem']-14),f(g['br'][0]-2),f(g['hem']-22),st)
    # collar
    if view=='front':
        o+='<path d="M%s Q300 %s %s Q300 %s %s Z" fill="%s"/>'%(P(nl),f(g['bd']-12),P(nr),f(g['fd']),P(nl),dark(color,.38))
        if label:
            o+='<rect x="286" y="%s" width="28" height="13" rx="1.5" fill="%s" opacity=".9"/>'%(f(g['bd']+2),light(color,.75) if isdark else dark(color,.55))
        o+='<path d="M%s Q300 %s %s" stroke="%s" stroke-width="13" fill="none" stroke-linecap="round"/>'%(P(nl),f(g['fd']+12),P(nr),dark(color,.06))
        o+='<path d="M%s Q300 %s %s" stroke="%s" stroke-width="1" stroke-dasharray="3 2.5" fill="none" opacity=".8"/>'%((lambda a:'%s %s'%(f(a[0]+6),f(a[1]+11)))(nl),f(g['fd']+24),(lambda a:'%s %s'%(f(a[0]-6),f(a[1]+11)))(nr),st)
    else:
        o+='<path d="M%s Q300 %s %s" stroke="%s" stroke-width="12" fill="none" stroke-linecap="round"/>'%(P(nl),f(g['bd']-4),P(nr),dark(color,.06))
        o+='<path d="M%s Q300 %s %s" stroke="%s" stroke-width="1" stroke-dasharray="3 2.5" fill="none" opacity=".8"/>'%((lambda a:'%s %s'%(f(a[0]+4),f(a[1]+10)))(nl),f(g['bd']+6),(lambda a:'%s %s'%(f(a[0]-4),f(a[1]+10)))(nr),st)
    o+='<path d="%s" fill="none" stroke="%s" stroke-width="1.6" stroke-linejoin="round"/>'%(body,dark(color,.3))
    return o

def sleeve_text_left(g_kind,txt,color,key='ar600',width=52):
    """print along wearer's right sleeve (image left), parallel to hem"""
    g=tee_geom(g_kind); o1,h1=g['ol'],g['hl']; sl,ul=g['sl'],g['ul']
    mh=((o1[0]+h1[0])/2,(o1[1]+h1[1])/2); ms=((sl[0]+ul[0])/2,(sl[1]+ul[1])/2)
    cx=mh[0]+(ms[0]-mh[0])*0.32; cy=mh[1]+(ms[1]-mh[1])*0.32
    size=width/max(1,text_width(txt,key,1,0.3))
    ang=math.degrees(math.atan2(h1[1]-o1[1],h1[0]-o1[0]))
    return '<g transform="translate(%s %s) rotate(%s)">%s</g>'%(f(cx),f(cy),f(ang),text_el(txt,key,size,0,size*0.35,color,'middle',size*0.3))
def sleeve_mark_right(g_kind,markup_fn):
    g=tee_geom(g_kind); o1,h1=g['or_'],g['hr']; sr,ur=g['sr'],g['ur']
    cx=(o1[0]+h1[0]+sr[0]+ur[0])/4; cy=(o1[1]+h1[1]+sr[1]+ur[1])/4
    ang=math.degrees(math.atan2(h1[1]-o1[1],h1[0]-o1[0]))+180
    return '<g transform="translate(%s %s) rotate(%s)">%s</g>'%(f(cx),f(cy),f(ang),markup_fn())
