-- Visões do simulador: até 8 por usuário e família, com o que fica oculto em cada uma. Cada usuário só enxerga as suas.
create table public.visao_simulador (
  id             bigint generated always as identity primary key,
  usuario_email  text not null default lower(coalesce(auth.jwt() ->> 'email', '')) check (usuario_email = lower(usuario_email) and usuario_email <> ''),
  familia        text not null check (familia in ('imoveis', 'veiculos', 'servicos', 'outros_bens')),
  posicao        smallint not null check (posicao between 1 and 8),
  nome           text not null check (char_length(btrim(nome)) between 1 and 22),
  descricao      text not null default '' check (char_length(descricao) <= 300),
  ocultos        jsonb not null default '{}'::jsonb check (jsonb_typeof(ocultos) = 'object'),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  unique (usuario_email, familia, posicao)
);
comment on table public.visao_simulador is 'Visões do simulador de cada usuário (até 8 por família): o que fica oculto em colunas, linhas, cabeçalho das colunas e painel da esquerda. Cada usuário só enxerga as suas. Tela: Grupos e Tabelas › Simulador › Personalizar tela.';
comment on column public.visao_simulador.usuario_email is 'E-mail do login de quem criou a visão (preenchido sozinho).';
comment on column public.visao_simulador.familia is 'Família do simulador (imoveis, veiculos, servicos, outros_bens): cada família tem as suas colunas e linhas.';
comment on column public.visao_simulador.posicao is 'Ordem da aba, de 1 a 8, única por usuário e família.';
comment on column public.visao_simulador.nome is 'Nome da aba (padrão "Visão N"), até 22 caracteres.';
comment on column public.visao_simulador.descricao is 'Texto livre que aparece ao passar o mouse sobre a aba, até 300 caracteres.';
comment on column public.visao_simulador.ocultos is 'O que fica oculto, por código: {"colunas": [...], "linhas": [...], "cabecalho": [...], "esquerda": [...]}. Item novo do simulador nasce visível (só se guarda o que foi desligado).';
create trigger visao_simulador_atualizado_em before update on public.visao_simulador
  for each row execute function public.set_atualizado_em();
alter table public.visao_simulador enable row level security;
create policy "visao_propria" on public.visao_simulador for all to authenticated
  using (usuario_email = lower(coalesce(auth.jwt() ->> 'email', '')) and (select public.autorizado()))
  with check (usuario_email = lower(coalesce(auth.jwt() ->> 'email', '')) and (select public.autorizado()));
