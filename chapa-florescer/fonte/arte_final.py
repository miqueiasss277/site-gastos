#!/usr/bin/env python3
"""Gera todas as artes-finais da Chapa Florescer (logo/ e artes/).

1. producao.py (que importa products.py) grava os SVGs brutos, com máscaras,
   numa pasta temporária;
2. pecas_novas.py gera cartela de adesivos, copos, leques e fundos com os grafismos;
3. achatar.py converte tudo em formas chapadas por cor, recorta o que precisa
   e grava no repositório.

Uso: python3 fonte/arte_final.py
Requer: pip install skia-pathops fonttools  (as fontes ficam em tipografia/)
"""
import os
import sys
import subprocess
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)

import achatar  # noqa: E402


def gravar(rel, texto):
    destino = os.path.join(RAIZ, rel)
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    with open(destino, 'w', encoding='utf-8') as fh:
        fh.write(texto)


def achatar_arquivo(bruto_txt, rel, **kw):
    out, warns, cores, info = achatar.flatten_svg(bruto_txt, **kw)
    gravar(rel, out)
    msg = '%-62s %s' % (rel, ', '.join(cores))
    if warns:
        msg += '  [%s]' % '; '.join(sorted(set(warns)))
    print(msg)
    return info


def linha_de_corte(pecas):
    """pecas: [(svg_bruto, transform)] -> camada CutContour com o contorno externo
    (e os vazados grandes) de cada adesivo."""
    caminhos = []
    for txt, tr in pecas:
        _, fl = achatar.layers_of(txt)
        sil = achatar.union_all([g for c, g in fl.layers])
        for cont in sil.contours:
            if cont.area < 400:      # menos de 16 mm² (unidade 0,2 mm): não vale cortar
                continue
            caminhos.append(achatar.path_d(cont.transform(*tr)))
    return ('<g id="CutContour"><path fill="none" stroke="#FF00FF" stroke-width="0.1" d="%s"/></g>'
            % ' '.join(caminhos))


def main():
    tmp = tempfile.mkdtemp(prefix='florescer-')
    bruto = os.path.join(tmp, 'bruto')
    env = dict(os.environ, PYTHONPATH=AQUI, SAIDA=bruto)
    subprocess.run([sys.executable, os.path.join(AQUI, 'producao.py')], cwd=tmp, env=env, check=True)

    # 1) tudo o que producao.py gerou
    for pasta, _, arquivos in sorted(os.walk(bruto)):
        for nome in sorted(arquivos):
            if not nome.endswith('.svg'):
                continue
            caminho = os.path.join(pasta, nome)
            rel = os.path.relpath(caminho, bruto)
            txt = open(caminho, encoding='utf-8').read()
            kw = {}
            if rel == 'artes/camisas/A-raiz_costas_260mm_creme.svg':
                kw = dict(crop=True, width_mm=260)
            achatar_arquivo(txt, rel, **kw)

    os.chdir(tmp)
    import pecas_novas as pn

    # 2) cartela de adesivos com linha de corte
    tit = ('Cartela de adesivos 180 × 150 mm · 8 adesivos · meio-corte pela camada CutContour '
           '(linha magenta: atribuir à cor especial CutContour no RIP; não imprimir) · '
           'branco = sem tinta em vinil branco')
    pecas = [(pn.sticker_svg(n, w, h, m), (0.2, 0, 0, 0.2, pn.POS[n][0] * 0.2, pn.POS[n][1] * 0.2))
             for n, w, h, m in pn.stickers()]
    achatar_arquivo(pn.cartela_bruta(tit), 'artes/adesivos/cartela-adesivos_180x150mm.svg',
                    extra=linha_de_corte(pecas))

    # 3) copos: recorta no limite da arte e põe a medida real no nome
    for kind, cor, desc in (('vermelho', 'creme', 'símbolo + FLORESCER na vertical'),
                            ('claro', 'vermelho', 'lírio + frase')):
        txt = pn.copo_bruto(kind, '')
        _, fl = achatar.layers_of(txt)
        x0, y0, x1, y1 = achatar.bounds_of([g for c, g in fl.layers])
        w, h = round(x1 - x0), round(y1 - y0)
        tit = ('Copo long drink 350 ml (%s) · %s · arte de %d × %d mm · silk 1 cor %s · '
               'ajustar ao gabarito do fornecedor' % (kind, desc, w, h, cor))
        rel = 'artes/copos/copo-%s_%dx%dmm_1cor-%s.svg' % (kind, w, h, cor)
        achatar_arquivo(txt, rel, title=tit, crop=True)

    # 4) leques
    for kind, desc in (('creme', 'lírio'), ('vermelho', 'frase')):
        tit = ('Leque de tecido · %s · aberto ~46 cm (raio 88 a 238 mm, 152°) · 3 mm de sangria · '
               'linha magenta = faca/corte (não imprimir) · confirmar gabarito do fornecedor' % desc)
        achatar_arquivo(pn.leque_bruto(kind, tit), 'artes/leques/leque-%s_tecido-46cm.svg' % kind)
    # 5) grafismos: fundos digitais 1080 x 1920 px
    for nome, desc in (('multidao', 'Multidão · pessoas creme sobre vermelho'),
                       ('jardim', 'Jardim · lírios vermelhos sobre off-white'),
                       ('polen', 'Pólen · pontos pólen e creme sobre vinho'),
                       ('recorte', 'Recorte · símbolo ampliado em vermelho sobre pólen')):
        tit = ('Fundo com grafismo %s · 1080 × 1920 px (story) · para post, recortar em 4:5 ou 1:1 · '
               'uso digital (Canva, redes)' % desc)
        achatar_arquivo(pn.grafismo_bruto(nome, tit), 'artes/grafismos/fundo-%s_1080x1920.svg' % nome)
    print('pronto:', RAIZ)


if __name__ == '__main__':
    main()
