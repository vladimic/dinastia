"use client";

import { useEffect, useState } from "react";

// "Exportar imagem": gera a imagem do simulador exatamente como está na tela e mostra uma prévia.
// A pessoa escolhe: baixar, copiar (para colar no WhatsApp Web) ou só fechar. Nada é baixado sozinho.

export function ExportarImagem({ alvoId, nomeArquivo, aoFechar }: { alvoId: string; nomeArquivo: string; aoFechar: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const alvo = document.getElementById(alvoId);
        if (!alvo) throw new Error("tela não encontrada");
        const { toPng } = await import("html-to-image");
        const fundo = getComputedStyle(document.body).backgroundColor || "#f5f3ee";
        const png = await toPng(alvo, { pixelRatio: 2, backgroundColor: fundo, cacheBust: true, style: { padding: "12px" } });
        if (vivo) setUrl(png);
      } catch {
        if (vivo) setErro("Não foi possível gerar a imagem. Tente de novo.");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [alvoId]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [aoFechar]);

  async function copiar() {
    if (!url) return;
    try {
      const blob = await (await fetch(url)).blob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setAviso("Imagem copiada. Cole na conversa.");
    } catch {
      setAviso("Este navegador não deixou copiar. Use Baixar.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" role="dialog" aria-label="Exportar imagem" onClick={aoFechar}>
      <div className="flex max-h-full w-[min(70rem,100%)] flex-col gap-3 rounded-2xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold">Exportar imagem</h2>
          <span role="status" aria-live="polite" className="text-[12px] font-semibold text-ok">
            {aviso}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-borda bg-creme p-2">
          {erro ? (
            <p className="p-6 text-sm font-semibold text-[#9b1c1c]">{erro}</p>
          ) : url ? (
            // eslint-disable-next-line @next/next/no-img-element -- prévia local de uma imagem gerada na hora (data URL)
            <img src={url} alt="Prévia da imagem do simulador" className="mx-auto h-auto max-w-full" />
          ) : (
            <p className="p-6 text-sm text-tinta">Gerando a imagem…</p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="min-h-10 rounded-[10px] border border-borda-campo px-4 text-sm font-semibold text-tinta hover:bg-linha" onClick={aoFechar}>
            Fechar
          </button>
          <button type="button" disabled={!url} className="min-h-10 rounded-[10px] border border-navy px-4 text-sm font-bold text-navy hover:bg-linha disabled:opacity-40" onClick={copiar}>
            Copiar imagem
          </button>
          {url ? (
            <a href={url} download={nomeArquivo} className="flex min-h-10 items-center rounded-[10px] bg-laranja px-4 text-sm font-bold text-navy hover:brightness-95">
              Baixar
            </a>
          ) : (
            <span className="flex min-h-10 items-center rounded-[10px] bg-laranja px-4 text-sm font-bold text-navy opacity-40">Baixar</span>
          )}
        </div>
      </div>
    </div>
  );
}
