import { Suspense } from "react";
import { MenuLateral } from "@/components/MenuLateral";
import { TemaUsuario } from "@/components/TemaUsuario";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-wrap">
      {/* cores do usuário (ou o padrão da empresa) */}
      <Suspense fallback={null}>
        <TemaUsuario />
      </Suspense>
      <MenuLateral />
      <div data-conteudo className="flex min-w-0 flex-[999_1_560px] flex-col">{children}</div>
    </div>
  );
}
