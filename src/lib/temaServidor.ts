import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { TEMA_ATUAL, lerTema, type Tema } from "@/lib/tema";
import { usuarioAtual } from "@/lib/usuario";

/** Cores padrão da empresa (Parâmetros globais); as de hoje se ainda não foram definidas. Uma consulta por pedido. */
export const temaDaEmpresa = cache(async (): Promise<Tema> => {
  const supabase = await createClient();
  const { data } = await supabase.from("parametros_gerais").select("tema").eq("id", 1).maybeSingle();
  return lerTema(data?.tema) ?? TEMA_ATUAL;
});

/** Cores de quem está logado: as próprias, ou (se nunca personalizou) as da empresa. */
export async function temaDoUsuario(): Promise<{ proprio: Tema | null; empresa: Tema; efetivo: Tema }> {
  const [u, empresa] = await Promise.all([usuarioAtual(), temaDaEmpresa()]);
  const proprio = lerTema(u?.cadastro?.tema);
  return { proprio, empresa, efetivo: proprio ?? empresa };
}
