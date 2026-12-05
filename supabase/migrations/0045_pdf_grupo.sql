-- PDF de cada grupo: guarda só o último (o da assembleia mais recente importada). O arquivo fica no armazenamento privado "pdfs-grupos".
create table public.grupo_pdf (
  grupo_numero      int primary key references public.grupo(numero) on delete cascade,
  assembleia_numero int not null,
  nome              text not null,
  hash_sha256       text not null,
  tamanho_bytes     int,
  caminho           text not null,
  enviado_por       text,
  enviado_em        timestamptz not null default now()
);
comment on table public.grupo_pdf is 'Último PDF importado de cada grupo (um por grupo). O arquivo fica no armazenamento privado pdfs-grupos, em grupos/<número>.pdf; a lista de espera da importação usa fila/<hash>.pdf.';
comment on column public.grupo_pdf.grupo_numero is 'Grupo dono do PDF.';
comment on column public.grupo_pdf.assembleia_numero is 'Assembleia a que o PDF guardado se refere.';
comment on column public.grupo_pdf.nome is 'Nome original do arquivo.';
comment on column public.grupo_pdf.hash_sha256 is 'Impressão digital (SHA-256) do conteúdo.';
comment on column public.grupo_pdf.tamanho_bytes is 'Tamanho do arquivo.';
comment on column public.grupo_pdf.caminho is 'Caminho do arquivo no armazenamento.';
comment on column public.grupo_pdf.enviado_por is 'E-mail do administrador que importou.';
comment on column public.grupo_pdf.enviado_em is 'Quando o PDF foi guardado.';
alter table public.grupo_pdf enable row level security;
create policy "admin_tudo" on public.grupo_pdf for all to authenticated
  using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "autorizado_ler" on public.grupo_pdf for select to authenticated
  using ((select public.autorizado()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pdfs-grupos', 'pdfs-grupos', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;
create policy "pdfs_grupos_ler" on storage.objects for select to authenticated
  using (bucket_id = 'pdfs-grupos' and (select public.autorizado()));
create policy "pdfs_grupos_admin" on storage.objects for all to authenticated
  using (bucket_id = 'pdfs-grupos' and (select public.eh_admin()))
  with check (bucket_id = 'pdfs-grupos' and (select public.eh_admin()));
