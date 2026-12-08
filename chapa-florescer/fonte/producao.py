from mock import *
import os, shutil, re
# SAIDA: pasta onde os SVGs brutos (com máscaras) são gravados; arte_final.py achata depois.
R=os.environ.get('SAIDA', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))+'/'
for d in ['logo','artes/camisas','artes/ecobags','artes/bottons','artes/crachas','artes/cartazes']:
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
# costas A: prancheta folgada; arte_final.py recorta no limite da arte e fixa 260 mm de largura
mm('artes/camisas/A-raiz_costas_260mm_creme.svg',400,460,400,460,lockup_v(200,20,240,CREAM,None),'Raiz · costas · 260 mm de largura · 1 cor creme')
mm('artes/camisas/A-raiz_manga_90mm_creme.svg',90,8,90,8,text_el('GRÊMIO ESTUDANTIL','ar600',90/text_width('GRÊMIO ESTUDANTIL','ar600',1,0.3)*1,45,6.4,CREAM,'middle',90/text_width('GRÊMIO ESTUDANTIL','ar600',1,0.3)*0.3),'Raiz · manga · 90 mm · creme')
fw=text_width('Florescer','fr900i',1)
mm('artes/camisas/B-polen_frente_130mm.svg',138,26,138,26,text_el('Florescer','fr900i',130/fw,0,20,RED,'start')+'<circle cx="%s" cy="6" r="2.4" fill="%s"/>'%(f(130+5),POLLEN),'Pólen · frente · 130 mm · vermelho + pólen')
fs=320/text_width('floresce.','fr900i',1)
lh=fs*0.92
# 2 cores no silk: vermelho + pólen. A frase vaza o lírio com um respiro de 3 mm
# (cor da malha), para os estames vermelhos não encostarem nas letras vermelhas.
frase=''.join(text_el(t,'fr900i',fs,170,195-lh+fs*0.3+i*lh,RED,'middle') for i,t in enumerate(['Juntos','a gente','floresce.']))
halo=frase.replace('fill="%s"'%RED,'fill="#000" stroke="#000" stroke-width="6" stroke-linejoin="round"')
bb='<mask id="respiro" maskUnits="userSpaceOnUse" x="0" y="0" width="340" height="420"><rect width="340" height="420" fill="#fff"/>%s</mask>'%halo
bb+='<g mask="url(#respiro)">%s</g>'%lily(170,195,330,POLLEN,RED,rotate=8)
bb+=frase
bb+=text_el('CHAPA FLORESCER · GRÊMIO ESTUDANTIL','ar600',9,170,400,RED,'middle',2.4)
mm('artes/camisas/B-polen_costas_340x420mm.svg',340,420,340,420,bb,'Pólen · costas · 340 × 420 mm · silk 2 cores (vermelho + pólen) ou DTF')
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
 ('coletivo',CREAM,lambda R: symbol(0,-14.5,8.5,RED)+text_el('Florescer','fr900i',7.4,0,-2,RED,'middle',0)+text_el('é coletivo.','fr900i',6.6,0,5.6,RED,'middle',0)+''.join('<circle cx="%s" cy="14.5" r="0.55" fill="%s"/>'%(f(-3.6+k*1.45),POLLEN) for k in range(6)))]
for n,bg,fn in btns:
    body='<circle cx="28" cy="28" r="28" fill="%s"/>'%bg  # bleed/wrap to 56 mm
    body+='<g transform="translate(28 28)">%s</g>'%fn(22)
    mm('artes/bottons/botton-44mm_%s.svg'%n,56,56,56,56,body,'Botton 44 mm · arte de 56 mm (6 mm de dobra em volta) · face visível = círculo central de 44 mm · confirmar o gabarito da máquina')
# ---- ADESIVOS: cartela gerada em pecas_novas.py (com linha de corte CutContour) ----
# ---- CRACHÁS 54 x 86 mm (1 unit = 0.2 mm -> 270x430) + 2 mm bleed ----
for n,args in [('coordenacao_vermelho',(RED,CREAM,POLLEN,CREAM,RED,'PRESIDÊNCIA')),('equipe_creme',(OFF,RED,POLLEN,RED,CREAM,'COMUNICAÇÃO'))]:
    for sufixo,kw,tit in (('',{},'trocar NOME SOBRENOME e CARGO para cada pessoa'),
                          ('_sem-nome',{'name':'','role':''},'base sem nome: digitar na faixa o nome (Archivo Condensed ExtraBold, corpo 17 pt, caixa-alta) e o cargo (Archivo SemiBold, corpo 6 pt, caixa-alta espaçada)')):
        a=list(args)
        if 'role' in kw: a[5]=kw['role']
        bf=badge_front(*a,name=kw.get('name','NOME SOBRENOME'))
        body='<rect width="290" height="450" fill="%s"/>'%args[0]
        body+='<rect y="310" width="290" height="140" fill="%s"/>'%args[3]   # faixa entra na sangria
        body+='<g transform="translate(10 10)">%s</g>'%bf
        mm('artes/crachas/cracha-54x86mm_%s%s.svg'%(n,sufixo),58,90,290,450,body,'Crachá 54 × 86 mm + 2 mm de sangria (arte 58 × 90 mm) · corte 2 mm para dentro, cantos com raio de 3,2 mm · '+tit)
# ---- CARTAZES A3 + 3 mm bleed ----
for i in (1,2,3):
    a=open('out/poster_%d_flat.svg'%i).read(); inner=re.sub(r'^<svg[^>]*>|</svg>$','',a)
    sc=297/594
    body='<g transform="translate(3 3) scale(%s)">%s</g>'%(f(sc),inner)
    # extend background into bleed
    bgc={1:RED,2:OFF,3:WINE}[i]
    if i==1:  # faixa vinho de baixo também entra na sangria (lados e base)
        body='<rect x="0" y="363" width="303" height="63" fill="%s"/>'%WINE+body
    body='<rect width="303" height="426" fill="%s"/>'%bgc+body
    body='<defs><clipPath id="sangria"><rect width="303" height="426"/></clipPath></defs><g clip-path="url(#sangria)">%s</g>'%body
    mm('artes/cartazes/cartaz-A3_%d.svg'%i,303,426,303,426,body,'Cartaz A3 297 × 420 mm + 3 mm de sangria · campos [entre colchetes] a preencher')
    # versão base: sem os campos a preencher, para digitar os dados por cima (Canva, Inkscape)
    # os textos saem idênticos aos de products.py, então dá para tirá-los por substituição
    campos={1:[text_el('ELEIÇÃO [DATA]','arc800',30,48,790,POLLEN,'start',1),
               text_el('VOTE CHAPA [Nº]','arc800',30,546,790,CREAM,'end',1)],
            3:[text_el('[Proposta — título curto]','ar600',22,120,262+k*102,CREAM,'start',0) for k in range(4)]+
              [text_el('[uma linha explicando a proposta]','ar400',15,120,262+k*102+26,light(WINE,.6),'start',0) for k in range(4)]+
              ['<rect x="48" y="670" width="120" height="120" rx="6" fill="none" stroke="%s" stroke-dasharray="6 5"/>'%CREAM,
               text_el('[QR CODE]','ar600',12,108,735,CREAM,'middle',2)]}.get(i)
    if campos:
        base=body
        for c in campos:
            assert base.count(c)==1, 'campo não encontrado no cartaz %d'%i
            base=base.replace(c,'')
        mm('artes/cartazes/cartaz-A3_%d_base.svg'%i,303,426,303,426,base,'Cartaz A3 297 × 420 mm + 3 mm de sangria · base sem os campos: digitar os dados por cima (ver README)')
print('done')
