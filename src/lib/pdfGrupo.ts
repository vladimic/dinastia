import "server-only";
import type { createClient } from "@/lib/supabase/server";

// PDF de cada grupo: só o último (o da assembleia mais recente). Ver importar/pdfs.ts.
type Cliente = Awaited<ReturnType<typeof createClient>>;
export type ItemPdf = { hash_sha256: string; arquivo: string; grupo_numero: number; assembleia_numero: number; situacao: string };
export const BALDE = "pdfs-grupos";

export const caminhoFila = (hash: string) => `fila/${hash}.pdf`;
export const caminhoGrupo = (n: number) => `grupos/${n}.pdf`;
export const HASH = /^[0-9a-f]{64}$/;

/** O PDF do item vira o do grupo quando ainda não há um, ou quando o guardado é de assembleia mais antiga. */
export async function podeSubstituir(supabase: Cliente, item: ItemPdf) {
  const { data } = await supabase.from("grupo_pdf").select("assembleia_numero, hash_sha256").eq("grupo_numero", item.grupo_numero).maybeSingle();
  if (data && data.assembleia_numero >= item.assembleia_numero) return false;
  const { data: v } = await supabase.from("grupo_assembleia").select("assembleia_numero").eq("grupo_numero", item.grupo_numero).order("assembleia_numero", { ascending: false }).limit(1).maybeSingle();
  return !!v && v.assembleia_numero === item.assembleia_numero; // só a assembleia vigente do grupo
}

export async function tamanhoDe(supabase: Cliente, pasta: string, nome: string) {
  const { data } = await supabase.storage.from(BALDE).list(pasta, { search: nome, limit: 5 });
  const f = data?.find((x) => x.name === nome);
  return f ? ((f.metadata as { size?: number } | null)?.size ?? 0) : null;
}

export async function registrar(supabase: Cliente, item: ItemPdf, email: string | null, tamanho: number | null) {
  const { error } = await supabase.from("grupo_pdf").upsert({
    grupo_numero: item.grupo_numero, assembleia_numero: item.assembleia_numero, nome: item.arquivo, hash_sha256: item.hash_sha256,
    tamanho_bytes: tamanho, caminho: caminhoGrupo(item.grupo_numero), enviado_por: email, enviado_em: new Date().toISOString(),
  });
  return !error;
}

/** Ao aplicar um item: o PDF que esperava na fila passa a ser o do grupo (se for o mais recente); senão a cópia da fila é apagada. Nunca interrompe a importação. */
export async function promoverPdf(supabase: Cliente, item: ItemPdf, email: string | null) {
  try {
    const de = caminhoFila(item.hash_sha256);
    const para = caminhoGrupo(item.grupo_numero);
    if ((await tamanhoDe(supabase, "fila", `${item.hash_sha256}.pdf`)) === null) return;
    if (!(await podeSubstituir(supabase, item))) {
      await supabase.storage.from(BALDE).remove([de]);
      return;
    }
    await supabase.storage.from(BALDE).remove([para]);
    const { error } = await supabase.storage.from(BALDE).move(de, para);
    if (error) return;
    await registrar(supabase, item, email, await tamanhoDe(supabase, "grupos", `${item.grupo_numero}.pdf`));
  } catch {
    /* o PDF é um complemento: falhar aqui não pode desfazer a importação */
  }
}

/** Remove da fila o PDF de um item descartado. */
export async function limparFila(supabase: Cliente, hashes: string[]) {
  try {
    const ok = hashes.filter((h) => HASH.test(h)).map(caminhoFila);
    if (ok.length) await supabase.storage.from(BALDE).remove(ok);
  } catch {
    /* idem */
  }
}

