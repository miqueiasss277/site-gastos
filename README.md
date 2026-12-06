# Minhas finanças

Site para controlar despesas, renda e metas de economia. Funciona direto no navegador, sem servidor e sem cadastro.

## O que dá para fazer

- **Despesas:** lançar gastos com categoria e forma de pagamento, definir um orçamento mensal, ver o gráfico do mês, a projeção de quanto o mês vai fechar e o total por categoria.
- **Renda:** registrar salário, bolsa, freelas e outras entradas, ver quanto sobra depois das despesas e das metas e comparar renda com despesas nos últimos 6 meses.
- **Metas:** criar metas de economia (com prazo, se quiser), guardar e retirar dinheiro e ver quanto guardar por mês para cumprir o prazo.
- **Despesas e rendas fixas:** o site avisa quando uma despesa ou renda fixa do mês anterior ainda não foi lançada no mês atual.

## Onde ficam os dados

Tudo fica salvo no `localStorage` do navegador do aparelho onde o site é usado. Nada é enviado para a internet.

- Os dados não passam de um aparelho para outro.
- Se os dados do navegador forem limpos, tudo some. Use **Baixar backup** de vez em quando e **Restaurar** para recuperar.
- **Planilha (CSV)** exporta despesas e renda para abrir no Excel ou no Google Planilhas.

## Como usar

O site inteiro está em `index.html`. Abra o arquivo no navegador ou publique com o GitHub Pages:

1. No repositório, vá em **Settings → Pages**.
2. Em **Source**, escolha **Deploy from a branch**, selecione a branch e a pasta onde está o `index.html` e salve.
3. Depois de alguns minutos, o site fica disponível em `https://<seu-usuario>.github.io/<nome-do-repositorio>/`.
