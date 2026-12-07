# Chapa Florescer: identidade visual e coleção de campanha

Identidade do grêmio estudantil **Chapa Florescer**: redesenho do símbolo, sistema visual e uma coleção de 8 produtos (camisas, bottons, ecobags, crachás, cartazes, leques, adesivos e copos).

A apresentação completa, com mockups e explicações, está no canvas do Claude: <https://claude.ai/artifact/Se1d5LeXVJ7jKDANj25SBy>

## O que tem em cada pasta

| Pasta | Conteúdo | Uso |
|---|---|---|
| `logo/` | Símbolo, assinatura vertical, assinatura horizontal e símbolo reduzido, em 7 cores, com fundo transparente | Arquivos da marca para qualquer peça |
| `artes/` | Artes em **tamanho real (mm)** por produto | Base para a arte-final |
| `apresentacao/` | Mockups (desenhos técnicos com sombra) e a logo original | Apenas para aprovação: **não imprimir** |
| `fonte/` | Scripts Python que geram tudo | Para editar e gerar de novo |

## Paleta

| Cor | HEX | CMYK sugerido | Pantone a testar | Proporção |
|---|---|---|---|---|
| Vermelho Chapa | `#7A0A12` | C25 M100 Y90 K35 | 7623 C · 188 C | 45% |
| Creme Pétala | `#E9DAB0` | C8 M12 Y35 K0 | 7500 C · 7499 C | 30% |
| Vinho Raiz | `#3D0408` | C40 M95 Y80 K65 | 4975 C · 7421 C | 12% |
| Pólen | `#F2A23A` | C0 M42 Y85 K0 | 1375 C · 143 C | 8% |
| Rosa Lírio | `#F1C9C1` | C0 M24 Y18 K0 | 489 C · 7604 C | 5% |

> Os valores CMYK e Pantone são **pontos de partida**. Antes de produzir em quantidade, peça uma prova física à gráfica ou à estamparia e compare com um leque Pantone.

**Tipografia:** Fraunces Black Itálico (títulos e assinatura) e Archivo (textos, normal e condensada). As duas são gratuitas (licença OFL) e estão no Google Fonts. Nos SVGs todos os textos já estão **convertidos em curvas**, então não é preciso instalar as fontes para imprimir.

## Medidas das artes

| Arquivo | Medida | Técnica sugerida |
|---|---|---|
| `camisas/A-raiz_*` | Peito 90 mm · costas 260 mm · manga 90 mm | Silk 1 cor creme (frente pode ser bordada, usando o símbolo reduzido) |
| `camisas/B-polen_*` | Frente 130 mm · costas 340 × 420 mm | Silk 2 a 3 cores ou DTF |
| `camisas/C-selo_*` | Frente 220 mm · costas 320 mm | Silk 2 cores (creme + pólen) |
| `ecobags/*` | Área de 280 × 300 mm | Silk 1 cor |
| `bottons/*` | Face visível de 44 mm; fundo até 56 mm para a dobra | Impressão digital |
| `adesivos/*` | Cartela de 180 × 150 mm | Vinil ou couché, com meio-corte |
| `crachas/*` | 54 × 86 mm + 2 mm de sangria | PVC com impressão digital |
| `cartazes/*` | A3 (297 × 420 mm) + 3 mm de sangria | Digital CMYK, couché 150 g |

Copos e leques não têm arquivo de arte-final porque a área de impressão muda muito de fornecedor para fornecedor. Peça o gabarito e monte a arte com os elementos de `logo/` e o layout dos mockups.

## Checklist antes de mandar para a gráfica

- [ ] Preencher os campos `[entre colchetes]`: data da eleição, número da chapa, propostas e QR code.
- [ ] Trocar NOME SOBRENOME e o cargo em cada crachá.
- [ ] Apagar as linhas-guia azuis (corte do crachá e face visível do botton).
- [ ] **Bottons:** conferir o diâmetro de corte e a área de dobra no gabarito do fornecedor.
- [ ] **Adesivos:** criar a linha de corte (CutContour) seguindo a borda branca de cada adesivo, no Illustrator ou no RIP da gráfica.
- [ ] **Tecido escuro** (camisas Raiz e Selo, ecobag Roda): o silk precisa de base branca embaixo do creme e do pólen.
- [ ] **Máscaras:** os estames do lírio são recortados com máscara SVG. Algumas gráficas pedem que isso seja "expandido" (Objeto › Expandir / Pathfinder) antes de separar as cores.
- [ ] **Bordado:** usar só `logo/simbolo-reduzido_*`, com no mínimo 60 mm. Abaixo de 25 mm, use sempre a versão reduzida.

## Gerar os arquivos de novo

```bash
pip install fonttools brotli
npm pack @fontsource/fraunces @fontsource/archivo @fontsource-variable/archivo
# extraia os pacotes em fonte/fonts/ (ou indique o caminho com FONTS_DIR)
cd fonte && python3 shirts.py && python3 products.py && python3 logos.py && python3 producao.py
```

Os scripts foram escritos para a pasta em que foram criados: antes de rodar, confira os caminhos de saída em `producao.py`.
