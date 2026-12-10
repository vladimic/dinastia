"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { REGISTRO, TITULO_GRUPO, type GrupoVisao, type Ocultos, type Visao } from "@/lib/visoes";
import { salvarVisao } from "./visoes";

// "Personalizar tela": painel lateral para nomear a visão, descrever (aparece ao passar o mouse na aba) e marcar o que aparece no simulador.
// Cada alteração é gravada sozinha, um instante depois de mexer.

type Props = { visao: Visao; familia: string; aoMudar: (v: Visao) => void; aoRemover: () => void; aoFechar: () => void };

export function PersonalizarVisao({ visao, familia, aoMudar, aoRemover, aoFechar }: Props) {
  const reg = REGISTRO[familia];
  const [rascunho, setRascunho] = useState<Visao>(visao);
  const [estado, setEstado] = useState<"ocioso" | "salvando" | "salvo" | string>("ocioso");
  const [confirmaRemover, setConfirmaRemover] = useState(false);
  const [, iniciar] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultima = useRef(rascunho);

  function gravar(v: Visao) {
    ultima.current = v;
    aoMudar(v); // a tela já reflete a mudança
    setEstado("salvando");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      iniciar(async () => {
        const r = await salvarVisao(v.id, { nome: v.nome, descricao: v.descricao, ocultos: v.ocultos });
        setEstado(r.ok ? "salvo" : r.erro);
      });
    }, 450);
  }
  // ao fechar o painel, o que ainda não foi gravado é enviado
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        const v = ultima.current;
        void salvarVisao(v.id, { nome: v.nome, descricao: v.descricao, ocultos: v.ocultos });
      }
    },
    [familia],
  );
  // com o painel aberto, o menu da esquerda some e o conteúdo da página ganha uma margem do tamanho do painel (globals.css),
  // para o painel não ficar por cima dos lances
  useEffect(() => {
    document.documentElement.dataset.personalizando = "";
    return () => {
      delete document.documentElement.dataset.personalizando;
    };
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [aoFechar]);

  const mudar = (parcial: Partial<Visao>) => {
    const novo = { ...rascunho, ...parcial };
    setRascunho(novo);
    gravar(novo);
  };
  const alternar = (g: GrupoVisao, k: string, ligado: boolean) => {
    const lista = rascunho.ocultos[g].filter((x) => x !== k);
    const ocultos: Ocultos = { ...rascunho.ocultos, [g]: ligado ? lista : [...lista, k] };
    mudar({ ocultos });
  };
  // marcar/desmarcar todas mexe só nos itens desta família; os códigos das outras famílias ficam como estão
  const todos = (g: GrupoVisao, ligar: boolean) => {
    const meus = new Set(reg[g].map((i) => i.k));
    const outros = rascunho.ocultos[g].filter((x) => !meus.has(x));
    mudar({ ocultos: { ...rascunho.ocultos, [g]: ligar ? outros : [...outros, ...meus] } });
  };

  return (
    <>
      <aside role="dialog" aria-label="Personalizar tela" className="fixed inset-y-0 right-0 z-40 flex w-[min(24rem,100%)] flex-col gap-4 overflow-y-auto border-l border-borda-campo bg-white p-4 shadow-[-18px_0_40px_rgba(10,10,20,0.18)]">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-bold">Personalizar tela</h2>
          <span role="status" aria-live="polite" className={"text-[11px] font-semibold " + (estado === "salvo" ? "text-ok" : estado === "salvando" || estado === "ocioso" ? "text-tinta" : "text-erro")}>
            {estado === "salvando" ? "Salvando…" : estado === "salvo" ? "Salvo ✓" : estado === "ocioso" ? "" : estado}
          </span>
        </div>

        <label className="flex flex-col gap-1 text-[12px] font-bold text-tinta">
          Nome da visão
          <input className="campo-sm" style={{ textAlign: "left", textAlignLast: "left" }} maxLength={22} value={rascunho.nome} onChange={(e) => mudar({ nome: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-bold text-tinta">
          Descrição (aparece ao passar o mouse na aba)
          <textarea
            rows={3}
            maxLength={300}
            className="w-full resize-y rounded-lg border border-borda-campo bg-white p-2 text-[13px] leading-snug font-normal outline-none focus:border-laranja"
            value={rascunho.descricao}
            onChange={(e) => mudar({ descricao: e.target.value })}
            placeholder="Ex.: Cliente sem dinheiro: só sorteio e lance fixo"
          />
        </label>

        {(Object.keys(TITULO_GRUPO) as GrupoVisao[]).map((g) => (
          <fieldset key={g} className="m-0 flex min-w-0 flex-col gap-0.5 border-0 p-0">
            <legend className="mb-1 flex w-full items-baseline justify-between gap-2 p-0 text-[10px] font-extrabold tracking-wider text-ouro-texto uppercase">
              {TITULO_GRUPO[g]}
              <span className="flex gap-2 text-[11px] font-semibold tracking-normal normal-case">
                <button type="button" className="text-tinta underline hover:text-navy" onClick={() => todos(g, true)}>
                  marcar todas
                </button>
                <button type="button" className="text-tinta underline hover:text-navy" onClick={() => todos(g, false)}>
                  desmarcar
                </button>
              </span>
            </legend>
            {reg[g].map((i) => (
              <label key={i.k} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] hover:bg-linha">
                <input type="checkbox" className="h-4 w-4 shrink-0 accent-laranja" checked={!rascunho.ocultos[g].includes(i.k)} onChange={(e) => alternar(g, i.k, e.target.checked)} />
                {i.cor && <i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: i.cor }} />}
                {i.n}
              </label>
            ))}
          </fieldset>
        ))}
        <p className="text-[11px] leading-snug text-tinta">Crédito contratado, parcela antes da contemplação e o campo de meses da contemplação ficam sempre visíveis: eles alimentam a conta.</p>

        <div className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t border-linha bg-white pt-3">
          {confirmaRemover ? (
            <div className="flex items-center gap-2 text-[13px]">
              <span className="flex-1 font-semibold">Remover esta visão?</span>
              <button type="button" className="min-h-9 rounded-[10px] bg-erro px-3 text-xs font-bold text-white hover:brightness-110" onClick={aoRemover}>
                Sim, remover
              </button>
              <button type="button" className="min-h-9 rounded-[10px] border border-borda-campo px-3 text-xs font-bold text-tinta hover:bg-linha" onClick={() => setConfirmaRemover(false)}>
                Não
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button type="button" className="min-h-10 rounded-[10px] border border-borda-campo px-3 text-sm font-semibold text-tinta hover:bg-linha" onClick={() => setConfirmaRemover(true)}>
                Remover visão
              </button>
              <button type="button" className="min-h-10 flex-1 rounded-[10px] bg-laranja px-4 text-sm font-bold text-navy hover:brightness-95" onClick={aoFechar}>
                Fechar
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
