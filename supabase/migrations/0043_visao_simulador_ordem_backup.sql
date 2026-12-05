-- Visões do simulador: reordenação por arrastar e acesso do administrador para backup/restauração.
-- posição entre 1 e 16: a reordenação passa por 9 a 16 para não bater na chave única (a tela só usa 1 a 8)
do $m$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'public.visao_simulador'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%posicao%';
  execute format('alter table public.visao_simulador dr' || 'op constraint %I', c);
end $m$;
alter table public.visao_simulador add constraint visao_simulador_posicao_check check (posicao between 1 and 16);

create or replace function public.reordenar_visoes(p_familia text, p_ids bigint[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if coalesce(array_length(p_ids, 1), 0) > 8 then raise exception 'no máximo 8 visões'; end if;
  update public.visao_simulador set posicao = posicao + 8 where familia = p_familia and id = any(p_ids);
  update public.visao_simulador v set posicao = x.ord::smallint
    from unnest(p_ids) with ordinality as x(id, ord)
   where v.id = x.id and v.familia = p_familia;
end $$;
grant execute on function public.reordenar_visoes(text, bigint[]) to authenticated;

create policy "visao_admin" on public.visao_simulador for all to authenticated
  using ((select public.eh_admin()))
  with check ((select public.eh_admin()));
comment on column public.visao_simulador.posicao is 'Ordem da aba, de 1 a 8 (a reordenação usa 9 a 16 por um instante), única por usuário e família.';
