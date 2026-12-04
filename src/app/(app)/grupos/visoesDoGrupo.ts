import "server-only";
import { createClient } from "@/lib/supabase/server";
import { listarVisoes } from "./visoes";

/** Visões do simulador do usuário na família do grupo (vazio se o grupo não existe). */
export async function visoesDoGrupo(numero: number) {
  const supabase = await createClient();
  const { data } = await supabase.from("grupo").select("familia").eq("numero", numero).maybeSingle();
  return data?.familia ? listarVisoes(data.familia as string) : [];
}
