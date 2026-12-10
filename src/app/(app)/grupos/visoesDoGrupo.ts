import "server-only";
import { createClient } from "@/lib/supabase/server";
import { familiaTemVisoes } from "@/lib/visoes";
import { listarVisoes } from "./visoes";

/** Visões do simulador do usuário (valem para todas as famílias; vazio se o grupo não existe ou a família ainda não tem simulador). */
export async function visoesDoGrupo(numero: number) {
  const supabase = await createClient();
  const { data } = await supabase.from("grupo").select("familia").eq("numero", numero).maybeSingle();
  return data?.familia && familiaTemVisoes(data.familia as string) ? listarVisoes() : [];
}
