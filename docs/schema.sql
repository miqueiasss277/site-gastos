-- Vitral Finanças: esquema relacional para uma versão com banco de dados e login.
-- Banco: PostgreSQL 15+ (compatível com Supabase).
--
-- Convenções (as mesmas do app):
--   * valores monetários em centavos (bigint), nunca em ponto flutuante;
--   * meses de referência no formato 'AAAA-MM' (char(7));
--   * ids gerados no cliente (text), únicos por usuário: a chave é (user_id, id);
--   * toda linha pertence a um usuário e a Row Level Security garante o isolamento.
--
-- A função auth.uid() é do Supabase. Em outro PostgreSQL, troque por uma função
-- que leia o usuário autenticado, por exemplo:
--   create function auth_uid() returns uuid language sql stable
--     as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create table if not exists user_settings (
  user_id          uuid primary key,
  alert_threshold  smallint not null default 80 check (alert_threshold between 50 and 100),
  total_budget     bigint   not null default 0 check (total_budget >= 0),
  onboarded        boolean  not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists accounts (
  user_id          uuid not null,
  id               text not null,
  name             varchar(40) not null,
  type             text not null default 'corrente'
                   check (type in ('corrente', 'digital', 'poupanca', 'carteira', 'investimento', 'outro')),
  initial_balance  bigint not null default 0,
  color            char(7) not null check (color ~ '^#[0-9a-f]{6}$'),
  archived         boolean not null default false,
  primary key (user_id, id)
);

create table if not exists categories (
  user_id          uuid not null,
  id               text not null,
  name             varchar(40) not null,
  kind             text not null check (kind in ('expense', 'income')),
  icon             varchar(20) not null default 'dots',
  color            char(7) not null check (color ~ '^#[0-9a-f]{6}$'),
  subcategories    text[] not null default '{}',
  budget           bigint not null default 0 check (budget >= 0), -- limite mensal (0 = sem limite)
  primary key (user_id, id)
);

create table if not exists cards (
  user_id          uuid not null,
  id               text not null,
  name             varchar(40) not null,
  brand            text not null default 'Outra',
  last4            char(4) check (last4 ~ '^[0-9]{4}$'),           -- só os 4 últimos dígitos
  credit_limit     bigint not null default 0 check (credit_limit >= 0),
  closing_day      smallint not null check (closing_day between 1 and 31),
  due_day          smallint not null check (due_day between 1 and 31),
  color            char(7) not null check (color ~ '^#[0-9a-f]{6}$'),
  account_id       text not null,                                -- conta que paga a fatura
  archived         boolean not null default false,
  primary key (user_id, id),
  foreign key (user_id, account_id) references accounts (user_id, id)
);

-- Pagamentos de fatura. invoice_ref = mês de fechamento (chave interna da fatura).
create table if not exists card_payments (
  user_id          uuid not null,
  card_id          text not null,
  invoice_ref      char(7) not null check (invoice_ref ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount           bigint not null check (amount > 0),
  paid_on          date not null,
  account_id       text not null,
  created_at       timestamptz not null default now(),
  primary key (user_id, card_id, invoice_ref),
  foreign key (user_id, card_id) references cards (user_id, id) on delete cascade,
  foreign key (user_id, account_id) references accounts (user_id, id)
);

create table if not exists recurring_incomes (
  user_id          uuid not null,
  id               text not null,
  name             varchar(60) not null,
  amount           bigint not null check (amount > 0),
  account_id       text not null,
  category_id      text not null,
  subcategory      varchar(40) not null default '',
  method           text not null default 'transferencia'
                   check (method in ('pix', 'transferencia', 'deposito', 'dinheiro')),
  rule_type        text not null default 'fixed' check (rule_type in ('fixed', 'business', 'lastBusiness')),
  rule_day         smallint not null default 5 check (rule_day between 1 and 31),   -- dia fixo
  rule_n           smallint not null default 5 check (rule_n between 1 and 22),     -- N-ésimo dia útil
  rule_adjust      text not null default 'none' check (rule_adjust in ('none', 'before', 'after')),
  active           boolean not null default true,
  start_month      char(7) not null check (start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  end_month        char(7) check (end_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  paused_at        date,
  notes            varchar(1000) not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, account_id) references accounts (user_id, id),
  foreign key (user_id, category_id) references categories (user_id, id),
  check (end_month is null or end_month >= start_month)
);

create table if not exists bills (
  user_id          uuid not null,
  id               text not null,
  name             varchar(60) not null,
  amount           bigint not null check (amount > 0),
  due_day          smallint not null check (due_day between 1 and 31),
  adjust           text not null default 'none' check (adjust in ('none', 'before', 'after')),
  category_id      text not null,
  subcategory      varchar(40) not null default '',
  method           text not null default 'boleto'
                   check (method in ('pix', 'debito', 'credito', 'dinheiro', 'boleto', 'transferencia')),
  account_id       text not null,
  card_id          text,
  active           boolean not null default true,
  auto_pay         boolean not null default false,               -- débito automático
  start_month      char(7) not null check (start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  end_month        char(7) check (end_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  notes            varchar(1000) not null default '',
  primary key (user_id, id),
  foreign key (user_id, category_id) references categories (user_id, id),
  foreign key (user_id, account_id) references accounts (user_id, id),
  foreign key (user_id, card_id) references cards (user_id, id),
  check ((method = 'credito') = (card_id is not null))
);

create table if not exists transactions (
  user_id          uuid not null,
  id               text not null,
  type             text not null check (type in ('income', 'expense')),
  amount           bigint not null check (amount >= 0),
  occurred_on      date not null,
  description      varchar(120) not null,
  category_id      text not null,
  subcategory      varchar(40) not null default '',
  method           text not null
                   check (method in ('pix', 'debito', 'credito', 'dinheiro', 'boleto', 'transferencia', 'deposito')),
  account_id       text not null,
  card_id          text,
  tags             text[] not null default '{}',
  notes            varchar(5000) not null default '',
  -- Origem automática (no máximo um lançamento por entrada fixa/conta e mês)
  recurring_id     text,
  recurring_month  char(7) check (recurring_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  bill_id          text,
  bill_month       char(7) check (bill_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  -- Parcelamento ("3 de 10")
  installment_group  text,
  installment_n      smallint,
  installment_total  smallint,
  installment_amount bigint,                                     -- valor total da compra
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, category_id) references categories (user_id, id),
  foreign key (user_id, account_id) references accounts (user_id, id),
  foreign key (user_id, card_id) references cards (user_id, id),
  foreign key (user_id, recurring_id) references recurring_incomes (user_id, id) on delete set null (recurring_id),
  foreign key (user_id, bill_id) references bills (user_id, id) on delete set null (bill_id),
  check ((method = 'credito') = (card_id is not null)),
  check (
    (installment_group is null and installment_n is null and installment_total is null)
    or (installment_total between 2 and 480 and installment_n between 1 and installment_total)
  )
);

create unique index if not exists transactions_recurring_month_uq
  on transactions (user_id, recurring_id, recurring_month) where recurring_id is not null;
create unique index if not exists transactions_bill_month_uq
  on transactions (user_id, bill_id, bill_month) where bill_id is not null;
create index if not exists transactions_user_date_idx on transactions (user_id, occurred_on desc);
create index if not exists transactions_user_category_idx on transactions (user_id, category_id, occurred_on);
create index if not exists transactions_tags_idx on transactions using gin (tags);

-- Lista de itens (checklist) de cada lançamento
create table if not exists transaction_items (
  user_id          uuid not null,
  transaction_id   text not null,
  id               text not null,
  position         smallint not null default 0,
  label            varchar(200) not null,                        -- texto do item
  done             boolean not null default false,
  amount           bigint check (amount >= 0),                   -- opcional
  primary key (user_id, transaction_id, id),
  foreign key (user_id, transaction_id) references transactions (user_id, id) on delete cascade
);

-- Histórico das entradas fixas: um registro por mês, o que torna o motor idempotente.
create table if not exists recurring_history (
  user_id          uuid not null,
  recurring_id     text not null,
  month            char(7) not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  credited_on      date not null,
  amount           bigint not null check (amount >= 0),
  transaction_id   text,                                          -- null se o lançamento foi excluído
  mode             text not null default 'auto' check (mode in ('auto', 'manual', 'skipped')),
  created_at       timestamptz not null default now(),
  primary key (user_id, recurring_id, month),
  foreign key (user_id, recurring_id) references recurring_incomes (user_id, id) on delete cascade
);

-- Pagamentos de contas fixas: um registro por mês (transaction_id null = desmarcado, não recriar).
create table if not exists bill_payments (
  user_id          uuid not null,
  bill_id          text not null,
  month            char(7) not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  transaction_id   text,
  auto             boolean not null default false,
  created_at       timestamptz not null default now(),
  primary key (user_id, bill_id, month),
  foreign key (user_id, bill_id) references bills (user_id, id) on delete cascade
);

create table if not exists goals (
  user_id          uuid not null,
  id               text not null,
  name             varchar(60) not null,
  icon             varchar(20) not null default 'piggy',
  color            char(7) not null check (color ~ '^#[0-9a-f]{6}$'),
  target           bigint not null default 0 check (target >= 0),
  deadline         date,
  account_id       text not null,
  archived         boolean not null default false,
  created_at       timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, account_id) references accounts (user_id, id)
);

-- Aportes (valor positivo) e resgates (valor negativo) das caixinhas
create table if not exists goal_contributions (
  user_id          uuid not null,
  goal_id          text not null,
  id               text not null,
  contributed_on   date not null,
  amount           bigint not null check (amount <> 0),
  account_id       text not null,
  note             varchar(200) not null default '',
  primary key (user_id, goal_id, id),
  foreign key (user_id, goal_id) references goals (user_id, id) on delete cascade,
  foreign key (user_id, account_id) references accounts (user_id, id)
);

-- ---------------------------------------------------------------------------
-- Row Level Security: cada pessoa só enxerga e altera as próprias linhas.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'user_settings', 'accounts', 'categories', 'cards', 'card_payments', 'recurring_incomes',
    'bills', 'transactions', 'transaction_items', 'recurring_history', 'bill_payments',
    'goals', 'goal_contributions'
  ]
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists dono on %I', t);
    execute format(
      'create policy dono on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Exemplo de consulta: saldo atual de cada conta (centavos).
-- Compras no crédito não entram: só o pagamento da fatura sai da conta.
-- ---------------------------------------------------------------------------
-- select a.id, a.name,
--        a.initial_balance
--        + coalesce(sum(case when t.type = 'income' then t.amount else -t.amount end)
--                   filter (where t.method <> 'credito' and t.occurred_on <= current_date), 0)
--        - coalesce((select sum(p.amount) from card_payments p
--                    where p.user_id = a.user_id and p.account_id = a.id and p.paid_on <= current_date), 0)
--        - coalesce((select sum(c.amount) from goal_contributions c
--                    where c.user_id = a.user_id and c.account_id = a.id and c.contributed_on <= current_date), 0)
--          as saldo
--   from accounts a
--   left join transactions t on t.user_id = a.user_id and t.account_id = a.id
--  where a.user_id = auth.uid()
--  group by a.user_id, a.id, a.name, a.initial_balance;
