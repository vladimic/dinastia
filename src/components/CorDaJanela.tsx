"use client";

import { useEffect } from "react";

// A barra de título do Chrome (app instalado) e a do celular usam a "theme-color": acompanha a cor Principal de quem está logado.
export function CorDaJanela({ cor }: { cor: string }) {
  useEffect(() => {
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    if (metas.length) metas.forEach((m) => (m.content = cor));
    else {
      const m = document.createElement("meta");
      m.name = "theme-color";
      m.content = cor;
      document.head.appendChild(m);
    }
  }, [cor]);
  return null;
}
