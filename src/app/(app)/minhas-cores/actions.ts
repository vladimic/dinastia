"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { erroDoTema, lerTema, mesmoTema } from "@/lib/tema";
import { temaDaEmpresa } from "@/lib/temaServidor";

/** Grava as cores de quem está logado. `null` (ou igual ao padrão da empresa) = volta a seguir o padrão da empresa. */
export async function salvarMinhasCores(bruto: unknown): Promise<{ ok: true } | { ok: false; erro: string }> {
  const tema = bruto === null ? null : lerTema(bruto);
  if (bruto !== null && !tema) return { ok: false, erro: "Cores inválidas." };
  if (tema) {
    const erro = erroDoTema(tema);
    if (erro) return { ok: false, erro };
  }
  const empresa = await temaDaEmpresa();
  const supabase = await createClient();
  const { error } = await supabase.rpc("salvar_meu_tema", { p_tema: tema && !mesmoTema(tema, empresa) ? tema : null });
  if (error) return { ok: false, erro: "Não foi possível salvar. Tente de novo." };
  revalidatePath("/", "layout");
  return { ok: true };
}
