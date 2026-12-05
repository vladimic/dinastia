// Cores do aplicativo: 4 cores-mãe (Principal, Destaque, Apoio e Fundo); todas as outras são calculadas a partir delas.
// O padrão de hoje (ATUAL) usa os valores exatos de globals.css e não injeta nada. Erro, aviso e ok são fixos para todos.
// Sem dependências do servidor: o mesmo cálculo roda na tela de edição (prévia) e no servidor (aplicação por usuário).

export type Tema = { p: string; d: string; a: string; f: string };
export const CHAVES_TEMA = ["p", "d", "a", "f"] as const;
export const NOMES_TEMA: Record<keyof Tema, { nome: string; uso: string }> = {
  p: { nome: "Principal", uso: "menu, textos e títulos" },
  d: { nome: "Destaque", uso: "selecionado, botões e foco" },
  a: { nome: "Apoio", uso: "números e detalhes dourados" },
  f: { nome: "Fundo", uso: "página e superfícies claras" },
};

/** As cores de hoje (valores exatos do app). */
export const TEMA_ATUAL: Tema = { p: "#0d0540", d: "#ff751f", a: "#ceaa5b", f: "#f5f3ee" };
/** Paleta nova: grafite, areia e cinza. */
export const TEMA_GRAFITE: Tema = { p: "#2a2a2a", d: "#dec990", a: "#dec990", f: "#dedede" };

const BRANCO = "#ffffff";
const HEX = /^#[0-9a-f]{6}$/i;

export const hexValido = (v: unknown): v is string => typeof v === "string" && HEX.test(v);
/** Aceita só um objeto com as 4 cores em #rrggbb; devolve minúsculas ou nulo. */
export function lerTema(bruto: unknown): Tema | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const o = bruto as Record<string, unknown>;
  if (!CHAVES_TEMA.every((k) => hexValido(o[k]))) return null;
  return { p: (o.p as string).toLowerCase(), d: (o.d as string).toLowerCase(), a: (o.a as string).toLowerCase(), f: (o.f as string).toLowerCase() };
}
export const mesmoTema = (x: Tema, y: Tema) => CHAVES_TEMA.every((k) => x[k].toLowerCase() === y[k].toLowerCase());

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const paraHex = (c: number[]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
/** Mistura `t` (0 a 1) de `b` em `a`. */
export function misturar(a: string, b: string, t: number) {
  const x = rgb(a);
  const y = rgb(b);
  return paraHex(x.map((v, i) => v * (1 - t) + y[i] * t));
}
function luminancia(h: string) {
  const [r, g, b] = rgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a: string, b: string) {
  const x = luminancia(a);
  const y = luminancia(b);
  const [alto, baixo] = x >= y ? [x, y] : [y, x];
  return (alto + 0.05) / (baixo + 0.05);
}

/** Cores das modalidades nas colunas do simulador: variações da paleta (o usuário não as altera). */
export function modalidades(t: Tema) {
  // Sorteio: dourado (Apoio); Fixo: cinza claro; Lance limitado: bronze (Destaque escurecido); Livre: cinza médio; Fidelidade: taupe escuro.
  const base = { sor: misturar(t.a, t.p, 0.1), fix: misturar(t.f, t.p, 0.2), lim: misturar(t.d, t.p, 0.55), liv: misturar(t.p, BRANCO, 0.4), fid: misturar(t.p, t.d, 0.3) };
  const out: Record<string, string> = {};
  for (const [k, c] of Object.entries(base)) {
    out[`--m-${k}`] = c;
    out[`--mf-${k}`] = misturar(c, BRANCO, k === "fid" ? 0.85 : 0.78);
  }
  return out;
}

/** Todas as variáveis de cor calculadas a partir das 4 cores-mãe. */
export function derivar(t: Tema): Record<string, string> {
  const { p, d, a, f } = t;
  return {
    "--color-navy": p,
    "--color-navy-2": misturar(p, BRANCO, 0.12),
    "--color-navy-3": misturar(p, BRANCO, 0.2),
    "--color-laranja": d,
    "--color-laranja-claro": misturar(d, BRANCO, 0.75),
    "--color-destaque-texto": misturar(d, p, 0.62),
    "--color-ouro": a,
    "--color-ouro-claro": misturar(a, BRANCO, 0.75),
    "--color-ouro-texto": misturar(a, p, 0.6),
    "--color-creme": misturar(f, BRANCO, 0.55),
    "--color-campo": misturar(f, BRANCO, 0.78),
    "--color-linha": misturar(f, BRANCO, 0.5),
    "--color-borda": misturar(f, p, 0.04),
    "--color-borda-campo": misturar(f, p, 0.14),
    "--color-borda-suave": misturar(f, BRANCO, 0.4),
    "--color-lavanda": misturar(p, BRANCO, 0.92),
    "--color-tinta": misturar(p, BRANCO, 0.32),
    "--color-menu-texto": misturar(BRANCO, p, 0.1),
    "--color-menu-suave": misturar(BRANCO, p, 0.38),
    "--color-menu-fraco": misturar(BRANCO, p, 0.6),
    "--color-chave-off": misturar(f, p, 0.1),
    "--color-barra": misturar(p, BRANCO, 0.45),
    "--color-lilas": misturar(p, BRANCO, 0.6),
    ...modalidades(t),
  };
}

/** CSS que sobrepõe as cores do app para esta paleta; nulo quando é a atual (valem os valores de globals.css). */
export function cssDoTema(t: Tema | null): string | null {
  if (!t || mesmoTema(t, TEMA_ATUAL)) return null;
  const v = derivar(t);
  return `:root{${Object.entries(v).map(([k, c]) => `${k}:${c}`).join(";")}}`;
}

export type Checagem = { nome: string; razao: number; minimo: number; ok: boolean };
/** Legibilidade das combinações principais (a tela de edição mostra todas; só as duas primeiras bloqueiam o salvar). */
export function checagens(t: Tema): Checagem[] {
  const v = derivar(t);
  const lista: [string, string, string, number][] = [
    ["Texto principal sobre o fundo da página", t.p, v["--color-creme"], 4.5],
    ["Texto claro do menu sobre a cor principal", v["--color-menu-texto"], t.p, 4.5],
    ["Texto secundário sobre branco", v["--color-tinta"], BRANCO, 4.5],
    ["Números dourados (apoio) sobre branco", v["--color-ouro-texto"], BRANCO, 4.5],
    ["Números de destaque sobre branco", v["--color-destaque-texto"], BRANCO, 4.5],
    ["Texto dos botões sobre o destaque", t.p, t.d, 4.5],
    ["Apoio (detalhes) sobre a cor principal", t.a, t.p, 3],
  ];
  return lista.map(([nome, x, y, minimo]) => {
    const razao = contraste(x, y);
    return { nome, razao, minimo, ok: razao >= minimo };
  });
}
/** Mensagem de erro se a paleta é ilegível demais para ser gravada; nulo se pode. */
export function erroDoTema(t: Tema): string | null {
  const c = checagens(t);
  if (!c[0].ok) return "O texto principal não fica legível sobre o fundo. Escolha um Principal bem mais escuro que o Fundo.";
  if (!c[1].ok) return "A cor Principal precisa ser escura: o menu lateral usa texto claro sobre ela.";
  return null;
}
