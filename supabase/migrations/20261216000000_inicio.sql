-- App de treino das amigas: estrutura inicial.
-- Regra de ouro: dados de saúde (respostas, plano, séries, ciclo, feedback, coach)
-- só a própria pessoa vê. O grupo vê apenas sessões (quem está treinando), forças e feedback do app.

create extension if not exists pgcrypto;

-- Grupos e membros ---------------------------------------------------------
create table public.grupos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  codigo_convite text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 6)),
  criado_por uuid not null references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);

create table public.membros (
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  nome text not null,
  entrou_em timestamptz not null default now(),
  primary key (grupo_id, user_id)
);

create or replace function public.eh_membro(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros where grupo_id = g and user_id = auth.uid());
$$;

create or replace function public.criar_grupo(nome_grupo text, meu_nome text)
returns public.grupos language plpgsql security definer set search_path = public as $$
declare g public.grupos;
begin
  if auth.uid() is null then raise exception 'precisa estar logada'; end if;
  insert into public.grupos (nome, criado_por) values (nome_grupo, auth.uid()) returning * into g;
  insert into public.membros (grupo_id, user_id, nome) values (g.id, auth.uid(), meu_nome);
  return g;
end $$;

create or replace function public.entrar_no_grupo(codigo text, meu_nome text)
returns public.grupos language plpgsql security definer set search_path = public as $$
declare g public.grupos;
begin
  if auth.uid() is null then raise exception 'precisa estar logada'; end if;
  select * into g from public.grupos where codigo_convite = upper(trim(codigo));
  if g.id is null then raise exception 'código não encontrado'; end if;
  insert into public.membros (grupo_id, user_id, nome) values (g.id, auth.uid(), meu_nome)
    on conflict (grupo_id, user_id) do update set nome = excluded.nome;
  return g;
end $$;

alter table public.grupos enable row level security;
alter table public.membros enable row level security;
create policy "membros veem o grupo" on public.grupos for select using (public.eh_membro(id));
create policy "membros veem os membros" on public.membros for select using (public.eh_membro(grupo_id));
create policy "cada uma sai do grupo" on public.membros for delete using (user_id = auth.uid());

-- Dados privados de cada uma ------------------------------------------------
create table public.respostas (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);

create table public.planos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  plano jsonb not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on public.planos (user_id, ativo);

create table public.ciclo (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  inicio date not null,
  unique (user_id, inicio)
);

create table public.coach_mensagens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  papel text not null check (papel in ('eu', 'coach')),
  texto text not null,
  criado_em timestamptz not null default now()
);

-- Sessões de treino: o resumo é visível ao grupo -----------------------------
create table public.sessoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  grupo_id uuid references public.grupos (id) on delete set null,
  treino_codigo text not null,
  treino_nome text not null,
  local text not null,
  status text not null default 'treinando' check (status in ('treinando', 'concluido', 'abandonado')),
  exercicio_atual int not null default 1,
  total_exercicios int not null,
  iniciado_em timestamptz not null default now(),
  terminado_em timestamptz
);
create index on public.sessoes (grupo_id, iniciado_em desc);

create table public.series_feitas (
  id uuid primary key default gen_random_uuid(),
  sessao_id uuid not null references public.sessoes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  exercicio_id text not null,
  serie int not null,
  reps int,
  segundos int,
  carga_kg numeric(6, 2),
  feita_em timestamptz not null default now()
);

create table public.feedback_exercicio (
  id uuid primary key default gen_random_uuid(),
  sessao_id uuid not null references public.sessoes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  exercicio_id text not null,
  feedback text not null check (feedback in ('facil', 'no_ponto', 'dificil', 'dor')),
  criado_em timestamptz not null default now()
);

create table public.forcas (
  id uuid primary key default gen_random_uuid(),
  sessao_id uuid not null references public.sessoes (id) on delete cascade,
  de_user uuid not null references auth.users (id) on delete cascade default auth.uid(),
  criado_em timestamptz not null default now(),
  unique (sessao_id, de_user)
);

-- Feedback sobre o app, visível ao grupo -------------------------------------
create table public.feedback_app (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  tipo text not null check (tipo in ('Ideia', 'Deu errado', 'Gostei')),
  area text not null,
  texto text not null check (length(texto) between 1 and 2000),
  status text not null default 'Novo' check (status in ('Novo', 'Anotado', 'Em andamento', 'Resolvido')),
  criado_em timestamptz not null default now()
);

-- Tokens do Oura: só o servidor (service role) lê. Nenhuma política = ninguém pelo app.
create table public.oura_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  access_token text not null,
  refresh_token text,
  expira_em timestamptz
);

-- Políticas -------------------------------------------------------------------
alter table public.respostas enable row level security;
alter table public.planos enable row level security;
alter table public.ciclo enable row level security;
alter table public.coach_mensagens enable row level security;
alter table public.sessoes enable row level security;
alter table public.series_feitas enable row level security;
alter table public.feedback_exercicio enable row level security;
alter table public.forcas enable row level security;
alter table public.feedback_app enable row level security;
alter table public.oura_tokens enable row level security;

-- Só a dona
create policy "só a dona" on public.respostas for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "só a dona" on public.planos for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "só a dona" on public.ciclo for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "só a dona" on public.coach_mensagens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "só a dona" on public.series_feitas for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "só a dona" on public.feedback_exercicio for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Sessões: o grupo vê, só a dona cria e altera
create policy "grupo vê sessões" on public.sessoes for select using (user_id = auth.uid() or public.eh_membro(grupo_id));
create policy "dona cria sessão" on public.sessoes for insert with check (user_id = auth.uid() and (grupo_id is null or public.eh_membro(grupo_id)));
create policy "dona altera sessão" on public.sessoes for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Forças: quem é do grupo da sessão manda e vê
create policy "grupo vê forças" on public.forcas for select using (
  exists (select 1 from public.sessoes s where s.id = sessao_id and (s.user_id = auth.uid() or public.eh_membro(s.grupo_id))));
create policy "grupo manda força" on public.forcas for insert with check (
  de_user = auth.uid() and exists (select 1 from public.sessoes s where s.id = sessao_id and public.eh_membro(s.grupo_id)));
create policy "desfaz a própria força" on public.forcas for delete using (de_user = auth.uid());

-- Feedback do app
create policy "grupo vê feedback" on public.feedback_app for select using (public.eh_membro(grupo_id));
create policy "membro manda feedback" on public.feedback_app for insert with check (user_id = auth.uid() and public.eh_membro(grupo_id));
create policy "membro muda status" on public.feedback_app for update using (public.eh_membro(grupo_id)) with check (public.eh_membro(grupo_id));

-- Tempo real para o painel das amigas
alter publication supabase_realtime add table public.sessoes, public.forcas, public.feedback_app;

-- Apagar a própria conta e todos os dados (cascade nas tabelas acima)
create or replace function public.apagar_minha_conta()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.users where id = auth.uid();
end $$;
