-- Visões do simulador valem para todas as famílias: sai a coluna familia; a ordem e o limite de 8 passam a ser por usuário.
do $m$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'public.visao_simulador'::regclass and contype = 'u';
  if c is not null then execute format('alter table public.visao_simulador drop constraint %I', c); end if;
end $m$;

with r as (
  select id, row_number() over (partition by usuario_email order by (familia <> 'imoveis'), posicao, id) as rn
    from public.visao_simulador
)
delete from public.visao_simulador v using r where v.id = r.id and r.rn > 8;

with r as (
  select id, row_number() over (partition by usuario_email order by (familia <> 'imoveis'), posicao, id) as rn
    from public.visao_simulador
)
update public.visao_simulador v set posicao = r.rn from r where v.id = r.id;

alter table public.visao_simulador drop column familia;
alter table public.visao_simulador add constraint visao_simulador_usuario_posicao_key unique (usuario_email, posicao);

drop function if exists public.reordenar_visoes(text, bigint[]);
create function public.reordenar_visoes(p_ids bigint[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if coalesce(array_length(p_ids, 1), 0) > 8 then raise exception 'no máximo 8 visões'; end if;
  update public.visao_simulador set posicao = posicao + 8 where usuario_email = v_email and id = any(p_ids);
  update public.visao_simulador v set posicao = x.ord::smallint
    from unnest(p_ids) with ordinality as x(id, ord)
   where v.id = x.id and v.usuario_email = v_email;
end $$;
grant execute on function public.reordenar_visoes(bigint[]) to authenticated;

comment on table public.visao_simulador is 'Visões do simulador de cada usuário (até 8, valem para todas as famílias): o que fica oculto em colunas, linhas, cabeçalho das colunas e painel da esquerda. Cada usuário só enxerga as suas. Tela: Consórcio padrão › Simulador › Personalizar tela.';
comment on column public.visao_simulador.posicao is 'Ordem da aba, de 1 a 8 (a reordenação usa 9 a 16 por um instante), única por usuário. Muda ao arrastar a aba.';
comment on column public.visao_simulador.ocultos is 'O que fica oculto, por código: colunas, cabecalho, linhas e esquerda. Vale para todas as famílias (um código que a família não tem é ignorado; FIX vale também para o Fixo 25% e LIM para o Fixo 40% de veículos). Item novo do simulador nasce visível (só se guarda o que foi desligado).';
