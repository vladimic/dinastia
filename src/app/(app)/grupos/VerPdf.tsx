"use client";

import { useState } from "react";
import { urlPdfGrupo } from "../importar/pdfs";

// Abre o último PDF importado do grupo (endereço temporário, só para quem está logado).
export function VerPdf({ numero, assembleia, nome }: { numero: number; assembleia: number; nome: string }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  async function abrir() {
    setErro("");
    setOcupado(true);
    const janela = window.open("", "_blank"); // abre já, no clique, para o navegador não bloquear
    const r = await urlPdfGrupo(numero);
    setOcupado(false);
    if (r.ok && janela) janela.location.href = r.url;
    else {
      janela?.close();
      setErro(r.ok ? "O navegador bloqueou a nova aba." : r.erro);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[12px] text-tinta">
      <span title={nome}>PDF da {assembleia}ª assembleia</span>
      <button type="button" onClick={abrir} disabled={ocupado} className="min-h-8 rounded-[10px] border border-navy bg-white px-3 text-xs font-bold text-navy hover:bg-linha disabled:opacity-60">
        {ocupado ? "Abrindo…" : "Ver PDF"}
      </button>
      {erro && <span role="alert" className="font-semibold text-erro">{erro}</span>}
    </div>
  );
}
