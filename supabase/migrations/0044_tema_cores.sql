-- Cores do aplicativo: padrão da empresa (Parâmetros globais) e cores de cada usuário (vazio = segue o padrão da empresa).
alter table public.parametros_gerais add column if not exists tema jsonb
  check (tema is null or (jsonb_typeof(tema) = 'object' and tema ?& array['p','d','a','f']
    and tema->>'p' ~ '^#[0-9a-fA-F]{6}$' and tema->>'d' ~ '^#[0-9a-fA-F]{6}$' and tema->>'a' ~ '^#[0-9a-fA-F]{6}$' and tema->>'f' ~ '^#[0-9a-fA-F]{6}$'));
alter table public.usuario add column if not exists tema jsonb
  check (tema is null or (jsonb_typeof(tema) = 'object' and tema ?& array['p','d','a','f']
    and tema->>'p' ~ '^#[0-9a-fA-F]{6}$' and tema->>'d' ~ '^#[0-9a-fA-F]{6}$' and tema->>'a' ~ '^#[0-9a-fA-F]{6}$' and tema->>'f' ~ '^#[0-9a-fA-F]{6}$'));
comment on column public.parametros_gerais.tema is 'Cores padrão da empresa: {"p": principal, "d": destaque, "a": apoio, "f": fundo} em #rrggbb. Vazio = as cores de hoje. Só o administrador altera; quem não personalizou as suas segue estas.';
comment on column public.usuario.tema is 'Cores do usuário ({"p","d","a","f"} em #rrggbb). Vazio = segue o padrão da empresa (parametros_gerais.tema).';

create or replace function public.salvar_meu_tema(p_tema jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.usuario set tema = p_tema where email = lower(coalesce(auth.jwt() ->> 'email', ''));
  if not found then raise exception 'usuario_nao_encontrado' using errcode = 'P0002'; end if;
end $$;
revoke all on function public.salvar_meu_tema(jsonb) from public, anon;
grant execute on function public.salvar_meu_tema(jsonb) to authenticated;
