from mock import *
import os, shutil
os.makedirs('out',exist_ok=True)
def save(name,w,h,body): open('out/'+name,'w').write(svg(w,h,body))
OFF='#F3ECDD'
# hero vertical lockup on red
save('logo_hero.svg',800,800,'<rect width="800" height="800" fill="%s"/>'%RED+lockup_v(400,150,330,CREAM,POLLEN))
# refined on transparent for before/after (red bg to match)
save('logo_refined_tile.svg',600,600,'<rect width="600" height="600" fill="%s"/>'%RED+lockup_v(300,95,270,CREAM))
# variations
var=[('creme',RED,CREAM,None),('vermelho',CREAM,RED,None),('polen',WINE,CREAM,POLLEN),('rosa',ROSE,RED,None),('preto','#FFFFFF',INK,None),('branco',RED,'#FFFFFF',None)]
for n,bg,fg,acc in var:
    save('var_%s.svg'%n,400,400,'<rect width="400" height="400" fill="%s"/>'%bg+lockup_v(200,70,170,fg,acc))
# horizontal lockup
save('logo_h.svg',900,300,'<rect width="900" height="300" fill="%s"/>'%OFF+lockup_h(110,70,160,RED,POLLEN))
# reduced versions row (symbol full / reduced at decreasing sizes)
r='<rect width="900" height="300" fill="%s"/>'%CREAM
xs=[(110,180,True),(300,120,True),(440,80,False),(540,48,False),(612,30,False)]
for x,sz,det in xs:
    r+=symbol(x,140,sz,RED,None,det)
r+=text_el('completo','ar600',13,200,262,RED,'middle',1.5)+text_el('reduzido (abaixo de 25 mm)','ar600',13,540,262,RED,'middle',1.5)
r+='<line x1="400" x2="400" y1="50" y2="230" stroke="%s" stroke-opacity=".3" stroke-dasharray="4 4"/>'%RED
r+=lockup_h(690,108,64,RED)
save('logo_reduzido.svg',900,300,r)
# clear space diagram
c='<rect width="600" height="600" fill="%s"/>'%OFF
x0,y0,w=300,140,240
c+=lockup_v(x0,y0,w,RED)
# unit = head diameter = 2*10.6/224*w
u=2*10.6/224*w*2
top=y0; bot=y0+w*1.42; left=x0-w/2; right=x0+w/2
c+='<rect x="%s" y="%s" width="%s" height="%s" fill="none" stroke="%s" stroke-dasharray="5 4"/>'%(f(left-u),f(top-u),f(w+2*u),f(bot-top+2*u),POLLEN)
c+='<rect x="%s" y="%s" width="%s" height="%s" fill="none" stroke="%s" stroke-opacity=".35"/>'%(f(left),f(top),f(w),f(bot-top),RED)
c+='<circle cx="%s" cy="%s" r="%s" fill="%s" opacity=".9"/>'%(f(left-u/2),f(top-u/2),f(u/2),POLLEN)
c+=text_el('x = 2 cabeças','ar600',13,left-u,bot+u+28,RED,'start',1)
save('logo_protecao.svg',600,600,c)
# patterns
def tile(w,h,bg,content): return '<rect width="%s" height="%s" fill="%s"/>%s'%(w,h,bg,content)
pt=''
for j in range(5):
    for i in range(8):
        x=40+i*80+(40 if j%2 else 0); y=40+j*80
        pt+=figure(x,y,52,CREAM,rotate=(i*60+j*30)%360)
save('pat_pessoas.svg',640,400,tile(640,400,RED,pt))
pt=''
for j in range(4):
    for i in range(6):
        x=50+i*110+(55 if j%2 else 0); y=50+j*100
        pt+=lily(x,y,86,RED,POLLEN,rotate=(i*23+j*41)%60)
save('pat_lirio.svg',640,400,tile(640,400,OFF,pt))
import random; random.seed(6)
pt=''
for k in range(260):
    x=random.uniform(0,640); y=random.uniform(0,400); r=random.choice([2.2,3,3.8,5])
    pt+='<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(f(x),f(y),r,random.choice([POLLEN,POLLEN,CREAM]))
save('pat_polen.svg',640,400,tile(640,400,WINE,pt))
# ring texture big cropped
save('pat_anel.svg',640,400,tile(640,400,POLLEN,symbol(460,300,560,RED)+symbol(80,40,260,RED)))
# cover
cv='<rect width="1600" height="1000" fill="%s"/>'%RED
cv+=symbol(1180,500,1050,light(RED,.06))
cv+=symbol(1180,500,520,CREAM,POLLEN)
save('cover_art.svg',1600,1000,cv)
print('ok')
