from mock import *
# scale: tee chest (136..464 = 328u) ~ 52cm -> 1cm = 6.3u ; oversized chest 380u ~ 60cm -> 6.3u
CM=6.3
def save(name,w,h,body): open('out/'+name,'w').write(svg(w,h,body))
import os; os.makedirs('out',exist_ok=True)

# A — RAIZ (tradicional vermelha)
A_front=tee('tee','front',RED, symbol(300+82,190,9*CM,CREAM), sleeve_text_left('tee','GRÊMIO ESTUDANTIL',CREAM,'ar600',9*CM))
A_back=tee('tee','back',RED, lockup_v(300,150,26*CM,CREAM),'')
# B — PÓLEN (oversized off-white)
OFF='#F3ECDD'
bprint=lily(300,330,40*CM,POLLEN,'#C8641E',rotate=8)
bt=''
yy=262
for i,(t,sz) in enumerate([('Juntos',78),('a gente',78),('floresce.',78)]):
    bt+=text_el(t,'fr900i',sz,300,yy+i*74,RED,'middle',0)
B_front=tee('over','front',OFF, text_el('Florescer','fr900i',30,300,190,RED,'middle',0)+'<circle cx="%s" cy="174" r="4.5" fill="%s"/>'%(f(300+text_width('Florescer','fr900i',30)/2+8),POLLEN),
            sleeve_mark_right('over',lambda: heads_row(-25,0,6,3.2,10,RED)))
B_back=tee('over','back',OFF, bprint+bt+ text_el('CHAPA FLORESCER · GRÊMIO ESTUDANTIL','ar600',10,300,600,RED,'middle',3.2), '')
# C — SELO (vinho)
def seal(cx,cy,R,fg,acc):
    s='<g transform="translate(%s %s)">'%(f(cx),f(cy))
    s+='<circle r="%s" fill="none" stroke="%s" stroke-width="%s"/>'%(f(R),fg,f(R*0.03))
    s+='<circle r="%s" fill="none" stroke="%s" stroke-width="%s"/>'%(f(R*0.70),fg,f(R*0.012))
    s+=arc_text('CHAPA FLORESCER','ar800',R*0.17,R*0.80,-90,fg,R*0.04)
    s+=arc_text('GRÊMIO ESTUDANTIL','ar600',R*0.12,R*0.80+R*0.12*0.72,90,fg,R*0.035,outside=False)
    for a in (180,0):
        x,y=pol(R*0.85,a); s+='<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(f(x),f(y),f(R*0.03),acc)
    s+=symbol(0,0,R*1.22,fg,acc)
    return s+'</g>'
C_front=tee('tee','front',WINE, seal(300,250,11*CM,CREAM,POLLEN), sleeve_text_left('tee','Florescer',CREAM,'fr900i',8*CM))
cb=''
cb+=arc_text('FLORESCER','arc900',66,520,-90,CREAM,3)
C_back=tee('tee','back',WINE, '<g transform="translate(300 690)">'+cb+'</g>'+symbol(300,330,13*CM,CREAM,POLLEN)+text_el('JUNTOS A GENTE FLORESCE','ar600',10,300,450,CREAM,'middle',3.5),'')
for n,b in [('A_front',A_front),('A_back',A_back),('B_front',B_front),('B_back',B_back),('C_front',C_front),('C_back',C_back)]:
    save('shirt_%s.svg'%n,600,700,b)
sheet=''
for i,n in enumerate(['A_front','A_back','B_front','B_back','C_front','C_back']):
    sheet+='<image href="out/shirt_%s.svg" x="%d" y="%d" width="600" height="700"/>'%(n,(i%2)*620,(i//2)*720)
open('sheet_shirts.svg','w').write(svg(1240,2160,'<rect width="1240" height="2160" fill="#EFEBE4"/>'+sheet))
