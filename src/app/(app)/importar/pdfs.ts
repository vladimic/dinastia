"use server";

import { createClient } from "@/lib/supabase/server";
import { ehAdministrador, usuarioAtual } from "@/lib/usuario";
import { BALDE, HASH, caminhoFila, caminhoGrupo, podeSubstituir, registrar, tamanhoDe, type ItemPdf as Item } from "@/lib/pdfGrupo";

// Guarda só o último PDF de cada grupo (o da assembleia mais recente). O arquivo vai do navegador direto ao armazenamento
// privado "pdfs-grupos" por um endereço de envio assinado: fila/<hash>.pdf enquanto a importação espera decisão,
// grupos/<número>.pdf depois de aplicada (substitui o anterior).
/** Passo 1 da leitura: diz para quais PDFs o navegador deve enviar o arquivo e devolve o endereço de envio de cada um. */
export async function prepararPdfs(hashes: string[]): Promise<{ hash: string; token: string; path: string }[]> {
  if (!(await ehAdministrador())) return [];
  const lista = [...new Set((Array.isArray(hashes) ? hashes : []).filter((h) => HASH.test(h)))].slice(0, 100);
  if (!lista.length) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("importacao_item").select("hash_sha256, arquivo, grupo_numero, assembleia_numero, situacao").in("hash_sha256", lista);
  const naFila = new Set((await supabase.storage.from(BALDE).list("fila", { limit: 1000 })).data?.map((f) => f.name) ?? []);
  const saida: { hash: string; token: string; path: string }[] = [];
  for (const it of (data ?? []) as Item[]) {
    let path: string | null = null;
    if (it.situacao === "pendente") path = naFila.has(`${it.hash_sha256}.pdf`) ? null : caminhoFila(it.hash_sha256);
    else if ((it.situacao === "aplicado" || it.situacao === "sem_mudanca") && (await podeSubstituir(supabase, it))) path = caminhoGrupo(it.grupo_numero);
    if (!path) continue;
    const { data: s } = await supabase.storage.from(BALDE).createSignedUploadUrl(path, { upsert: true });
    if (s) saida.push({ hash: it.hash_sha256, token: s.token, path });
  }
  return saida;
}

/** Passo 2: confere o que chegou ao armazenamento e, para PDFs já aplicados, registra como o PDF do grupo. */
export async function concluirPdfs(hashes: string[]): Promise<number> {
  if (!(await ehAdministrador())) return 0;
  const lista = [...new Set((Array.isArray(hashes) ? hashes : []).filter((h) => HASH.test(h)))].slice(0, 100);
  if (!lista.length) return 0;
  const supabase = await createClient();
  const email = (await usuarioAtual())?.email ?? null;
  const { data } = await supabase.from("importacao_item").select("hash_sha256, arquivo, grupo_numero, assembleia_numero, situacao").in("hash_sha256", lista);
  let n = 0;
  for (const it of (data ?? []) as Item[]) {
    if (it.situacao !== "aplicado" && it.situacao !== "sem_mudanca") continue;
    if (!(await podeSubstituir(supabase, it))) continue;
    const tam = await tamanhoDe(supabase, "grupos", `${it.grupo_numero}.pdf`);
    if (tam === null) continue; // o envio não chegou
    if (await registrar(supabase, it, email, tam)) n++;
  }
  return n;
}

/** Endereço temporário (5 min) para abrir o PDF guardado do grupo. */
export async function urlPdfGrupo(numero: number): Promise<{ ok: true; url: string } | { ok: false; erro: string }> {
  const supabase = await createClient();
  const { data: p } = await supabase.from("grupo_pdf").select("caminho").eq("grupo_numero", Number(numero)).maybeSingle();
  if (!p) return { ok: false, erro: "Este grupo não tem PDF guardado." };
  const { data, error } = await supabase.storage.from(BALDE).createSignedUrl(p.caminho, 300);
  if (error || !data) return { ok: false, erro: "Não foi possível abrir o PDF." };
  return { ok: true, url: data.signedUrl };
}
