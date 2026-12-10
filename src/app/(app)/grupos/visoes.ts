"use server";

import { createClient } from "@/lib/supabase/server";
import { usuarioAtual } from "@/lib/usuario";
import { MAX_VISOES, limparOcultos, type Ocultos, type Visao } from "@/lib/visoes";

// Visões do simulador: cada usuário só enxerga e altera as suas (a regra está no banco: visao_simulador).

type Linha = { id: number; posicao: number; nome: string; descricao: string; ocultos: unknown };
const paraVisao = (l: Linha): Visao => ({ id: l.id, posicao: l.posicao, nome: l.nome, descricao: l.descricao, ocultos: limparOcultos(l.ocultos) });

// o administrador também lê as visões dos outros: por isso o filtro pelo e-mail de quem está logado
const emailAtual = async () => (await usuarioAtual())?.email.toLowerCase() ?? null;

/** As visões de quem está logado: valem para todas as famílias. */
export async function listarVisoes(): Promise<Visao[]> {
  const email = await emailAtual();
  if (!email) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("visao_simulador").select("id, posicao, nome, descricao, ocultos").eq("usuario_email", email).order("posicao");
  return ((data ?? []) as Linha[]).map(paraVisao);
}

/** Cria a próxima visão livre (1 a 8), copiando o que está oculto na visão de origem (ou nada oculto, a partir do Simulador completo). */
export async function criarVisao(copiarOcultos: Ocultos | null): Promise<{ ok: true; visao: Visao } | { ok: false; erro: string }> {
  const email = await emailAtual();
  if (!email) return { ok: false, erro: "Sessão expirada. Entre de novo." };
  const supabase = await createClient();
  const { data: existentes, error } = await supabase.from("visao_simulador").select("posicao").eq("usuario_email", email);
  if (error) return { ok: false, erro: "Não foi possível criar a visão. Tente de novo." };
  const usadas = new Set((existentes ?? []).map((v) => v.posicao as number));
  let posicao = 0;
  for (let p = 1; p <= MAX_VISOES; p++) if (!usadas.has(p)) { posicao = p; break; }
  if (!posicao) return { ok: false, erro: `Limite de ${MAX_VISOES} visões. Remova uma para criar outra.` };
  const { data, error: e2 } = await supabase
    .from("visao_simulador")
    .insert({ posicao, nome: `Visão ${posicao}`, descricao: "", ocultos: limparOcultos(copiarOcultos) })
    .select("id, posicao, nome, descricao, ocultos")
    .single();
  if (e2 || !data) return { ok: false, erro: "Não foi possível criar a visão. Tente de novo." };
  return { ok: true, visao: paraVisao(data as Linha) };
}

export async function salvarVisao(id: number, dados: { nome: string; descricao: string; ocultos: Ocultos }): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (!Number.isInteger(id)) return { ok: false, erro: "Visão inválida." };
  const nome = String(dados.nome ?? "").trim().slice(0, 22);
  if (!nome) return { ok: false, erro: "Dê um nome à visão." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("visao_simulador")
    .update({ nome, descricao: String(dados.descricao ?? "").slice(0, 300), ocultos: limparOcultos(dados.ocultos) })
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
export async function reordenarVisoes(ids: number[]): Promise<{ ok: boolean }> {
  if (!ids.every(Number.isInteger) || ids.length > MAX_VISOES) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reordenar_visoes", { p_ids: ids });
  return { ok: !error };
}
