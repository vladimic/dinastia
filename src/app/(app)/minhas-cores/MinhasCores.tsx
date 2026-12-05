"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EditorCores } from "@/components/EditorCores";
import { erroDoTema, mesmoTema, type Tema } from "@/lib/tema";
import { salvarMinhasCores } from "./actions";

export function MinhasCores({ inicial, empresa, segueEmpresa }: { inicial: Tema; empresa: Tema; segueEmpresa: boolean }) {
  const router = useRouter();
  const [t, setT] = useState<Tema>(inicial);
  const [msg, setMsg] = useState<{ erro: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const bloqueio = erroDoTema(t);

  function gravar(valor: Tema | null, texto: string) {
    setMsg(null);
    iniciar(async () => {
      const r = await salvarMinhasCores(valor);
      if (r.ok) {
        setMsg({ erro: false, texto });
        router.refresh();
      } else setMsg({ erro: true, texto: r.erro });
    });
  }

  return (
    <div className="flex w-[34rem] max-w-full flex-col gap-4 rounded-2xl border border-borda bg-white p-5">
      <p className="text-[13px] leading-snug text-tinta">
        {segueEmpresa ? "Você está usando as cores padrão da empresa." : "Você está usando cores próprias."} Escolha as quatro cores-mãe; o resto é calculado. Erro, aviso e as cores das sequências de contemplação não mudam.
      </p>
      <EditorCores key={inicial.p + inicial.d + inicial.a + inicial.f} inicial={inicial} padrao={empresa} rotuloPadrao="Padrão da empresa" aoMudar={setT} />
      {msg && (
        <p role={msg.erro ? "alert" : "status"} className={"rounded-lg px-3 py-2 text-sm font-semibold " + (msg.erro ? "bg-erro-fundo text-erro" : "bg-ok-fundo text-ok")}>
          {msg.texto}
        </p>
      )}
      {bloqueio && <p className="text-[12px] font-semibold text-erro">{bloqueio}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-linha pt-3">
        <button type="button" disabled={pendente || segueEmpresa} onClick={() => gravar(null, "Cores restauradas para o padrão da empresa.")} className="min-h-9 rounded-[10px] border border-borda-campo px-4 text-sm font-semibold text-tinta hover:bg-linha disabled:opacity-40">
          Restaurar padrão da empresa
        </button>
        <button type="button" disabled={pendente || bloqueio !== null || mesmoTema(t, inicial)} onClick={() => gravar(t, "Cores salvas.")} className="min-h-9 rounded-[10px] bg-laranja px-5 text-sm font-bold text-navy hover:brightness-95 disabled:opacity-50">
          {pendente ? "Salvando…" : "Salvar minhas cores"}
        </button>
      </div>
    </div>
  );
}
