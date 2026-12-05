import { CorDaJanela } from "./CorDaJanela";
import { cssDoTema } from "@/lib/tema";
import { temaDoUsuario } from "@/lib/temaServidor";

// Aplica as cores de quem está logado (as dele ou as padrão da empresa). Com as cores de hoje não escreve nada.
export async function TemaUsuario() {
  const { efetivo } = await temaDoUsuario();
  const css = cssDoTema(efetivo);
  return (
    <>
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <CorDaJanela cor={efetivo.p} />
    </>
  );
}
