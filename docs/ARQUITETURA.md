# Arquitetura do Vitral Finanças

Este documento explica como o app está organizado, as decisões técnicas e o caminho para uma versão com banco de dados e login.

## 1. Princípios

- **Zero dependências e zero build.** HTML, CSS e JavaScript puros. O projeto abre com dois cliques em `index.html` (inclusive em `file://`, offline) e publica no GitHub Pages sem configuração.
- **Regras de negócio separadas da tela.** Tudo o que calcula dinheiro, datas, faturas e recorrências fica em `js/core/` e não toca no DOM. Esses módulos rodam no navegador e no Node, onde são testados (`npm test`).
- **Dinheiro em centavos inteiros.** Nenhum valor monetário passa por ponto flutuante.
- **Dados só no dispositivo**, com validação rigorosa de tudo o que é carregado ou importado.

## 2. Camadas e módulos

Os arquivos são scripts clássicos (não módulos ES), carregados em ordem pelo `index.html`. Cada um é uma função autoexecutável que registra sua API em um único objeto global, `globalThis.Vitral`. Isso evita bundler, funciona em `file://` (onde módulos ES são bloqueados pelo navegador) e permite que os testes carreguem os mesmos arquivos com `require`.

| Camada | Pasta | Responsabilidade |
|---|---|---|
| Núcleo | `js/core/` | `money` (centavos e formatação), `dates` (calendário, feriados, dias úteis), `schema` (modelo e validação), `finance` (saldos, faturas, orçamentos, previsão, alertas, filtros), `recurring` (motor automático), `transactions` (lançamentos e parcelas), `store` (estado e persistência), `legacy` (migração), `sample` (dados de exemplo) |
| Entrada/saída | `js/io/` | `csv` (exportação/importação no padrão brasileiro) e `backup` (JSON) |
| Interface | `js/ui/` | `dom` (template seguro, janelas, avisos), `icons`, `color` (contraste WCAG), `theme`, `charts` (SVG), `ui` (componentes), `forms` (formulário de lançamento), `dataio` (botões de exportar/importar) |
| Telas | `js/views/` | Uma tela por arquivo: painel, lançamentos, entradas fixas, cartões, orçamentos, caixinhas, contas e parcelas, relatórios, configurações |
| Aplicação | `js/app.js` | Rotas (`#/painel`, `#/lancamentos`...), navegação, avisos do topo, motor automático, boas-vindas e atalhos |

`js/boot.js` roda no `<head>` e aplica tema e cor de destaque antes da primeira pintura, evitando o “piscar” de cores.

### Fluxo de dados

1. `Store.init()` carrega e valida (`schema.normalize`) os dados salvos.
2. `app.runEngine()` executa o motor de lançamentos automáticos (ver seção 5) e grava.
3. Cada tela recebe um contexto (`state`, `today`, mês selecionado, mapas de categorias e contas) e desenha seu conteúdo em um contêiner novo, de modo que os ouvintes de eventos da tela anterior são descartados junto.
4. Toda alteração passa por `Store.commit(mutator, { undo })`: aplica a mudança, grava, guarda uma cópia para o botão **Desfazer** e avisa a interface, que redesenha a tela atual preservando rolagem e foco.
5. O motor roda de novo a cada minuto, quando a aba volta a ficar visível e na virada do dia. Alterações feitas em outra aba chegam pelo evento `storage`.

## 3. Dinheiro

- Valores são inteiros em centavos (`R$ 1.234,56` = `123456`), limitados a `MAX_CENTS` (R$ 100 bilhões).
- `money.parse` entende os formatos digitados por pessoas (`1.234,56`, `1234,56`, `R$ 1.234,56`, `-23,90`, `1,234.56`) e devolve `null` para entradas inválidas.
- `money.format` usa sempre o padrão brasileiro, com sinal opcional e versão compacta para eixos de gráfico.
- **Parcelas:** `money.split` divide o total em N partes inteiras; a diferença de centavos vai para a primeira parcela, então a soma é sempre exatamente o total (ex.: R$ 100,00 em 3x = 33,34 + 33,33 + 33,33).

## 4. Datas e calendário

- Datas são strings `AAAA-MM-DD` e meses `AAAA-MM`, comparáveis como texto e sem problemas de fuso horário.
- `dates.clock.today()` centraliza a data atual; o **modo de teste** troca essa data sem mexer no relógio do sistema.
- Feriados nacionais fixos e móveis (calculados a partir da Páscoa: Carnaval, Sexta-feira Santa, Corpus Christi), incluindo o Dia da Consciência Negra a partir de 2024. Com eles, o app calcula dias úteis bancários (`nthBusinessDay`, `lastBusinessDay`) e ajustes de fim de semana/feriado (manter, antecipar, adiar).

## 5. Motor de lançamentos automáticos (`js/core/recurring.js`)

Cada **entrada fixa** tem uma regra de data (`fixed` dia N, `business` N-ésimo dia útil, `lastBusiness` último dia útil, mais o ajuste `none`/`before`/`after`), um mês inicial (`startMonth`), um mês final opcional (`endMonth`) e um **histórico** com um registro por mês creditado.

`run(state, today)` percorre, para cada entrada ativa, os meses de `startMonth` até o mês seguinte ao atual e cria a receita de todo mês que:

1. ainda não está no histórico,
2. está dentro do período (até `endMonth`, se houver), e
3. tem data de crédito menor ou igual a hoje.

Consequências dessa regra simples:

- **Idempotente:** rodar várias vezes nunca duplica um crédito, porque cada mês fica registrado no histórico.
- **App fechado por meses:** ao abrir, cada mês que faltou é lançado na sua própria data.
- **Retroativo:** ao criar a entrada, o mês inicial efetivo depende da escolha. Com “aplicar retroativo”, os meses cujo dia já passou são lançados na hora; sem ele, `startMonth` avança até o primeiro mês cujo crédito ainda vai acontecer.
- **Pausar:** a entrada fica inativa e é ignorada pelo motor. **Reativar** move o início para não lançar os meses pausados; se o dia deste mês já passou, a pessoa escolhe se ele entra.
- **Editar valor ou dia:** vale para os próximos créditos; o histórico guarda o valor e a data de cada mês já lançado. Ao mudar o dia com retroativo, o mês atual pode ser lançado se a nova data já passou.
- **Creditar agora:** registra o mês atual antecipadamente (por exemplo, quando o salário caiu antes), e o motor não o lança de novo.
- **Lançamento excluído:** o mês continua no histórico, então o motor não o recria; ele pode ser relançado pela janela de histórico.
- **Antecipação que cruza o mês:** um crédito no dia 1 antecipado para o último dia útil do mês anterior é tratado corretamente (por isso o motor olha até o mês seguinte).

**Contas fixas com débito automático** seguem a mesma lógica, usando o mapa `payments` (um registro por mês). Desmarcar um pagamento guarda um registro sem lançamento, para que o motor não o recrie.

Os testes em `tests/recurring.test.js` cobrem todos esses casos.

## 6. Cartões e faturas

- Uma fatura é identificada pelo **mês de fechamento** (`ref`, chave interna). Compras feitas **no dia do fechamento ou depois** entram na fatura seguinte.
- Para exibição, a fatura recebe o nome do **mês de vencimento** (`dueMonth`), como fazem os bancos: um cartão que fecha dia 22 e vence dia 1 tem a “fatura de janeiro” fechando em 22/12 e vencendo em 01/01.
- Compras no crédito **não** reduzem o saldo da conta; o pagamento da fatura (total ou parcial, registrado em `payments[ref]`) é que sai da conta.
- O limite disponível desconta tudo o que ainda não foi pago, incluindo parcelas futuras.
- Status da fatura: aberta, fechada, paga, vencida ou vazia.

## 7. Modelo de dados

O estado inteiro é um objeto JSON (versão `1`), gravado como um único documento:

| Coleção | Campos principais |
|---|---|
| `meta` | `createdAt`, `updatedAt`, `sample` (dados de exemplo), `onboarded` |
| `settings` | `alertThreshold` (% para aviso, padrão 80), `totalBudget` (teto mensal em centavos) |
| `accounts[]` | `id`, `name`, `type` (corrente, poupança, carteira...), `initialBalance`, `color`, `archived` |
| `categories[]` | `id`, `name`, `kind` (`expense`/`income`), `icon`, `color`, `subcategories[]`, `budget` (limite mensal) |
| `transactions[]` | `id`, `type`, `amount`, `date`, `description`, `categoryId`, `subcategory`, `method` (pix, debito, credito, dinheiro, boleto, transferencia, deposito), `accountId`, `cardId`, `tags[]`, `notes`, `checklist[]` (`text`, `done`, `amount`), `recurringId`/`recurringMonth`, `billId`/`billMonth`, `installment` (`groupId`, `n`, `total`, `totalAmount`), `createdAt`, `updatedAt` |
| `recurring[]` | `id`, `name`, `amount`, `accountId`, `categoryId`, `subcategory`, `method`, `rule` (`type`, `day`, `n`, `adjust`), `active`, `startMonth`, `endMonth`, `notes`, `history[]` (`month`, `date`, `amount`, `txId`, `mode`, `at`), `pausedAt` |
| `bills[]` | `id`, `name`, `amount`, `dueDay`, `adjust`, `categoryId`, `method`, `accountId`, `cardId`, `active`, `autoPay`, `startMonth`, `endMonth`, `payments{ "AAAA-MM": { txId, auto, at } }` |
| `cards[]` | `id`, `name`, `brand`, `last4`, `limit`, `closingDay`, `dueDay`, `color`, `accountId`, `archived`, `payments{ "AAAA-MM": { amount, date, accountId, at } }` |
| `goals[]` | `id`, `name`, `icon`, `color`, `target`, `deadline`, `accountId`, `contributions[]` (`date`, `amount` positivo ou negativo, `accountId`, `note`), `archived` |

Valores monetários são sempre centavos inteiros. `schema.normalize` reconstrói esse objeto campo a campo a partir de qualquer entrada: descarta campos desconhecidos, corrige tipos, limita tamanhos, garante IDs únicos, troca referências quebradas (categoria, conta, cartão) por padrões válidos e é idempotente. O esquema relacional equivalente está em [`schema.sql`](schema.sql).

## 8. Persistência

- **Adaptador** (`js/core/store.js`): `load()`, `save(json)`, `loadBackup()`, `saveBackup(json)`. O padrão, `LocalAdapter`, usa o `localStorage`:
  - `vitral:dados:v1`: dados principais;
  - `vitral:dados:v1:backup`: cópia de segurança renovada a cada 12 horas, usada automaticamente se os dados principais estiverem corrompidos;
  - `vitral:preferencias`: tema, cor e estilo de fundo (separados dos dados financeiros);
  - `vitral:modo-teste` (em `sessionStorage`): data simulada e cópia temporária dos dados, só naquela aba.
- Se a gravação falhar (armazenamento cheio ou bloqueado), o indicador “Salvo neste navegador” vira um alerta e o app sugere exportar um backup.
- O app pede ao navegador armazenamento persistente (`navigator.storage.persist()`), quando disponível.
- **Migração:** dados do site anterior (chave `minhas-despesas-v1`) são detectados e podem ser convertidos (`js/core/legacy.js`) sem apagar o original.

## 9. Segurança

- **Sem dados fora do dispositivo:** nenhuma requisição de rede, nenhuma fonte, script ou imagem externa.
- **Content Security Policy** no `index.html`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`. Scripts embutidos e atributos `on...` são bloqueados. (`style-src 'unsafe-inline'` existe apenas para variáveis CSS calculadas, como a cor de cada categoria.)
- **Proteção contra XSS:** o HTML é montado pela tag de template `html\`...\`` (`js/ui/dom.js`), que escapa todo valor interpolado. Conteúdo sem escape (`raw`) é usado só com valores do próprio código, como ícones SVG e cores já validadas por expressão regular.
- **Validação de entrada:** carregamento, restauração de backup e importação de CSV passam por `normalize`, com limites de tamanho de arquivo (CSV 5 MB, JSON 25 MB) e de quantidade de itens.
- **CSV injection:** células que começam com `=`, `+`, `-`, `@`, tabulação ou retorno de carro recebem um apóstrofo na exportação e o removem na importação.
- `Referrer-Policy: no-referrer` e nenhum dado sensível de cartão (apenas os 4 últimos dígitos, opcionais).
- Limites conhecidos: quem tem acesso ao navegador/dispositivo tem acesso aos dados (não há criptografia local nem senha); extensões do navegador podem ler a página. Para dados sensíveis compartilhados, use a versão com login (seção 11).

## 10. Interface, acessibilidade e gráficos

- **Vidro com alto contraste:** cartões translúcidos com desfoque sobre um fundo suave. Os brilhos do fundo (aurora) derivam da cor de destaque, mas com luminosidade limitada (no tema claro nunca escurecem demais, no escuro nunca clareiam demais), e textos direto sobre o fundo usam o tom secundário mais escuro. Pior caso calculado para 216 cores de destaque, com dois brilhos sobrepostos na intensidade máxima: texto secundário sobre o cartão 4,9:1 (claro) e 6,2:1 (escuro); texto sobre o fundo 6,0:1 e 8,3:1 (mínimo WCAG para texto: 4,5:1).
- **Cor de destaque livre:** `js/ui/color.js` deriva da cor escolhida as variações de botão, texto colorido e marcas de gráfico, ajustando a luminosidade até atingir o contraste WCAG exigido (4,5:1 para texto, 3:1 para elementos gráficos) no tema claro e no escuro.
- **Paleta de categorias validada para daltonismo** (`schema.PALETTE`), conferida com um validador de paletas (separação perceptual OKLab entre cores vizinhas):
  - categorias (tema claro): pior par vizinho com ΔE 11,8 em protanopia e 20,5 em visão normal (mínimos recomendados: 8 e 15);
  - entradas × saídas: ΔE 12,6 (claro) e 12,8 (escuro) em deuteranopia; contraste ≥ 3:1 contra a superfície escura.
  - Algumas cores ficam abaixo de 3:1 contra o fundo claro, por isso a identidade nunca depende só da cor: categorias sempre têm nome e ícone, gráficos têm legenda, rótulos diretos e visualização em tabela.
- **Gráficos SVG próprios** (`js/ui/charts.js`): um único eixo, linhas de 2 px, barras com cantos arredondados no topo, grade discreta, dica ao passar o mouse/tocar, legenda e alternância **Gráfico/Tabela** em todos.
- **Status** (bom, aviso, alerta, crítico) sempre com ícone e texto, nunca só cor.
- **Acessibilidade:** HTML5 semântico (`header`, `nav`, `main`, `section`, `dialog`), link “pular para o conteúdo”, foco gerenciado ao trocar de tela e em janelas, rótulos para leitores de tela, `aria-live` para avisos, `prefers-reduced-motion` respeitado e navegação completa por teclado.

## 11. Caminho para banco de dados e login

A forma mais curta é trocar o adaptador de persistência por um que fale com uma API autenticada:

```js
// Exemplo: adaptador remoto (substitui LocalAdapter em js/core/store.js)
const RemoteAdapter = {
  name: 'Nuvem',
  cache: null,
  async init(token) {
    const res = await fetch('https://api.exemplo.com/v1/estado', { headers: { Authorization: 'Bearer ' + token } });
    this.cache = res.ok ? await res.text() : null;
  },
  load() { return this.cache; },
  save(json) {
    this.cache = json;
    // Envio com espera curta (debounce) e fila offline são recomendados.
    fetch('https://api.exemplo.com/v1/estado', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: json,
    });
  },
  loadBackup() { return null; },
  saveBackup() {},
};
```

Passos recomendados:

1. **Autenticação:** Supabase Auth, Firebase Authentication ou OAuth (Google/GitHub) no seu backend. Guarde o token só em memória ou em cookie `HttpOnly`.
2. **Armazenamento:** comece guardando o estado como um documento JSON por usuário (mesmo formato do backup, já validado por `normalize`). Quando precisar de consultas no servidor, migre para as tabelas de [`schema.sql`](schema.sql).
3. **Isolamento:** cada linha tem `user_id`; com PostgreSQL/Supabase, ative *Row Level Security* (o arquivo já traz as políticas).
4. **Sincronização:** use `updatedAt` para detectar conflitos (última gravação vence, ou mescla por item usando o `id` e o `updatedAt` de cada lançamento).
5. **Motor automático:** pode continuar no cliente (é idempotente) ou rodar no servidor em uma tarefa diária, usando o mesmo `recurring.run`.
6. **CSP:** acrescente o domínio da API em `connect-src`.

## 12. Testes

`tests/load.js` carrega os módulos do núcleo no Node na mesma ordem do `index.html`, e os arquivos `tests/*.test.js` usam o executor nativo `node:test` (sem dependências). O fluxo de interface foi verificado em navegador real (Chromium) com cenários de ponta a ponta: começar do zero, entrada fixa com retroativo, modo de teste avançando dias e meses, lançamento com anotações e lista de itens, busca, exportação e importação de CSV e JSON, celular, tema escuro e abertura por `file://`.
