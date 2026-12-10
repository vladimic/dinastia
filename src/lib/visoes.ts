// Visões do simulador (Personalizar tela): o que pode ser ligado e desligado em cada família.
// Cada item tem um código fixo (é ele que fica guardado). Item novo do simulador: acrescentar aqui; ele nasce visível
// nas visões que já existem, porque só se guarda o que foi desligado. Item retirado: tirar daqui; o código antigo
// guardado nas visões é ignorado.

export const MAX_VISOES = 8;

export type GrupoVisao = "colunas" | "cabecalho" | "linhas" | "esquerda";
export type ItemVisao = { k: string; n: string; cor?: string };
export type Ocultos = Record<GrupoVisao, string[]>;
export type Visao = { id: number; posicao: number; nome: string; descricao: string; ocultos: Ocultos };

export const TITULO_GRUPO: Record<GrupoVisao, string> = {
  colunas: "Colunas (modalidades)",
  cabecalho: "Cabeçalho de cada coluna",
  linhas: "Linhas (informações)",
  esquerda: "Painel da esquerda",
};

const LINHAS: ItemVisao[] = [
  { k: "carta", n: "Recurso da Carta (embutido)" },
  { k: "proprio", n: "Recurso Próprio (dinheiro)" },
  { k: "total", n: "Lance Total" },
  { k: "credDisp", n: "Crédito Disponível após a Contemplação" },
  { k: "parcela", n: "Valor da Parcela após a Contemplação" },
  { k: "prazo", n: "Prazo Restante" },
  { k: "saldo", n: "Saldo Devedor" },
  { k: "invest", n: "Valor Investido" },
  { k: "cmensal", n: "Custo Mensal" },
  { k: "canual", n: "Custo Anual" },
  { k: "liquido", n: "Crédito - Lance com Recurso Próprio" },
  { k: "dinheiroNovo", n: "Crédito - Lance com Recurso Próprio - Valor Investido" },
];

const CABECALHO: ItemVisao[] = [
  { k: "parcelas", n: "Quantidade do lance (parcelas ou %)" },
  { k: "concorrencia", n: "Concorrência" },
  { k: "proprioPct", n: "% de recurso próprio" },
  { k: "rodape", n: "Texto abaixo da coluna" },
];

// bolinhas do painel Personalizar tela: as mesmas variáveis das colunas do simulador
const COR = { SOR: "var(--m-sor)", FIX: "var(--m-fix)", LIM: "var(--m-lim)", LIV: "var(--m-liv)", FID: "var(--m-fid)" };

/** Famílias que já têm simulador. Serviços e Outros Bens entram aqui quando o simulador deles existir. */
export const REGISTRO: Record<string, Record<GrupoVisao, ItemVisao[]>> = {
  imoveis: {
    colunas: [
      { k: "SOR", n: "Sorteio", cor: COR.SOR },
      { k: "FIX", n: "Lance Fixo", cor: COR.FIX },
      { k: "LIM", n: "Lance Limitado", cor: COR.LIM },
      { k: "LIV", n: "Lance Livre", cor: COR.LIV },
      { k: "FID", n: "Lance Fidelidade", cor: COR.FID },
    ],
    cabecalho: CABECALHO,
    linhas: LINHAS,
    esquerda: [
      { k: "tipoParcela", n: "Barra de tipos de parcela" },
      { k: "furo", n: "Barra do pagamento com furo" },
      { k: "atalhos", n: "Barra de atalhos da contemplação (01, 12, 24…)" },
      { k: "fid", n: "Fidelidade em" },
      { k: "taxa", n: "Taxa de adm. mensal" },
      { k: "parcLance", n: "Parcela para lance" },
      { k: "vagas", n: "Vagas" },
      { k: "validade", n: "Validade" },
      { k: "indice", n: "INCC" },
      { k: "seguro", n: "Seguro" },
    ],
  },
  veiculos: {
    colunas: [
      { k: "SOR", n: "Sorteio", cor: COR.SOR },
      { k: "FIX", n: "Lance Fixo 25%", cor: COR.FIX },
      { k: "LIM", n: "Lance Fixo 40%", cor: COR.LIM },
      { k: "LIV", n: "Lance Livre", cor: COR.LIV },
      { k: "FID", n: "Lance Fidelidade", cor: COR.FID },
    ],
    cabecalho: CABECALHO,
    linhas: LINHAS,
    esquerda: [
      { k: "tipoParcela", n: "Barra de tipos de parcela" },
      { k: "atalhos", n: "Barra de atalhos da contemplação (01, 12, 24…)" },
      { k: "fid", n: "Fidelidade em" },
      { k: "taxa", n: "Taxa + fundo mensal" },
      { k: "categoria", n: "Categoria (crédito + taxas)" },
      { k: "vagas", n: "Vagas" },
      { k: "validade", n: "Validade" },
      { k: "indice", n: "INPC" },
      { k: "seguro", n: "Seguro" },
    ],
  },
};

export const familiaTemVisoes = (familia: string) => familia in REGISTRO;
export const SEM_OCULTOS: Ocultos = { colunas: [], cabecalho: [], linhas: [], esquerda: [] };

/** Veículos usam F25 e F40 nas colunas; na visão (que vale para todas as famílias) o Fixo 25% é o FIX e o Fixo 40% é o LIM. */
export const CODIGO_VISAO: Record<string, string> = { F25: "FIX", F40: "LIM" };
export const codigoVisao = (tipo: string) => CODIGO_VISAO[tipo] ?? tipo;

/** Códigos válidos em qualquer família (a visão guarda os de todas; a tela de cada família só mostra os seus). */
const VALIDOS: Record<GrupoVisao, Set<string>> = (() => {
  const out = { colunas: new Set<string>(), cabecalho: new Set<string>(), linhas: new Set<string>(), esquerda: new Set<string>() };
  for (const reg of Object.values(REGISTRO)) for (const g of Object.keys(out) as GrupoVisao[]) for (const i of reg[g]) out[g].add(i.k);
  return out;
})();

/** Mantém só os códigos que existem hoje em alguma família (itens retirados do simulador somem sozinhos). */
export function limparOcultos(bruto: unknown): Ocultos {
  const out: Ocultos = { colunas: [], cabecalho: [], linhas: [], esquerda: [] };
  if (typeof bruto !== "object" || bruto === null) return out;
  for (const g of Object.keys(out) as GrupoVisao[]) {
    const lista = (bruto as Record<string, unknown>)[g];
    if (!Array.isArray(lista)) continue;
    const texto = lista.filter((x): x is string => typeof x === "string").map((x) => (g === "colunas" ? codigoVisao(x) : x));
    out[g] = [...new Set(texto.filter((x) => VALIDOS[g].has(x)))];
  }
  return out;
}
