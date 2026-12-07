from mock import *
import os, shutil, re
R='/home/user/site-gastos/chapa-florescer/'
for d in ['logo','artes/camisas','artes/ecobags','artes/bottons','artes/adesivos','artes/crachas','artes/cartazes','apresentacao']:
    os.makedirs(R+d,exist_ok=True)
def mm(name,wmm,hmm,vbw,vbh,body,title=''):
    t='<title>%s</title>'%title if title else ''
    open(R+name,'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="%smm" height="%smm" viewBox="0 0 %s %s">%s%s</svg>\n'%(f(wmm),f(hmm),f(vbw),f(vbh),t,body))
OFF='#F3ECDD'
# ---- LOGOS (transparent, 1 unit = 0.1 mm => symbol 100 mm reference) ----
cores={'creme':(CREAM,POLLEN),'vermelho':(RED,POLLEN),'vinho':(WINE,POLLEN),'preto':('#000000',None),'branco':('#FFFFFF',None),'creme-mono':(CREAM,None),'vermelho-mono':(RED,None)}
for n,(fg,acc) in cores.items():
    mm('logo/simbolo_%s.svg'%n,100,100,1000,1000,symbol(500,500,1000,fg,acc),'Chapa Florescer — símbolo')
    mm('logo/assinatura-vertical_%s.svg'%n,100,148,1000,1480,lockup_v(500,40,1000,fg,acc).replace('','') ,'Chapa Florescer — assinatura vertical')
    mm('logo/assinatura-horizontal_%s.svg'%n,180,64,1800,640,lockup_h(40,40,560,fg,acc),'Chapa Florescer — assinatura horizontal')
    mm('logo/simbolo-reduzido_%s.svg'%n,30,30,300,300,symbol(150,150,300,fg,None,False),'Chapa Florescer — símbolo reduzido (até 25 mm)')
# ---- CAMISAS (prints only, transparent; 1 unit = 1 mm) ----
mm('artes/camisas/A-raiz_frente-peito_90mm_creme.svg',90,90,90,90,symbol(45,45,90,CREAM,None),'Raiz · frente · peito esquerdo · 90 mm · 1 cor creme')
mm('artes/camisas/A-raiz_costas_260mm_creme.svg',260,370,260,370,lockup_v(130,0,260,CREAM,None),'Raiz · costas · 260 mm larg. · 1 cor creme')
mm('artes/camisas/A-raiz_manga_90mm_creme.svg',90,8,90,8,text_el('GRÊMIO ESTUDANTIL','ar600',90/text_width('GRÊMIO ESTUDANTIL','ar600',1,0.3)*1,45,6.4,CREAM,'middle',90/text_width('GRÊMIO ESTUDANTIL','ar600',1,0.3)*0.3),'Raiz · manga · 90 mm · creme')
fw=text_width('Florescer','fr900i',1)
mm('artes/camisas/B-polen_frente_130mm.svg',138,26,138,26,text_el('Florescer','fr900i',130/fw,0,20,RED,'start')+'<circle cx="%s" cy="6" r="2.4" fill="%s"/>'%(f(130+5),POLLEN),'Pólen · frente · 130 mm · vermelho + pólen')
fs=320/text_width('floresce.','fr900i',1)
lh=fs*0.92
bb=lily(170,195,330,POLLEN,'#C8641E',rotate=8)
for i,t in enumerate(['Juntos','a gente','floresce.']):
    bb+=text_el(t,'fr900i',fs,170,195-lh+fs*0.3+i*lh,RED,'middle')
bb+=text_el('CHAPA FLORESCER · GRÊMIO ESTUDANTIL','ar600',9,170,400,RED,'middle',2.4)
mm('artes/camisas/B-polen_costas_340x420mm.svg',340,420,340,420,bb,'Pólen · costas · 340 × 420 mm · silk 2-3 cores ou DTF')
def seal(cx,cy,Rr,fg,acc):
    s='<g transform="translate(%s %s)">'%(f(cx),f(cy))
    s+='<circle r="%s" fill="none" stroke="%s" stroke-width="%s"/>'%(f(Rr),fg,f(Rr*0.03))
    s+='<circle r="%s" fill="none" stroke="%s" stroke-width="%s"/>'%(f(Rr*0.70),fg,f(Rr*0.012))
    s+=arc_text('CHAPA FLORESCER','ar800',Rr*0.17,Rr*0.80,-90,fg,Rr*0.04)
    s+=arc_text('GRÊMIO ESTUDANTIL','ar600',Rr*0.12,Rr*0.80+Rr*0.12*0.72,90,fg,Rr*0.035,outside=False)
    for a in (180,0):
        x,y=pol(Rr*0.85,a); s+='<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(f(x),f(y),f(Rr*0.03),acc)
    return s+symbol(0,0,Rr*1.22,fg,acc)+'</g>'
mm('artes/camisas/C-selo_frente_220mm.svg',224,224,224,224,seal(112,112,110,CREAM,POLLEN),'Selo · frente · 220 mm · creme + pólen (base branca em tecido escuro)')
Rr=560; tr=0.04
fsz=300/(text_width('FLORESCER','arc900',1,tr)+0.0)
fsz=fsz*0.93
cb='<g transform="translate(160 %s)">'%f(Rr+fsz*0.78)+arc_text('FLORESCER','arc900',fsz,Rr,-90,CREAM,fsz*tr)+'</g>'
cb+=symbol(160,240,130,CREAM,POLLEN)+text_el('JUNTOS A GENTE FLORESCE','ar600',12,160,345,CREAM,'middle',4.2)
mm('artes/camisas/C-selo_costas_320mm.svg',320,360,320,360,cb,'Selo · costas · 320 mm · creme + pólen')
# ---- ECOBAGS (280 x 300 mm print area) ----
e1=lily(140,100,170,RED)+text_el('Aqui dentro','fr900i',38,140,232,RED,'middle')+text_el('tem semente.','fr900i',38,140,272,RED,'middle')+text_el('CHAPA FLORESCER','ar600',8.5,140,294,RED,'middle',3)
mm('artes/ecobags/ecobag-semente_280x300mm_1cor-vermelho.svg',280,300,280,300,e1,'Ecobag Semente · 1 cor vermelho')
e2=ring_only(140,150,280,CREAM)+text_el('florescer','fr900i',26,140,148,CREAM,'middle')+text_el('é coletivo.','fr900i',26,140,176,CREAM,'middle')
mm('artes/ecobags/ecobag-roda_280x300mm_1cor-creme.svg',280,300,280,300,e2,'Ecobag Roda · 1 cor creme')
# ---- BOTTONS (44 mm visible + 6 mm wrap guide) ----
from products import badge_front
btns=[('simbolo',RED,lambda R: symbol(0,0,R*1.45,CREAM,POLLEN)),
 ('eu-floresco',POLLEN,lambda R: text_el('eu','fr900i',R*0.42,0,-R*0.08,RED,'middle')+text_el('floresço','fr900i',R*0.42,0,R*0.32,RED,'middle')+heads_row(-R*0.25,R*0.58,6,R*0.035,R*0.1,RED)),
 ('lirio',CREAM,lambda R: lily(0,0,R*1.5,RED,POLLEN,rotate=10)),
 ('slogan',WINE,lambda R: arc_text('JUNTOS A GENTE FLORESCE · JUNTOS A GENTE FLORESCE · ','ar600',R*0.104,R*0.80,-90,CREAM,R*0.028)+symbol(0,0,R*1.0,CREAM,POLLEN)),
 ('pessoa',ROSE,lambda R: figure(0,R*0.04,R*1.25,RED))]
for n,bg,fn in btns:
    body='<circle cx="28" cy="28" r="28" fill="%s"/>'%bg  # bleed/wrap to 56 mm
    body+='<g transform="translate(28 28)">%s</g>'%fn(22)
    body+='<circle cx="28" cy="28" r="22" fill="none" stroke="#00AEEF" stroke-width="0.15" stroke-dasharray="1 0.7"/>'
    mm('artes/bottons/botton-44mm_%s.svg'%n,56,56,56,56,body,'Botton 44 mm · linha azul = face visível (remover antes de imprimir) · fundo até 56 mm para dobra — confirmar gabarito')
# ---- ADESIVOS cartela 180 x 150 mm with cut line ----
art=open('out/stickers_art.svg').read()
inner=re.sub(r'^<svg[^>]*>|</svg>$','',art)
# cut contour: same white border shapes, outlined in magenta
cut=re.findall(r'<path d="[^"]*" fill="#fff" stroke="#fff"[^>]*/>|<g transform="translate\([^)]*\) scale\([^)]*\)"><path fill-rule="evenodd" d="[^"]*" fill="#fff"[^>]*/></g>',inner)
s=180/900
body='<rect width="180" height="150" fill="#FFFFFF"/><g transform="translate(0 2) scale(%s)">%s</g>'%(f(s),inner)
mm('artes/adesivos/cartela-adesivos_180x150mm.svg',180,150,180,150,body,'Cartela de adesivos · arte (a linha de corte segue a borda branca de cada adesivo: gerar CutContour no RIP/Illustrator)')
# ---- CRACHÁS 54 x 86 mm (1 unit = 0.2 mm -> 270x430) + 2 mm bleed ----
for n,args in [('coordenacao_vermelho',(RED,CREAM,POLLEN,CREAM,RED,'PRESIDÊNCIA')),('equipe_creme',(OFF,RED,POLLEN,RED,CREAM,'COMUNICAÇÃO'))]:
    bf=badge_front(*args)
    body='<g transform="translate(10 10)">%s</g>'%bf
    body='<rect width="290" height="450" fill="%s"/>'%args[0]+body
    body+='<rect x="10" y="10" width="270" height="430" rx="16" fill="none" stroke="#00AEEF" stroke-width="0.8" stroke-dasharray="4 3"/>'
    mm('artes/crachas/cracha-54x86mm_%s.svg'%n,58,90,290,450,body,'Crachá 54 × 86 mm + 2 mm de sangria · linha azul = corte (remover) · NOME e CARGO são campos editáveis')
# ---- CARTAZES A3 + 3 mm bleed ----
for i in (1,2,3):
    a=open('out/poster_%d_flat.svg'%i).read(); inner=re.sub(r'^<svg[^>]*>|</svg>$','',a)
    sc=297/594
    body='<g transform="translate(3 3) scale(%s)">%s</g>'%(f(sc),inner)
    # extend background into bleed
    bgc={1:RED,2:OFF,3:WINE}[i]
    body='<rect width="303" height="426" fill="%s"/>'%bgc+body
    mm('artes/cartazes/cartaz-A3_%d.svg'%i,303,426,303,426,body,'Cartaz A3 297 × 420 mm + 3 mm de sangria · campos [entre colchetes] a preencher')
# presentation mockups
for fn in os.listdir('out'):
    if fn.endswith('.svg') and not fn.endswith('_flat.svg') and fn!='stickers_art.svg':
        shutil.copy('out/'+fn,R+'apresentacao/'+fn)
print('done')
