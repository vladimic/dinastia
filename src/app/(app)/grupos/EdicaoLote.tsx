"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { alternarTipoParcela, carregarLote, definirPagamentoComFuro, definirReduzidaVeiculo, fecharLote, type DadosLote, type LinhaLote } from "./actions";
import { useFiltrosGrupos } from "./FiltrosGrupos";
import type { ItemGrupo } from "./SeletorGrupo";

// Edição em lote (botão do cabeçalho de Grupos e Tabelas): uma tabela com todos os grupos da família, em que se liga ou desliga
// cada tipo de parcela e o furo. Cada clique já grava na base. Os filtros são os mesmos da lista de grupos.
// Os filtros valem para o que foi lido ao abrir: a linha não some da tela no meio da edição.

type Estado = { tipo: "carregando" } | { tipo: "erro"; msg: string } | { tipo: "pronto"; dados: DadosLote };
type Familia = { slug: string; nome: string };

export function EdicaoLote({ familia, familias }: { familia: string; familias: Familia[] }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="flex min-h-9 items-center gap-2 rounded-[10px] border border-navy bg-white px-3 text-[13px] font-semibold"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 10h18M9 4v16M15 10v10" />
        </svg>
        Edição em lote
      </button>
      {aberto && createPortal(<Tela familiaInicial={familia} familias={familias} aoFechar={() => setAberto(false)} />, document.body)}
    </>
  );
}

function Tela({ familiaInicial, familias, aoFechar }: { familiaInicial: string; familias: Familia[]; aoFechar: () => void }) {
  const [familia, setFamilia] = useState(familiaInicial);
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [fechando, iniciarFechar] = useTransition();
  const [pendentes, setPendentes] = useState(0);
  const [falha, setFalha] = useState("");

  // lê os grupos da família escolhida (ao abrir e a cada troca de família)
  useEffect(() => {
    let vivo = true;
    carregarLote(familia).then((r) => {
      if (vivo) setEstado(r.ok ? { tipo: "pronto", dados: r.dados } : { tipo: "erro", msg: r.erro });
    });
    return () => {
      vivo = false;
    };
  }, [familia]);

  // a tela cobre a página: a rolagem da página fica parada enquanto ela está aberta
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  const trocar = (slug: string) => {
    if (slug === familia || pendentes > 0) return;
    void fecharLote(familia); // refaz a lista guardada da família que está saindo
    setFalha("");
    setEstado({ tipo: "carregando" });
    setFamilia(slug);
  };
  const fechar = () =>
    iniciarFechar(async () => {
      await fecharLote(familia); // refaz a lista guardada da família
      aoFechar();
    });

  return (
    <div role="dialog" aria-modal="true" aria-label="Edição em lote" className="fixed inset-0 z-50 flex flex-col bg-campo">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-borda bg-white px-6 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex flex-col">
            <span className="text-[11px] text-tinta">Consórcio padrão</span>
            <h2 className="text-xl leading-tight font-bold">Edição em lote</h2>
          </div>
          <nav aria-label="Família de produto" className="flex shrink-0 flex-wrap gap-1 rounded-xl border border-borda bg-linha p-1">
            {familias.map((f) => {
              const on = f.slug === familia;
              return (
                <button
                  key={f.slug}
                  type="button"
                  aria-current={on ? "true" : undefined}
                  disabled={pendentes > 0 && !on}
                  onClick={() => trocar(f.slug)}
                  className={
                    "flex min-h-8 items-center rounded-lg px-3 text-[13px] font-bold disabled:opacity-50 " +
                    (on ? "bg-white text-navy shadow ring-1 ring-laranja" : "text-tinta hover:text-navy")
                  }
                >
                  {f.nome}
                </button>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <span role="status" aria-live="polite" className={"text-[12px] font-semibold " + (falha ? "text-erro" : "text-tinta")}>
            {falha || (pendentes > 0 ? "Salvando…" : estado.tipo === "pronto" ? "Tudo salvo" : "")}
          </span>
          <button
            type="button"
            onClick={fechar}
            disabled={fechando || pendentes > 0}
            className="min-h-9 rounded-[10px] bg-navy px-4 text-[13px] font-bold text-white hover:brightness-110 disabled:opacity-60"
          >
            {fechando ? "Fechando…" : "Fechar edição em lote"}
          </button>
        </div>
      </header>
      {estado.tipo === "carregando" && <p className="px-6 py-6 text-sm text-tinta">Carregando os grupos…</p>}
      {estado.tipo === "erro" && (
        <p role="alert" className="px-6 py-6 text-sm font-semibold text-erro">
          {estado.msg}
        </p>
      )}
      {estado.tipo === "pronto" && <Tabela key={familia} familia={familia} dados={estado.dados} mudarPendentes={(n) => setPendentes((p) => p + n)} aviso={setFalha} />}
    </div>
  );
}

const paraItem = (l: LinhaLote, tipos: DadosLote["tipos"]): ItemGrupo => ({
  numero: l.numero,
  prazo: l.prazo,
  assembleia: l.assembleia,
  data: l.data,
  min: l.min,
  max: l.max,
  participantes: l.participantes,
  furo: l.furo,
  reduzidas: tipos.filter((t) => t.pct < 100 && l.tipos.includes(t.codigo)).map((t) => t.pct).sort((a, b) => a - b),
  fases: l.fases ?? [],
  fidelidade: l.fidelidade,
  seq: [],
});

function Tabela({ familia, dados, mudarPendentes, aviso }: { familia: string; dados: DadosLote; mudarPendentes: (n: number) => void; aviso: (m: string) => void }) {
  const [linhas, setLinhas] = useState(dados.linhas);
  // fotografia da lista ao abrir: é ela que os filtros enxergam
  const [fotos] = useState(() => dados.linhas.map((l) => paraItem(l, dados.tipos)));
  const [hoje] = useState(() => new Date().toISOString().slice(0, 10));
  const { visiveis, barra } = useFiltrosGrupos(fotos, familia, hoje, "lote");
  const semFuro = familia === "veiculos"; // veículos não trabalham com furo
  const mostrar = new Set(visiveis.map((g) => g.numero));
  const lista = linhas.filter((l) => mostrar.has(l.numero));
  // mesma regra do seletor de grupos: a tabela vigente é da próxima assembleia enquanto a data dela não passou
  const realizadas = (l: LinhaLote) => (l.data && l.data >= hoje ? l.assembleia - 1 : l.assembleia);

  // liga ou desliga na tela já e grava; se a gravação falhar, a célula volta ao que era
  async function gravar(numero: number, mudar: (l: LinhaLote) => LinhaLote, desfazer: (l: LinhaLote) => LinhaLote, enviar: () => Promise<{ ok: boolean }>) {
    aviso("");
    setLinhas((ls) => ls.map((l) => (l.numero === numero ? mudar(l) : l)));
    mudarPendentes(1);
    let ok = false;
    try {
      ok = (await enviar()).ok;
    } catch {
      ok = false;
    }
    mudarPendentes(-1);
    if (!ok) {
      setLinhas((ls) => ls.map((l) => (l.numero === numero ? desfazer(l) : l)));
      aviso(`Não foi possível salvar o grupo ${numero}. A alteração foi desfeita.`);
    }
  }

  const alternarTipo = (l: LinhaLote, codigo: string) => {
    const marcado = !l.tipos.includes(codigo);
    return gravar(
      l.numero,
      (x) => ({ ...x, tipos: marcado ? [...x.tipos, codigo] : x.tipos.filter((t) => t !== codigo) }),
      (x) => ({ ...x, tipos: marcado ? x.tipos.filter((t) => t !== codigo) : [...x.tipos, codigo] }),
      () => alternarTipoParcela(l.versaoId, codigo, marcado, false),
    );
  };
  const alternarFuro = (l: LinhaLote) => {
    const novo = !l.furo;
    return gravar(l.numero, (x) => ({ ...x, furo: novo }), (x) => ({ ...x, furo: !novo }), () => definirPagamentoComFuro(l.versaoId, novo, false));
  };

  // veículos: a reduzida do grupo é uma só (6, 12, 18, 24 ou AC); ligar uma opção desliga a outra, e desligar a ativa tira a reduzida
  const reduzidaAtiva = (l: LinhaLote): number | "AC" | null => (!l.tipos.includes("RED") ? null : (l.fases ?? [])[0] ?? "AC");
  const alternarReduzida = (l: LinhaLote, opcao: number | "AC") => {
    const antes = { tipos: l.tipos, fases: l.fases };
    const novo = reduzidaAtiva(l) === opcao ? null : opcao;
    return gravar(
      l.numero,
      (x) => ({
        ...x,
        tipos: novo === null ? x.tipos.filter((t) => t !== "RED") : x.tipos.includes("RED") ? x.tipos : [...x.tipos, "RED"],
        fases: typeof novo === "number" ? [novo] : [],
      }),
      (x) => ({ ...x, tipos: antes.tipos, fases: antes.fases }),
      () => definirReduzidaVeiculo(l.versaoId, novo, false),
    );
  };

  return (
    <>
      <div className="flex flex-nowrap items-center gap-x-2 overflow-x-auto border-b border-borda bg-white px-6 py-3">{barra}</div>
      <div className="min-h-0 flex-1 overflow-auto px-6 pb-4">
        <table className="border-separate border-spacing-0 text-[13px]">
          <caption className="sr-only">Grupos, tipos de parcela e furo</caption>
          <thead>
            <tr>
              <th scope="col" className={CAB + " left-0 z-30 text-left"}>
                Grupo
              </th>
              <th scope="col" className={CAB + " text-center"} title="Assembleias já realizadas do grupo">
                Realizadas
              </th>
              {!semFuro && (
                <th scope="col" className={CAB + " text-center"}>
                  Furo
                </th>
              )}
              {dados.tipos.map((t, i) => (
                <th key={t.codigo} scope="col" className={CAB + " bg-ouro-claro! text-center text-ouro-texto" + (i === 0 ? SEPARA : "")} title={t.descricao}>
                  {t.pct}%
                </th>
              ))}
              {semFuro &&
                QTD_REDUZIDAS.map((q) => (
                  <th key={q} scope="col" className={CAB + " text-center"} title={`Plano reduzido com ${q} parcelas reduzidas`}>
                    {q}
                  </th>
                ))}
              {semFuro && (
                <th scope="col" className={CAB + " text-center"} title="Parcela reduzida até a contemplação (sem quantidade fixa de parcelas)">
                  AC
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {lista.map((l) => (
              <tr key={l.numero} className="group">
                <th scope="row" className={CEL + " sticky left-0 z-10 bg-white text-left font-extrabold tabular-nums group-hover:bg-lavanda"}>
                  {l.numero}
                </th>
                <td className={CEL + " bg-white text-center tabular-nums group-hover:bg-lavanda"}>{realizadas(l)}</td>
                {!semFuro && (
                  <td className={CEL + " bg-white text-center group-hover:bg-lavanda"}>
                    <Chave ligada={l.furo} rotulo={`Grupo ${l.numero}: pagamento com furo`} aoAlternar={() => alternarFuro(l)} />
                  </td>
                )}
                {dados.tipos.map((t, i) => (
                  <td key={t.codigo} className={CEL + " bg-creme text-center group-hover:bg-lavanda" + (i === 0 ? SEPARA : "")}>
                    <Chave ligada={l.tipos.includes(t.codigo)} rotulo={`Grupo ${l.numero}: parcela ${t.pct}%`} aoAlternar={() => alternarTipo(l, t.codigo)} />
                  </td>
                ))}
                {semFuro &&
                  QTD_REDUZIDAS.map((q) => (
                    <td key={q} className={CEL + " bg-white text-center group-hover:bg-lavanda"}>
                      <Chave ligada={reduzidaAtiva(l) === q} rotulo={`Grupo ${l.numero}: ${q} parcelas reduzidas`} aoAlternar={() => alternarReduzida(l, q)} />
                    </td>
                  ))}
                {semFuro && (
                  <td className={CEL + " bg-white text-center group-hover:bg-lavanda"}>
                    <Chave ligada={reduzidaAtiva(l) === "AC"} rotulo={`Grupo ${l.numero}: reduzida até a contemplação`} aoAlternar={() => alternarReduzida(l, "AC")} />
                  </td>
                )}
              </tr>
            ))}
            {!lista.length && (
              <tr>
                <td colSpan={dados.tipos.length + (semFuro ? 3 + QTD_REDUZIDAS.length : 3)} className="px-3 py-4 text-sm text-tinta">
                  Nenhum grupo com esses filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

// veículos: quantidades de parcelas reduzidas dos planos em duas fases
const QTD_REDUZIDAS = [6, 12, 18, 24];
const CAB = "sticky top-0 z-20 border-b border-borda bg-linha px-4 py-2 text-[12px] font-bold text-navy first:rounded-tl-lg last:rounded-tr-lg";
// linha fina que separa o furo da primeira coluna de tipo de parcela (100%)
const SEPARA = " border-l border-borda-campo";
const CEL = "border-b border-linha px-4 py-1.5";

// verde = ligado (o grupo oferece / tem furo); cinza = desligado
function Chave({ ligada, rotulo, aoAlternar }: { ligada: boolean; rotulo: string; aoAlternar: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligada}
      aria-label={rotulo}
      onClick={aoAlternar}
      className={"relative h-5 w-9 shrink-0 rounded-full transition-colors " + (ligada ? "bg-ok" : "bg-chave-off")}
    >
      <span className={"absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all " + (ligada ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}
