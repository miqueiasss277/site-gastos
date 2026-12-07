# Vitral Finanças

Controle de gastos pessoais com cara de banco digital, feito em HTML, CSS e JavaScript puros. Roda direto no navegador, sem servidor, sem cadastro e sem bibliotecas externas: os dados ficam só no seu dispositivo.

- **Entradas fixas automáticas:** salário, bolsa, pensão, pró-labore ou transferência recorrente caem sozinhos no dia escolhido, todo mês.
- **Painel completo:** saldo consolidado, receitas e despesas do mês, economia, previsão de fechamento, gráficos e alertas.
- **Cartões, orçamentos, caixinhas, contas fixas e parcelas**, com exportação e importação em CSV e JSON.
- **Visual em vidro (glassmorphism) com alto contraste**, tema claro/escuro e cor de destaque à sua escolha, salvos automaticamente.

---

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Como rodar](#como-rodar)
3. [Como testar a recorrência mensal automática](#como-testar-a-recorrência-mensal-automática)
4. [Testes automatizados](#testes-automatizados)
5. [Estrutura do projeto](#estrutura-do-projeto)
6. [Dados, privacidade e segurança](#dados-privacidade-e-segurança)
7. [Publicar no GitHub e no GitHub Pages](#publicar-no-github-e-no-github-pages)
8. [Banco de dados e login (próximos passos)](#banco-de-dados-e-login-próximos-passos)

---

## Funcionalidades

### Visão geral (painel)
- Saldo atual consolidado de todas as contas, valor guardado em caixinhas e patrimônio.
- Receitas, despesas e economia do mês, com o que ainda está previsto até o fim do mês.
- **Previsão de fechamento:** saldo esperado no último dia do mês, somando créditos automáticos, contas fixas e faturas a vencer.
- Gráficos interativos (com dica ao passar o mouse e opção de ver como tabela):
  - **Fluxo de caixa** dia a dia (parte tracejada = projeção);
  - **Entradas × saídas** dos últimos 6 ou 12 meses;
  - **Despesas por categoria**, com marcação do orçamento de cada uma.
- **Alertas visuais** quando uma categoria atinge o limite definido (aviso a partir de 80%, configurável, e alerta ao estourar), faturas e contas perto do vencimento ou vencidas.
- Próximos 30 dias: créditos, contas e faturas previstos.

### Entradas fixas (recorrência mensal automática)
- Cadastre salário, bolsa, pensão, pró-labore, transferência recorrente ou qualquer outra entrada mensal.
- **Dia do crédito:** dia fixo (ex.: dia 5), N-ésimo dia útil (ex.: 5º dia útil) ou último dia útil do mês, considerando fins de semana e feriados nacionais (inclusive Carnaval, Sexta-feira Santa e Corpus Christi). Para dia fixo, você escolhe se a data é mantida, antecipada ou adiada quando cai em fim de semana ou feriado.
- **Ativar, pausar e reativar** a qualquer momento (meses pausados não são lançados).
- **Editar o valor** (vale para os próximos créditos; o histórico é mantido) e **mudar o dia** de crédito.
- **Aplicar retroativo:** se o dia do crédito já passou neste mês, você decide se o valor deste mês deve ser lançado agora. Escolhendo um mês inicial no passado, os meses anteriores também são lançados, cada um na sua data.
- **Histórico de créditos automáticos** por entrada, com data, valor e origem (automático ou manual); um crédito excluído por engano pode ser relançado dali.
- O motor nunca duplica um crédito e, se o app ficar fechado por meses, lança todos os meses que faltaram na data certa assim que for aberto.

### Lançamentos
- Receitas e despesas com valor, data, descrição, categoria, subcategoria, forma de pagamento (Pix, débito, crédito, dinheiro, boleto, transferência), conta, cartão e tags.
- **Anotações** e **lista de itens (checklist)** em cada lançamento, com valor opcional por item e soma automática.
- Descrições já usadas preenchem categoria, subcategoria e forma de pagamento como da última vez.
- **Filtros avançados:** período (mês, últimos 3 meses, ano, todo o período ou intervalo personalizado), tipo, categoria, forma de pagamento, conta ou cartão, tag, faixa de valor e “só com anotações”, além de ordenação.
- **Busca por palavra-chave** em descrição, anotações, itens da lista e tags (ignora acentos e maiúsculas).
- Editar, duplicar e excluir, com **desfazer**.

### Cartões de crédito
- Limite total, usado e disponível (parcelas futuras ocupam o limite até serem pagas).
- Fatura atual e próxima, dia de fechamento e de vencimento, melhor dia de compra.
- Faturas nomeadas pelo mês de vencimento (como nos bancos), pagamento total ou parcial e desfazer pagamento.
- Compras no crédito só saem do saldo da conta quando a fatura é paga.

### Orçamentos, caixinhas, contas fixas e parcelas
- **Orçamento mensal por categoria** com barra de progresso e status (percentual usado, atenção, no limite, estourado), mais um teto total do mês com o ritmo de gasto diário recomendado.
- **Caixinhas (metas):** objetivo, prazo, quanto guardar por mês, aportes e resgates com extrato. O valor guardado sai do saldo disponível da conta.
- **Contas fixas** (aluguel, internet, plano de celular...) com vencimento, marcação de pago e **débito automático** opcional.
- **Compras parceladas** com progresso “3 de 10”, valor restante e divisão exata em centavos (a diferença de arredondamento vai para a 1ª parcela).

### Relatórios e dados
- Resumo por período (últimos 12 meses ou por ano), taxa de poupança, médias mensais, melhor mês, categorias e formas de pagamento.
- **Exportar CSV** (padrão brasileiro: `;`, vírgula decimal, datas `dd/mm/aaaa`, abre direto no Excel e no Google Planilhas).
- **Importar CSV** de extrato bancário ou planilha (colunas Data e Valor bastam; o sinal define entrada ou saída), com prévia antes de importar.
- **Backup completo em JSON** e restauração, com prévia do conteúdo.

### Aparência
- Interface em vidro fosco com alto contraste e textos sempre legíveis.
- **Seletor de cor em tempo real:** 10 cores prontas ou qualquer cor livre; o app calcula as variações para manter o contraste exigido pela WCAG.
- Tema claro, escuro ou automático (segue o sistema) e três estilos de fundo (aurora, névoa, sólido). Tudo salvo automaticamente.
- Responsivo: barra lateral no computador e barra inferior com botão de novo lançamento no celular.
- Acessível: HTML5 semântico, navegação por teclado, atalhos (`N` novo lançamento, `/` busca, `Esc` fecha janelas), rótulos para leitores de tela e status sempre com ícone e texto, nunca só cor.

### Valores em Real sem erro de arredondamento
Todos os valores são guardados como **números inteiros de centavos**. Somas, saldos, parcelas e créditos automáticos nunca passam por ponto flutuante, e a formatação usa sempre o padrão brasileiro (`R$ 1.234,56`).

---

## Como rodar

Não há instalação nem etapa de build.

**Opção 1: abrir o arquivo.** Baixe o repositório e dê dois cliques em `index.html`. Funciona offline.

**Opção 2: servidor local** (recomendado durante o desenvolvimento):

```bash
python3 -m http.server 8000
# ou: npx serve .
```

Depois acesse <http://localhost:8000>.

No primeiro acesso, escolha entre:
- **Começar do zero:** informe o nome e o saldo atual da sua conta;
- **Explorar com dados de exemplo:** seis meses de movimentação fictícia para conhecer tudo (para começar de verdade depois: *Configurações → Apagar todos os dados*);
- **Restaurar um backup** JSON;
- **Trazer os dados do site antigo**, se houver dados da versão anterior (“Minhas finanças”) neste navegador.

---

## Como testar a recorrência mensal automática

### 1. Cadastre uma entrada fixa
1. Abra **Entradas fixas → Nova entrada fixa**.
2. Clique em uma sugestão (Salário, Bolsa, Pensão, Pró-labore...) ou digite o nome.
3. Informe o valor (ex.: `3.500,00`) e o dia do crédito (ex.: dia 5, ou 5º dia útil).
4. Confira a prévia com as próximas datas de crédito e clique em **Criar entrada fixa**.

### 2. Teste o retroativo
- Se o dia escolhido **já passou neste mês**, aparece a opção **Aplicar retroativo**:
  - marcada: o crédito deste mês é lançado na hora, na data em que deveria ter caído;
  - desmarcada: o primeiro crédito acontece no mês que vem (use quando o dinheiro já está no saldo informado).
- Para lançar meses passados, escolha um **Primeiro mês** anterior ao atual: cada mês é lançado na sua própria data, sem duplicar.

### 3. Avance o calendário com o modo de teste
Você não precisa esperar o próximo mês:

1. Vá em **Configurações → Modo de teste (simular data)**.
2. Escolha uma data depois do próximo dia de crédito (ex.: um mês à frente) e clique em **Simular esta data**.
3. O app abre uma **cópia temporária** dos seus dados com essa data como “hoje”: o crédito aparece sozinho, com um aviso, no extrato, no painel e no histórico da entrada fixa.
4. Use **+1 dia** e **+1 mês** no aviso amarelo do topo para continuar avançando. Pause, edite o valor ou mude o dia e veja o efeito nos meses seguintes.
5. Clique em **Sair do modo de teste**: seus dados reais voltam exatamente como estavam.

Também funciona pela URL, por exemplo `index.html?hoje=2027-01-07` (ou `http://localhost:8000/?hoje=2027-01-07`).

### 4. Outras situações para conferir
- **Pausar e reativar:** meses pausados não são lançados; ao reativar depois do dia do crédito, o app pergunta se o mês atual deve ser lançado.
- **Creditar agora:** se o dinheiro caiu antes do dia, use o botão do cartão da entrada; o crédito automático daquele mês não será lançado de novo.
- **Excluir um crédito automático** no extrato: ele não é recriado sozinho (pode ser relançado pelo histórico).
- **Contas fixas com débito automático** seguem a mesma lógica no vencimento.

---

## Testes automatizados

Requer [Node.js](https://nodejs.org/) 18 ou mais recente (sem dependências para instalar):

```bash
npm test
# equivale a: node --test
```

São 47 testes cobrindo, entre outros:
- dinheiro em centavos: formatação, leitura de valores digitados e divisão exata de parcelas (12 créditos de R$ 1.234,56 somam exatamente R$ 14.814,72);
- datas, feriados móveis e dias úteis;
- motor de recorrência: retroativo, pausa e retomada, edição de valor e de dia, app fechado por meses, mês final, regras de dia útil, crédito antecipado, sem duplicidade;
- faturas, limite do cartão, parcelamentos, orçamentos, previsão de fechamento e busca;
- validação de dados corrompidos, CSV (incluindo proteção contra fórmulas), backup JSON e migração do site anterior.

Os testes rodam também no GitHub Actions a cada push e pull request (`.github/workflows/tests.yml`).

---

## Estrutura do projeto

```
.
├── index.html              # Página única (HTML5 semântico, CSP)
├── assets/favicon.svg
├── css/
│   ├── base.css            # Tokens de cor, temas claro/escuro, tipografia
│   ├── layout.css          # Barra lateral, topo, grade, barra inferior (celular)
│   ├── components.css      # Cartões de vidro, botões, formulários, listas, janelas
│   └── charts.css          # Gráficos SVG e dicas
├── js/
│   ├── boot.js             # Aplica tema e cor antes da página aparecer
│   ├── core/               # Regras de negócio, sem acesso à tela (testáveis no Node)
│   │   ├── money.js        # Centavos e formatação em R$
│   │   ├── dates.js        # Datas, feriados e dias úteis
│   │   ├── schema.js       # Modelo de dados e validação
│   │   ├── finance.js      # Saldos, faturas, orçamentos, previsões, alertas
│   │   ├── recurring.js    # Motor de entradas fixas e débitos automáticos
│   │   ├── transactions.js # Lançamentos e parcelamentos
│   │   ├── store.js        # Estado, persistência (adaptador) e modo de teste
│   │   ├── legacy.js       # Migração do site anterior
│   │   ├── sample.js       # Dados de exemplo
│   │   └── util.js
│   ├── io/                 # CSV e backup JSON
│   ├── ui/                 # Componentes, gráficos, formulários, tema e cores
│   ├── views/              # Uma tela por arquivo
│   └── app.js              # Rotas, navegação, avisos e inicialização
├── tests/                  # Testes com node:test
├── docs/
│   ├── ARQUITETURA.md      # Decisões técnicas, modelo de dados, segurança
│   └── schema.sql          # Esquema relacional para uma versão com banco de dados
└── package.json            # Só para o comando npm test
```

---

## Dados, privacidade e segurança

- **Nada é enviado para servidores.** Os dados ficam no `localStorage` do navegador (chave `vitral:dados:v1`), com uma cópia de segurança automática a cada 12 horas. Se o arquivo principal estiver corrompido, o app recupera a cópia e avisa.
- Os dados **não passam de um aparelho para outro** e somem se o armazenamento do navegador for limpo: baixe um **backup JSON** de vez em quando (o app lembra você).
- **Proteção contra XSS:** tudo o que é digitado é tratado como texto ao montar a página, e uma *Content Security Policy* impede scripts externos ou embutidos.
- **Importações validadas:** backups e CSVs são reconstruídos campo a campo, com limites de tamanho e tipos conferidos; arquivos manipulados não quebram o app.
- **CSV seguro:** células que começam com `=`, `+`, `-`, `@` ou tabulação são neutralizadas na exportação para não virarem fórmulas no Excel.
- O app não pede número completo de cartão, senha ou código de segurança (no cartão, só os 4 últimos dígitos, opcional).

---

## Publicar no GitHub e no GitHub Pages

### Subir os arquivos para um repositório

Se estiver começando do zero, dentro da pasta do projeto:

```bash
git init
git add .
git commit -m "Vitral Finanças: controle de gastos pessoais"
git branch -M main
git remote add origin https://github.com/<seu-usuario>/<seu-repositorio>.git
git push -u origin main
```

Se o repositório já existe, basta `git add .`, `git commit -m "..."` e `git push`. Também dá para enviar pelo site do GitHub em **Add file → Upload files**, arrastando as pastas `assets`, `css`, `js`, `tests`, `docs` e os arquivos da raiz.

### Publicar o site
1. No repositório, abra **Settings → Pages**.
2. Em **Source**, escolha **Deploy from a branch**.
3. Selecione a branch `main` e a pasta `/ (root)` e clique em **Save**.
4. Em alguns minutos o site fica disponível em `https://<seu-usuario>.github.io/<seu-repositorio>/`.

O arquivo `.nojekyll` faz o GitHub Pages servir os arquivos como estão. Para usar um domínio próprio, configure-o em **Settings → Pages → Custom domain**.

---

## Banco de dados e login (próximos passos)

A gravação passa por um adaptador com quatro funções (`load`, `save`, `loadBackup`, `saveBackup`) em `js/core/store.js`. Para sincronizar entre aparelhos, basta trocar o adaptador do navegador por um que chame uma API com autenticação (por exemplo, Supabase, Firebase ou um backend próprio). O documento [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) descreve o caminho e [`docs/schema.sql`](docs/schema.sql) traz um esquema relacional pronto (PostgreSQL), com isolamento por usuário.

---

Feito com HTML, CSS e JavaScript, sem dependências.
