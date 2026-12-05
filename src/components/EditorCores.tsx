"use client";

import { useState } from "react";
import { CHAVES_TEMA, NOMES_TEMA, TEMA_ATUAL, TEMA_GRAFITE, checagens, derivar, hexValido, mesmoTema, type Tema } from "@/lib/tema";

// Editor das 4 cores-mãe com prévia de legibilidade. Usado em Parâmetros globais (padrão da empresa, junto do formulário)
// e em Minhas cores. `nomeCampo` (opcional) cria campos escondidos tema_p, tema_d, tema_a e tema_f para o formulário.

type Props = {
  inicial: Tema;
  /** valor ao clicar em "Padrão da empresa" (em Parâmetros globais, as cores de hoje) */
  padrao: Tema;
  rotuloPadrao: string;
  /** prefixo dos campos escondidos do formulário (ex.: "tema_") */
  prefixoCampo?: string;
  aoMudar?: (t: Tema) => void;
};

export function EditorCores({ inicial, padrao, rotuloPadrao, prefixoCampo, aoMudar }: Props) {
  const [t, setT] = useState<Tema>(inicial);
  const [texto, setTexto] = useState<Tema>(inicial);
  const mudar = (novo: Tema) => {
    setT(novo);
    setTexto(novo);
    aoMudar?.(novo);
  };
  const v = derivar(t);
  const ch = checagens(t);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {CHAVES_TEMA.map((k) => (
          <label key={k} className="flex flex-col gap-1 text-xs font-semibold text-tinta">
            <span>
              {NOMES_TEMA[k].nome} <span className="font-normal">· {NOMES_TEMA[k].uso}</span>
            </span>
            <span className="flex items-center gap-2">
              <input type="color" aria-label={NOMES_TEMA[k].nome} value={t[k]} onChange={(e) => mudar({ ...t, [k]: e.target.value.toLowerCase() })} className="h-8 w-11 shrink-0 cursor-pointer rounded-md border border-borda-campo bg-white p-0.5" />
              <input
                className="campo-sm font-mono uppercase"
                style={{ textAlign: "left", textAlignLast: "left" }}
                maxLength={7}
                aria-label={`${NOMES_TEMA[k].nome} (código)`}
                value={texto[k]}
                onChange={(e) => {
                  const valor = e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value;
                  setTexto({ ...texto, [k]: valor });
                  if (hexValido(valor)) {
                    const novo = { ...t, [k]: valor.toLowerCase() };
                    setT(novo);
                    aoMudar?.(novo);
                  }
                }}
                onBlur={() => setTexto(t)}
              />
            </span>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => mudar(padrao)} aria-pressed={mesmoTema(t, padrao)} className={"min-h-8 rounded-[10px] border px-3 text-xs font-bold " + (mesmoTema(t, padrao) ? "border-laranja bg-laranja-claro text-navy" : "border-borda-campo text-tinta hover:bg-linha")}>
          {rotuloPadrao}
        </button>
        {!mesmoTema(padrao, TEMA_ATUAL) && (
          <button type="button" onClick={() => mudar(TEMA_ATUAL)} aria-pressed={mesmoTema(t, TEMA_ATUAL)} className={"min-h-8 rounded-[10px] border px-3 text-xs font-bold " + (mesmoTema(t, TEMA_ATUAL) ? "border-laranja bg-laranja-claro text-navy" : "border-borda-campo text-tinta hover:bg-linha")}>
            Cores de hoje
          </button>
        )}
        <button type="button" onClick={() => mudar(TEMA_GRAFITE)} aria-pressed={mesmoTema(t, TEMA_GRAFITE)} className={"min-h-8 rounded-[10px] border px-3 text-xs font-bold " + (mesmoTema(t, TEMA_GRAFITE) ? "border-laranja bg-laranja-claro text-navy" : "border-borda-campo text-tinta hover:bg-linha")}>
          Grafite e areia
        </button>
      </div>

      {/* prévia: a paleta calculada, com a mesma lógica do app */}
      <div className="flex overflow-hidden rounded-xl border border-borda text-[11px] font-bold" aria-label="Prévia da paleta" style={{ background: v["--color-creme"] }}>
        <div className="flex w-24 flex-col gap-1 p-2" style={{ background: t.p, color: v["--color-menu-texto"] }}>
          <span style={{ color: t.a, fontFamily: "Georgia, serif", fontSize: 14 }}>Dinastia</span>
          <span className="rounded px-1.5 py-0.5" style={{ background: v["--color-navy-2"], boxShadow: `inset 3px 0 0 ${t.d}` }}>Menu</span>
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-2" style={{ color: t.p }}>
          <span className="w-fit rounded-md px-2 py-1" style={{ background: t.d, color: t.p }}>Botão</span>
          <span style={{ color: v["--color-destaque-texto"], fontSize: 16 }}>24 meses</span>
          <span style={{ color: v["--color-ouro-texto"] }}>R$ 115.000,00</span>
          <span style={{ color: v["--color-tinta"] }} className="font-normal">Texto secundário</span>
        </div>
        <div className="flex gap-1 p-2">
          {["sor", "fix", "lim", "liv", "fid"].map((m) => (
            <span key={m} className="h-9 w-4 rounded" style={{ background: v[`--mf-${m}`], borderTop: `4px solid ${v[`--m-${m}`]}` }} title="modalidade" />
          ))}
        </div>
      </div>

      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[12px]">
        {ch.map((c) => (
          <li key={c.nome} className="flex justify-between gap-3">
            <span className="text-tinta">{c.nome}</span>
            <span className={"tabular-nums font-bold " + (c.ok ? "text-ok" : "text-erro")}>
              {c.razao.toFixed(1).replace(".", ",")} · {c.ok ? "legível" : "fraco"}
            </span>
          </li>
        ))}
      </ul>

      {prefixoCampo && CHAVES_TEMA.map((k) => <input key={k} type="hidden" name={prefixoCampo + k} value={t[k]} />)}
    </div>
  );
}
