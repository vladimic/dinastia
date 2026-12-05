import type { Metadata } from "next";
import { Suspense } from "react";
import { temaDoUsuario } from "@/lib/temaServidor";
import { MinhasCores } from "./MinhasCores";

export const metadata: Metadata = { title: "Minhas cores · Dinastia" };

export default function MinhasCoresPage() {
  return (
    <>
      <header className="border-b border-borda bg-white px-8 py-3">
        <div className="text-[11px] text-tinta">Menu do usuário</div>
        <h1 className="text-xl font-bold leading-tight">Minhas cores</h1>
      </header>
      <div className="px-8 pt-5 pb-10 max-sm:px-4">
        <Suspense fallback={<p className="text-sm text-tinta">Carregando…</p>}>
          <Conteudo />
        </Suspense>
      </div>
    </>
  );
}

async function Conteudo() {
  const { proprio, empresa, efetivo } = await temaDoUsuario();
  return <MinhasCores inicial={efetivo} empresa={empresa} segueEmpresa={proprio === null} />;
}
