import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { APP_VERSION } from "@/lib/version";

// Backup lógico: tudo por chave natural (número do grupo + nº da assembleia), sem ids internos.
// Restaurar = repor o que falta e devolver os dados do grupo como estavam; nunca apaga nada.

export const FORMATO_BACKUP = 1;

type Linha = Record<string, unknown>;

// Regra de uma modalidade a partir de uma linha de backup, nova ou do formato antigo
// (que tinha base ofertado/categoria, % da categoria, texto e recurso próprio, hoje calculados ou fora do modelo).
function modalidadeDoBackup(m: Linha) {
  // formato atual traz lance_pct (veículos); o antigo tinha embutido_base "ofertado"/"categoria" com outro sentido
  const antigo = "embutido_base" in m && !("lance_pct" in m);
  const parc = antigo ? (m.embutido_base === "categoria" || m.tipo === "FIX" ? m.embutido_max_parcelas : null) : m.embutido_max_parcelas;
  const pct = antigo ? (m.embutido_base === "ofertado" ? num(m.embutido_pct) : null) : num(m.embutido_pct);
  return {
    tipo: m.tipo,
    max: m.max_parcelas_lance,
    emb_parc: parc ?? null,
    emb_pct: pct,
    a_partir: m.a_partir_assembleia_cota,
    req: m.requisitos,
    ...(antigo ? {} : { lance_pct: num(m.lance_pct), max_lance_pct: num(m.max_lance_pct), emb_base: m.embutido_base === "categoria" ? "categoria" : "lance" }),
  };
}

/** Tipos de parcela reduzida de veículos que deixaram de existir: hoje é tudo "RED". */
const TIPOS_REDUZIDA_ANTIGOS = new Set(["PLANO_40", "PLANO_50", "PLANO_75", "CLEARANCE", "RED_50"]);

async function todas(supabase: SupabaseClient, tabela: string, select = "*", ordem?: string) {
  const out: Linha[] = [];
  for (let de = 0; ; de += 1000) {
    let q = supabase.from(tabela).select(select).range(de, de + 999);
    if (ordem) q = q.order(ordem);
    const { data, error } = await q;
    if (error) throw new Error(`${tabela}: ${error.message}`);
    out.push(...((data ?? []) as unknown as Linha[]));
    if (!data || data.length < 1000) return out;
  }
}

export async function exportarBackup(supabase: SupabaseClient, email: string) {
  const [parametros, indices, tiposContemplacao, tiposParcela, grupos, versoes, visoes, temasUsuarios] = await Promise.all([
    todas(supabase, "parametros_gerais"),
    todas(supabase, "indice_correcao", "*", "sigla"),
    todas(supabase, "tipo_contemplacao", "*", "codigo"),
    todas(supabase, "tipo_parcela", "*", "codigo"),
    todas(supabase, "grupo", "*", "numero"),
    todas(
      supabase,
      "grupo_assembleia",
      `grupo_numero, assembleia_numero, data_assembleia, prazo_cota_meses, creditos, observacoes,
       aprovado_por, aprovado_em, pagamento_com_furo, fidelidade_meses,
       arquivo:arquivo_importado(nome, hash_sha256, status, recebido_em, dados_extraidos),
       tipos_parcela:grupo_assembleia_tipo_parcela(tipo_parcela, fase1_pct, fase1_parcelas, fase2_parcelas),
       modalidades:grupo_modalidade(tipo, max_parcelas_lance, embutido_max_parcelas, embutido_pct, embutido_base, lance_pct, max_lance_pct,
         a_partir_assembleia_cota, requisitos),
       faixas:grupo_sequencia_faixa(assembleia_de, assembleia_ate, demais_tipo, demais_tipo_2,
         itens:grupo_sequencia(ordem, tipo, quantidade))`,
      "id",
    ),
    // visões do simulador de todos os usuários (o administrador as lê; só ele exporta)
    todas(supabase, "visao_simulador", "usuario_email, posicao, nome, descricao, ocultos", "usuario_email"),
    // cores de cada usuário (só as personalizadas; o administrador lê todas)
    todas(supabase, "usuario", "email, tema", "email"),
  ]);
  const temas = temasUsuarios.filter((u) => u.tema !== null && u.tema !== undefined);

  return {
    app: "dinastia",
    formato: FORMATO_BACKUP,
    versao_app: APP_VERSION,
    gerado_em: new Date().toISOString(),
    gerado_por: email,
    contagem: {
      grupos: grupos.length,
      versoes: versoes.length,
      indices: indices.length,
      tipos_contemplacao: tiposContemplacao.length,
      tipos_parcela: tiposParcela.length,
      visoes: visoes.length,
      temas: temas.length,
    },
    dados: { parametros, indices, tiposContemplacao, tiposParcela, grupos, versoes, visoes, temas },
  };
}

export type Backup = Awaited<ReturnType<typeof exportarBackup>>;

export type ResultadoRestauracao = {
  versoesRepostas: number;
  versoesExistentes: number;
  gruposAtualizados: number;
  cadastrosAtualizados: number;
  visoesRestauradas: number;
  temasRestaurados: number;
  erros: string[];
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function validarBackup(b: unknown): asserts b is Backup {
  const x = b as Partial<Backup> | null;
  if (!x || x.app !== "dinastia") throw new Error("Este arquivo não é um backup do Dinastia.");
  if (x.formato !== FORMATO_BACKUP) throw new Error(`Formato de backup ${String(x.formato)} não suportado.`);
  if (!x.dados || !Array.isArray(x.dados.grupos) || !Array.isArray(x.dados.versoes))
    throw new Error("Backup incompleto: faltam grupos ou versões.");
}

// Campos da versão que voltam como estavam no backup (furo é edição manual; fidelidade nulo não sobrescreve)
async function restaurarFuro(supabase: SupabaseClient, v: Linha, r: ResultadoRestauracao) {
  const campos: Record<string, unknown> = {};
  if (typeof v.pagamento_com_furo === "boolean") campos.pagamento_com_furo = v.pagamento_com_furo;
  if (typeof v.fidelidade_meses === "number") campos.fidelidade_meses = v.fidelidade_meses;
  if (!Object.keys(campos).length) return;
  const { error } = await supabase
    .from("grupo_assembleia")
    .update(campos)
    .eq("grupo_numero", v.grupo_numero)
    .eq("assembleia_numero", v.assembleia_numero);
  if (error) r.erros.push(`versão ${v.grupo_numero}/${v.assembleia_numero}: furo/fidelidade: ${error.message}`);
}

export async function restaurarBackup(supabase: SupabaseClient, b: Backup, email: string): Promise<ResultadoRestauracao> {
  const r: ResultadoRestauracao = {
    versoesRepostas: 0,
    versoesExistentes: 0,
    gruposAtualizados: 0,
    cadastrosAtualizados: 0,
    visoesRestauradas: 0,
    temasRestaurados: 0,
    erros: [],
  };
  const d = b.dados;

  // 1) cadastros de apoio (chave natural)
  for (const [tabela, linhas, chave] of [
    ["parametros_gerais", d.parametros, "id"],
    ["indice_correcao", d.indices, "sigla"],
    ["tipo_contemplacao", d.tiposContemplacao, "familia,codigo"],
    ["tipo_parcela", d.tiposParcela, "familia,codigo"],
  ] as const) {
    const semCan =
      tabela === "tipo_contemplacao"
        ? (linhas ?? []).filter((l) => l.codigo !== "CAN") // o Sorteio Cancelada não existe mais
        : tabela === "tipo_parcela"
          ? (linhas ?? []).filter((l) => !((l.familia === "veiculos" || l.familia === undefined) && TIPOS_REDUZIDA_ANTIGOS.has(String(l.codigo)))) // as reduzidas de veículos viraram um tipo só (RED)
          : linhas;
    // backups antigos não têm família: eram todos de imóveis
    const lista = tabela === "tipo_contemplacao" || tabela === "tipo_parcela" ? semCan?.map((l) => ({ familia: "imoveis", ...l })) : semCan;
    if (!lista?.length) continue;
    const { error } = await supabase.from(tabela).upsert(lista, { onConflict: chave });
    if (error) r.erros.push(`${tabela}: ${error.message}`);
    else r.cadastrosAtualizados += lista.length;
  }

  // 2) versões que faltam, pela mesma função da importação de PDF
  const { data: existentes, error: e1 } = await supabase.from("grupo_assembleia").select("grupo_numero, assembleia_numero").range(0, 99999);
  if (e1) throw new Error(e1.message);
  const tem = new Set((existentes ?? []).map((v) => `${v.grupo_numero}/${v.assembleia_numero}`));
  const grupoPorNumero = new Map(d.grupos.map((g) => [Number(g.numero), g]));

  for (const v of d.versoes as Linha[]) {
    const chave = `${v.grupo_numero}/${v.assembleia_numero}`;
    if (tem.has(chave)) {
      r.versoesExistentes++;
      await restaurarFuro(supabase, v, r);
      continue;
    }
    const g = grupoPorNumero.get(Number(v.grupo_numero));
    if (!g) {
      r.erros.push(`versão ${chave}: grupo não está no backup`);
      continue;
    }
    const arq = (v.arquivo ?? {}) as Linha;
    const payload = {
      numero: Number(v.grupo_numero),
      assembleia: Number(v.assembleia_numero),
      arquivo: arq.nome ?? "backup",
      hash: arq.hash_sha256 ?? null,
      auditoria: arq.dados_extraidos ?? null,
      aprovado_por: v.aprovado_por ?? `restaurado por ${email}`,
      grupo: {
        familia: g.familia,
        prazo_grupo_meses: g.prazo_grupo_meses,
        participantes: g.participantes,
        taxa_adm_total: g.taxa_adm_total,
        fundo_reserva: g.fundo_reserva,
        indice: g.indice,
        mes_reajuste: g.mes_reajuste,
        primeira_correcao: g.primeira_correcao,
        dia_vencimento: g.dia_vencimento,
        parcela_minima_pct: g.parcela_minima_pct ?? null,
      },
      versao: {
        data_assembleia: v.data_assembleia,
        prazo_cota: v.prazo_cota_meses,
        observacoes: v.observacoes,
        pagamento_com_furo: v.pagamento_com_furo === true,
        creditos: ((v.creditos as unknown[]) ?? []).map(num),
        // backups antigos têm Plano 40/50/75, Clearance e Reduzida 50% de veículos: hoje é tudo "RED"
        tipos_parcela: [...new Set(((v.tipos_parcela as Linha[]) ?? []).map((t) => (g.familia === "veiculos" && TIPOS_REDUZIDA_ANTIGOS.has(String(t.tipo_parcela)) ? "RED" : t.tipo_parcela)))],
        planos_fase: ((v.tipos_parcela as Linha[]) ?? [])
          .filter((t) => t.fase1_pct !== null && t.fase1_pct !== undefined)
          .map((t) => ({
            tipo: "RED",
            fase1_pct: t.tipo_parcela === "RED_50" && t.fase1_parcelas == null ? 50 : num(t.fase1_pct),
            fase1_parcelas: t.fase1_parcelas,
            fase2_parcelas: t.fase2_parcelas,
          })),
        modalidades: ((v.modalidades as Linha[]) ?? []).filter((m) => m.tipo !== "CAN").map(modalidadeDoBackup),
        faixas: ((v.faixas as Linha[]) ?? []).map((f) => ({
          de: f.assembleia_de,
          ate: f.assembleia_ate,
          demais: f.demais_tipo === "CAN" ? null : f.demais_tipo,
          demais2: f.demais_tipo_2 ?? null,
          itens: [...((f.itens as Linha[]) ?? [])]
            .filter((i) => i.tipo !== "CAN")
            .sort((a, b) => Number(a.ordem) - Number(b.ordem))
            .map((i) => ({ tipo: i.tipo, qtd: i.quantidade })),
        })),
      },
    };
    const { error } = await supabase.rpc("aplicar_importacao", { p: payload });
    if (error) r.erros.push(`versão ${chave}: ${error.message}`);
    else {
      r.versoesRepostas++;
      await restaurarFuro(supabase, v, r);
    }
  }

  // 3) dados do grupo exatamente como no backup (inclui edições manuais, ex.: fundo de reserva)
  // seguro_pct_mes saiu do grupo (0004): exportações antigas ainda trazem o campo
  const grupos = d.grupos.map(({ criado_em: _c, atualizado_em: _a, seguro_pct_mes: _s, ...g }) => g);
  for (let i = 0; i < grupos.length; i += 200) {
    const lote = grupos.slice(i, i + 200);
    const { error } = await supabase.from("grupo").upsert(lote, { onConflict: "numero" });
    if (error) r.erros.push(`grupos: ${error.message}`);
    else r.gruposAtualizados += lote.length;
  }

  // 4) visões do simulador de cada usuário (backups antigos não as trazem)
  const visoesBruto = Array.isArray((d as { visoes?: unknown }).visoes) ? ((d as { visoes: Linha[] }).visoes) : [];
  // as visões agora valem para todas as famílias (0046): backups antigos trazem `familia`,
  // então ordena (imóveis primeiro) e renumera de 1 a 8 por usuário
  const porUsuario = new Map<string, Linha[]>();
  for (const v of visoesBruto) {
    const email = String(v.usuario_email ?? "").toLowerCase();
    if (!email) continue;
    porUsuario.set(email, [...(porUsuario.get(email) ?? []), v]);
  }
  const visoes: Linha[] = [];
  for (const [email, lista] of porUsuario) {
    lista
      .sort((a, b) => Number(b.familia === "imoveis") - Number(a.familia === "imoveis") || Number(a.posicao) - Number(b.posicao))
      .slice(0, 8)
      .forEach((v, i) => visoes.push({ ...v, usuario_email: email, posicao: i + 1 }));
  }
  for (let i = 0; i < visoes.length; i += 200) {
    const lote = visoes.slice(i, i + 200).map((v) => ({ usuario_email: v.usuario_email, posicao: v.posicao, nome: v.nome, descricao: v.descricao ?? "", ocultos: v.ocultos ?? {} }));
    const { error } = await supabase.from("visao_simulador").upsert(lote, { onConflict: "usuario_email,posicao" });
    if (error) r.erros.push(`visões do simulador: ${error.message}`);
    else r.visoesRestauradas += lote.length;
  }

  // 5) cores de cada usuário (backups antigos não as trazem; só vale para quem já está cadastrado)
  const temas = Array.isArray((d as { temas?: unknown }).temas) ? (d as { temas: Linha[] }).temas : [];
  for (const t of temas) {
    const { error, count } = await supabase.from("usuario").update({ tema: t.tema }, { count: "exact" }).eq("email", String(t.email ?? "").toLowerCase());
    if (error) r.erros.push(`cores de ${String(t.email)}: ${error.message}`);
    else if (count) r.temasRestaurados++;
  }

  return r;
}
