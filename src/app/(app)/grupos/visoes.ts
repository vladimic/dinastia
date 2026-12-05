"use server";

import { createClient } from "@/lib/supabase/server";
import { MAX_VISOES, familiaTemVisoes, limparOcultos, type Ocultos, type Visao } from "@/lib/visoes";

// Visões do simulador: cada usuário só enxerga e altera as suas (a regra está no banco: visao_simulador).

type Linha = { id: number; posicao: number; nome: string; descricao: string; ocultos: unknown };
const paraVisao = (familia: string, l: Linha): Visao => ({ id: l.id, posicao: l.posicao, nome: l.nome, descricao: l.descricao, ocultos: limparOcultos(familia, l.ocultos) });

export async function listarVisoes(familia: string): Promise<Visao[]> {
  if (!familiaTemVisoes(familia)) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("visao_simulador").select("id, posicao, nome, descricao, ocultos").eq("familia", familia).order("posicao");
  return ((data ?? []) as Linha[]).map((l) => paraVisao(familia, l));
}

/** Cria a próxima visão livre (1 a 8), copiando o que está oculto na visão de origem (ou nada oculto, a partir do Simulador completo). */
export async function criarVisao(familia: string, copiarOcultos: Ocultos | null): Promise<{ ok: true; visao: Visao } | { ok: false; erro: string }> {
  if (!familiaTemVisoes(familia)) return { ok: false, erro: "Esta família ainda não tem simulador." };
  const supabase = await createClient();
  const { data: existentes, error } = await supabase.from("visao_simulador").select("posicao").eq("familia", familia);
  if (error) return { ok: false, erro: "Não foi possível criar a visão. Tente de novo." };
  const usadas = new Set((existentes ?? []).map((v) => v.posicao as number));
  let posicao = 0;
  for (let p = 1; p <= MAX_VISOES; p++) if (!usadas.has(p)) { posicao = p; break; }
  if (!posicao) return { ok: false, erro: `Limite de ${MAX_VISOES} visões. Remova uma para criar outra.` };
  const { data, error: e2 } = await supabase
    .from("visao_simulador")
    .insert({ familia, posicao, nome: `Visão ${posicao}`, descricao: "", ocultos: limparOcultos(familia, copiarOcultos) })
    .select("id, posicao, nome, descricao, ocultos")
    .single();
  if (e2 || !data) return { ok: false, erro: "Não foi possível criar a visão. Tente de novo." };
  return { ok: true, visao: paraVisao(familia, data as Linha) };
}

export async function salvarVisao(id: number, familia: string, dados: { nome: string; descricao: string; ocultos: Ocultos }): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (!Number.isInteger(id) || !familiaTemVisoes(familia)) return { ok: false, erro: "Visão inválida." };
  const nome = String(dados.nome ?? "").trim().slice(0, 22);
  if (!nome) return { ok: false, erro: "Dê um nome à visão." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("visao_simulador")
    .update({ nome, descricao: String(dados.descricao ?? "").slice(0, 300), ocultos: limparOcultos(familia, dados.ocultos) })
    .eq("id", id);
  return error ? { ok: false, erro: "Não foi possível salvar. Tente de novo." } : { ok: true };
}

export async function removerVisao(id: number): Promise<{ ok: boolean }> {
  if (!Number.isInteger(id)) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("visao_simulador").delete().eq("id", id);
  return { ok: !error };
}

/** Grava a nova ordem das abas (ids na ordem escolhida ao arrastar). */
export async function reordenarVisoes(familia: string, ids: number[]): Promise<{ ok: boolean }> {
  if (!familiaTemVisoes(familia) || !ids.every(Number.isInteger) || ids.length > MAX_VISOES) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reordenar_visoes", { p_familia: familia, p_ids: ids });
  return { ok: !error };
}
