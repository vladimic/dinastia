"use client";

import { createContext, useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { GrupoDetalhe } from "@/lib/grupos";
import type { PadroesSimulador } from "@/lib/simulacao";
import { dataBR, lerPct, milhar, pct } from "@/lib/formato";
import { salvarCampoGrupo, type CampoGrupo } from "./actions";
import { SimulacaoProvider, useSimulacao } from "./SimulacaoContext";
import { DadosGrupo } from "./DadosGrupo";
import { Simulador } from "./Simulador";
import { ExportarImagem } from "./ExportarImagem";
import { PersonalizarVisao } from "./PersonalizarVisao";
import { criarVisao, removerVisao, reordenarVisoes } from "./visoes";
import { MAX_VISOES, SEM_OCULTOS, familiaTemVisoes, type Visao } from "@/lib/visoes";

// Grupos e Tabelas: um resumo fixo e duas abas (Dados do grupo · Simulador); o seletor de grupo fica no cabeçalho principal da página.
// Os dados só ficam editáveis com a edição ligada; cada campo grava assim que é alterado, como na versão 1.

export type Estado = { tipo: "ocioso" } | { tipo: "salvando" } | { tipo: "salvo" } | { tipo: "erro"; msg: string };
export type Info = Record<CampoGrupo, string>;
export type Aba = "dados" | "simulador";

type Ctx = {
  grupo: GrupoDetalhe;
  familiaNome: string;
  indices: { sigla: string; nome: string }[];
  editando: boolean;
  info: Info;
  estadoInfo: Estado;
  mudarInfo: (c: CampoGrupo, v: string) => void;
  gravarInfo: (c: CampoGrupo, v: string) => void;
  /** parcela mínima padrão dos Parâmetros globais (% da categoria), usada quando o grupo não tem a sua */
  parcelaMinimaPadrao: number;
  /** taxa de administração total já gravada (o simulador usa esta) */
  taxaAdm: number | null;
  creditos: number[];
  setCreditos: (v: number[]) => void;
  disponiveis: Set<string>;
  setDisponiveis: (v: Set<string>) => void;
  cotas: number;
  setCotas: (v: number) => void;
  meses: string;
  setMeses: (v: string) => void;
  realizadas: number;
  faltam: number;
};

const DadosCtx = createContext<Ctx | null>(null);
export function useDados() {
  const c = useContext(DadosCtx);
  if (!c) throw new Error("fora de <GrupoDetalhe>");
  return c;
}

type Props = {
  grupo: GrupoDetalhe;
  familiaNome: string;
  indices: { sigla: string; nome: string }[];
  hoje: string;
  padroes: PadroesSimulador;
  abaInicial: Aba;
  /** visões do simulador deste usuário, na família do grupo (até 8) */
  visoes?: Visao[];
  /** só administradores ligam o Modo Edição */
  podeEditar: boolean;
};

export function GrupoDetalhe(p: Props) {
  const g = p.grupo;
  // parcela inicial do simulador: a menor entre as oferecidas (como na versão 1)
  // em veículos abre no plano linear (normal); nos demais, na menor parcela oferecida
  const oferecidos = g.tiposParcela.filter((t) => t.disponivel);
  const tipoInicial = (g.familia === "veiculos" && oferecidos.find((t) => t.codigo === "NORMAL")) || oferecidos.sort((a, b) => a.pct - b.pct)[0];
  return (
    <SimulacaoProvider
      creditoInicial={g.creditos[0] ?? null}
      tipoInicial={tipoInicial?.codigo ?? null}
      tipos={g.tiposParcela.map((t) => ({ codigo: t.codigo, descricao: t.descricao, pct: t.pct, rotulo: t.rotulo, fase1Pct: t.fase1Pct, fase1Parcelas: t.fase1Parcelas, fase2Parcelas: t.fase2Parcelas }))}
      furoInicial={g.pagamento_com_furo}
    >
      <Conteudo {...p} />
    </SimulacaoProvider>
  );
}

function Conteudo({ grupo: g, familiaNome, indices, hoje, padroes, abaInicial, visoes: visoesIniciais = [], podeEditar }: Props) {
  const router = useRouter();
  // visões do simulador (Personalizar tela): a aba "Simulador" é a completa e fixa; as visões são abas ao lado dela
  const temVisoes = familiaTemVisoes(g.familia);
  const [visoes, setVisoes] = useState<Visao[]>(visoesIniciais);
  const [visaoId, setVisaoId] = useState<number | null>(null);
  const [personalizando, setPersonalizando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [msgVisao, setMsgVisao] = useState<string | null>(null);
  const visaoAtiva = visoes.find((v) => v.id === visaoId) ?? null;
  async function novaVisao() {
    setMsgVisao(null);
    const r = await criarVisao(g.familia, visaoAtiva?.ocultos ?? SEM_OCULTOS); // copia a visão em que você está
    if (!r.ok) return setMsgVisao(r.erro);
    setVisoes((vs) => [...vs, r.visao].sort((a, b) => a.posicao - b.posicao));
    setVisaoId(r.visao.id);
    trocarAba("simulador");
    setPersonalizando(true);
  }
  // arrastar uma aba de visão na horizontal troca a ordem (a ordem fica gravada)
  const [arrastando, setArrastando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);
  async function moverVisao(origem: number, destino: number) {
    if (origem === destino) return;
    const anterior = visoes;
    const ordem = [...visoes];
    const de = ordem.findIndex((v) => v.id === origem);
    const para = ordem.findIndex((v) => v.id === destino);
    if (de < 0 || para < 0) return;
    ordem.splice(para, 0, ordem.splice(de, 1)[0]);
    setVisoes(ordem.map((v, i) => ({ ...v, posicao: i + 1 })));
    const r = await reordenarVisoes(g.familia, ordem.map((v) => v.id));
    if (!r.ok) {
      setVisoes(anterior);
      setMsgVisao("Não foi possível mudar a ordem. Tente de novo.");
    }
  }
  async function tirarVisao(id: number) {
    const r = await removerVisao(id);
    if (!r.ok) return setMsgVisao("Não foi possível remover. Tente de novo.");
    setVisoes((vs) => vs.filter((v) => v.id !== id));
    setVisaoId(null);
    setPersonalizando(false);
  }
  const inicial: Info = {
    participantes: milhar(g.participantes),
    taxa_adm_total: pct(g.taxa_adm_total),
    fundo_reserva: pct(g.fundo_reserva),
    indice: g.indice ?? "",
    mes_reajuste: g.mes_reajuste ? String(g.mes_reajuste) : "",
    dia_vencimento: g.dia_vencimento ? String(g.dia_vencimento) : "",
    observacao: g.observacao ?? "",
    parcela_minima_pct: g.parcela_minima_pct != null ? pct(g.parcela_minima_pct, 3) : "",
  };
  const [info, setInfo] = useState<Info>(inicial);
  const [gravada, setGravada] = useState<Info>(inicial);
  const [estadoInfo, setEstadoInfo] = useState<Estado>({ tipo: "ocioso" });
  const [, iniciar] = useTransition();
  const [editando, setEditando] = useState(false);
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [creditos, setCreditos] = useState(g.creditos);
  const [disponiveis, setDisponiveis] = useState(() => new Set(g.tiposParcela.filter((t) => t.disponivel).map((t) => t.codigo)));
  const [cotas, setCotas] = useState(1);
  const [meses, setMeses] = useState(String(g.familia === "veiculos" ? padroes.contemplacaoMesesVeic : padroes.contemplacaoMeses));

  // a tabela vigente é da próxima assembleia enquanto a data dela não passou
  const realizadas = g.data_assembleia && g.data_assembleia >= hoje ? g.assembleia - 1 : g.assembleia;
  const faltam = Math.max(0, g.prazo_grupo_meses - realizadas);

  function gravarInfo(campo: CampoGrupo, valor: string) {
    if (valor === gravada[campo]) return;
    setEstadoInfo({ tipo: "salvando" });
    iniciar(async () => {
      const r = await salvarCampoGrupo(g.numero, campo, valor);
      if (r.ok) {
        setGravada((x) => ({ ...x, [campo]: valor }));
        setEstadoInfo({ tipo: "salvo" });
      } else setEstadoInfo({ tipo: "erro", msg: r.erro });
    });
  }

  function trocarAba(a: Aba) {
    setAba(a);
    // guarda a aba na URL (recarregar ou trocar de grupo mantém a aba)
    const u = new URL(window.location.href);
    if (a === "dados") u.searchParams.delete("aba");
    else u.searchParams.set("aba", a);
    u.searchParams.delete("lista");
    window.history.replaceState(null, "", u);
  }

  function alternarEdicao() {
    // ao desligar, busca de novo os dados do servidor (a sequência usa o editor da versão 1, que grava por conta própria)
    if (editando) router.refresh();
    setEditando(!editando);
    setEstadoInfo({ tipo: "ocioso" });
  }

  const ctx: Ctx = {
    grupo: g,
    familiaNome,
    indices,
    editando,
    info,
    estadoInfo,
    mudarInfo: (c, v) => setInfo((x) => ({ ...x, [c]: v })),
    gravarInfo,
    taxaAdm: lerPct(gravada.taxa_adm_total),
    parcelaMinimaPadrao: padroes.parcelaMinimaPadraoPct,
    creditos,
    setCreditos,
    disponiveis,
    setDisponiveis,
    cotas,
    setCotas,
    meses,
    setMeses,
    realizadas,
    faltam,
  };

  return (
    <DadosCtx.Provider value={ctx}>
      {/* some enquanto a lista de grupos está aberta (ver SeletorGrupo e globals.css); o estado do simulador é mantido */}
      <div data-oculta-com-lista className="flex flex-col gap-2">
        <Resumo />

        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-borda">
          <div role="tablist" aria-label="Seções do grupo" className="-mb-px flex gap-1">
            {(
              [
                ["dados", "Dados do grupo"],
                ["simulador", "Simulador"],
              ] as const
            ).map(([k, rotulo]) => (
              <button
                key={k}
                type="button"
                role="tab"
                id={`aba-${k}`}
                aria-selected={aba === k && (k !== "simulador" || visaoId === null)}
                aria-controls={`painel-${k}`}
                onClick={() => {
                  if (k === "simulador") setVisaoId(null);
                  trocarAba(k);
                }}
                className={
                  "border-b-[3px] px-4 py-1.5 text-sm font-bold " +
                  (aba === k && (k !== "simulador" || visaoId === null) ? "border-laranja text-navy" : "border-transparent text-tinta hover:text-navy")
                }
              >
                {rotulo}
              </button>
            ))}
            {/* visões do simulador: o mouse sobre a aba mostra a descrição */}
            {temVisoes &&
              visoes.map((v) => {
                const ativa = aba === "simulador" && visaoId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="tab"
                    aria-selected={ativa}
                    aria-controls="painel-simulador"
                    title={v.descricao || v.nome}
                    draggable
                    onDragStart={(e) => {
                      setArrastando(v.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(v.id));
                    }}
                    onDragOver={(e) => {
                      if (arrastando !== null) {
                        e.preventDefault();
                        setSobre(v.id);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (arrastando !== null) void moverVisao(arrastando, v.id);
                      setArrastando(null);
                      setSobre(null);
                    }}
                    onDragEnd={() => {
                      setArrastando(null);
                      setSobre(null);
                    }}
                    onClick={() => {
                      setVisaoId(v.id);
                      trocarAba("simulador");
                    }}
                    className={
                      "cursor-grab border-b-[3px] px-3 py-1.5 text-sm font-bold whitespace-nowrap " +
                      (ativa ? "border-laranja text-navy" : "border-transparent text-tinta hover:text-navy") +
                      (arrastando === v.id ? " opacity-40" : "") +
                      (sobre === v.id && arrastando !== v.id ? " bg-laranja-claro" : "")
                    }
                  >
                    {v.nome}
                  </button>
                );
              })}
          </div>
          {aba === "simulador" && temVisoes && (
            <div className="flex flex-wrap items-center gap-2 pb-1.5">
              {msgVisao && <span role="alert" className="text-[12px] font-semibold text-[#9b1c1c]">{msgVisao}</span>}
              {visaoAtiva && (
                <button type="button" onClick={() => setPersonalizando(true)} className="min-h-8 rounded-[10px] border border-navy px-3 text-xs font-bold text-navy hover:bg-linha">
                  Personalizar tela
                </button>
              )}
              {visoes.length < MAX_VISOES && (
                <button type="button" onClick={novaVisao} title={visaoAtiva ? `Cria uma visão nova copiando a ${visaoAtiva.nome}` : "Cria uma visão nova a partir do simulador completo"} className="min-h-8 rounded-[10px] border border-borda-campo px-3 text-xs font-bold text-tinta hover:bg-linha">
                  + Nova visão
                </button>
              )}
              <button type="button" onClick={() => setExportando(true)} className="min-h-8 rounded-[10px] border border-borda-campo px-3 text-xs font-bold text-tinta hover:bg-linha">
                Exportar imagem
              </button>
            </div>
          )}
          {aba === "dados" && (
            <div className="flex items-center gap-2.5 pb-2">
              <span id="rotulo-edicao" className={"text-[13px] font-bold " + (editando ? "text-alerta" : "text-tinta")}>
                Modo Edição
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={editando}
                aria-labelledby="rotulo-edicao"
                disabled={!podeEditar}
                title={podeEditar ? undefined : "Apenas administradores podem alterar o Modo Edição"}
                onClick={alternarEdicao}
                className={"relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 " + (editando ? "bg-laranja" : "bg-[#cfcbe0]")}
              >
                <span className={"absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all " + (editando ? "left-[22px]" : "left-0.5")} />
              </button>
            </div>
          )}
        </div>

        {/* os dois painéis ficam montados: trocar de aba não perde o que foi digitado no simulador */}
        <div role="tabpanel" id="painel-dados" aria-labelledby="aba-dados" hidden={aba !== "dados"}>
          <DadosGrupo />
        </div>
        <div role="tabpanel" id="painel-simulador" aria-labelledby="aba-simulador" hidden={aba !== "simulador"}>
          <Simulador hoje={hoje} padroes={padroes} ocultos={visaoAtiva?.ocultos ?? SEM_OCULTOS} />
        </div>
        {personalizando && visaoAtiva && (
          <PersonalizarVisao
            key={visaoAtiva.id}
            visao={visaoAtiva}
            familia={g.familia}
            aoMudar={(nv) => setVisoes((vs) => vs.map((x) => (x.id === nv.id ? nv : x)))}
            aoRemover={() => tirarVisao(visaoAtiva.id)}
            aoFechar={() => setPersonalizando(false)}
          />
        )}
        {exportando && <ExportarImagem alvoId="simulador-captura" nomeArquivo={`simulacao-grupo-${g.numero}${visaoAtiva ? `-${visaoAtiva.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : ""}.png`} aoFechar={() => setExportando(false)} />}
      </div>
    </DadosCtx.Provider>
  );
}

const brl0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0, minimumFractionDigits: 0 });
export const reais0 = (v: number) => brl0.format(Math.ceil(Number(v.toFixed(4))));
const nf2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

/** Quantidade de cotas (multiplica o crédito escolhido): − número + ; o campo aceita digitar (1 a 99). */
function Cotas({ cotas, setCotas }: { cotas: number; setCotas: (v: number) => void }) {
  const [texto, setTexto] = useState(String(cotas));
  const mudar = (n: number) => {
    const v = Math.min(99, Math.max(1, n));
    setCotas(v);
    setTexto(String(v));
  };
  const botao = "flex h-7 w-7 items-center justify-center rounded-md border border-borda-campo text-[15px] font-bold hover:border-navy disabled:opacity-40";
  return (
    <div role="group" aria-labelledby="rotulo-cotas-grupo" className="flex items-center gap-1" title="Multiplica o crédito escolhido">
      <button type="button" aria-label="Menos uma cota" disabled={cotas <= 1} onClick={() => mudar(cotas - 1)} className={botao}>
        −
      </button>
      <input
        inputMode="numeric"
        aria-label="Quantidade de cotas"
        value={texto}
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, "").slice(0, 2);
          setTexto(t);
          if (t) setCotas(Math.min(99, Math.max(1, Number(t))));
        }}
        onBlur={() => setTexto(String(cotas))}
        className="h-7 w-9 rounded-md bg-transparent text-center text-[17px] font-extrabold tabular-nums outline-none focus:bg-campo focus:text-laranja"
      />
      <button type="button" aria-label="Mais uma cota" disabled={cotas >= 99} onClick={() => mudar(cotas + 1)} className={botao}>
        +
      </button>
    </div>
  );
}

/** Faixa fixa no topo, igual nas duas abas: o essencial do grupo. */
function Resumo() {
  const { grupo: g, realizadas, faltam, creditos, disponiveis, cotas, setCotas } = useDados();
  const { furo, creditoSel, setCreditoSel } = useSimulacao();
  // todos os percentuais do cadastro (do maior para o menor); em verde os oferecidos pelo grupo
  const tipos = [...g.tiposParcela].sort((a, b) => b.pct - a.pct);
  const item = "flex min-w-0 flex-col gap-1 px-4 py-2.5";
  const rotulo = "text-[10px] font-bold tracking-wider text-tinta uppercase";
  const valor = "text-lg leading-tight font-bold tabular-nums";

  return (
    <section
      aria-label="Resumo do grupo"
      className="sticky top-0 z-10 grid grid-cols-2 divide-borda overflow-hidden rounded-2xl border border-borda bg-white shadow-[0_6px_18px_rgba(13,5,64,0.06)] sm:grid-cols-3 sm:divide-x lg:grid-cols-[auto_minmax(9.5rem,13rem)_minmax(0,1fr)_auto_auto_auto]"
    >
      <div className={item}>
        <span className={rotulo}>Próxima assembleia</span>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className={valor}>{g.assembleia}ª</span>
          <span className="text-[13px] font-semibold text-tinta tabular-nums">{g.data_assembleia ? dataBR(g.data_assembleia) : "sem data"}</span>
        </span>
      </div>
      <div className={item} title={`${realizadas} de ${g.prazo_grupo_meses} assembleias realizadas · faltam ${faltam}`}>
        <span className={rotulo}>Andamento</span>
        <div className="flex justify-between text-[11px]">
          <span className="font-bold text-laranja">
            {realizadas} {realizadas === 1 ? "realizada" : "realizadas"}
          </span>
          <span className="text-tinta">
            <strong className="text-navy">{faltam}</strong> faltam · {g.prazo_grupo_meses}
          </span>
        </div>
        <div className="relative h-2 overflow-hidden rounded-full bg-lavanda" role="img" aria-label={`${realizadas} de ${g.prazo_grupo_meses} assembleias realizadas`}>
          <div className="absolute inset-y-0 left-0 min-w-1.5 rounded-full bg-laranja" style={{ width: `${Math.min(100, (realizadas / g.prazo_grupo_meses) * 100)}%` }} />
        </div>
      </div>
      {/* ocupa o espaço que sobra: título na vertical e todos os créditos lado a lado (ordem horizontal);
          clicar escolhe o crédito usado no simulador */}
      <div className="col-span-2 flex min-w-0 items-stretch gap-2.5 py-2 pr-4 pl-2 sm:col-span-1">
        <span
          id="rotulo-creditos-grupo"
          className="shrink-0 rotate-180 text-center text-[9px] leading-tight font-bold tracking-wider text-tinta uppercase [writing-mode:vertical-rl]"
        >
          Créditos
          <br />
          disponíveis
        </span>
        {creditos.length ? (
          <div role="group" aria-labelledby="rotulo-creditos-grupo" className="flex min-w-0 flex-wrap content-center gap-x-0.5 gap-y-0">
            {[...creditos]
              .sort((a, b) => a - b)
              .map((c) => {
                const sel = c === creditoSel;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={sel}
                    onClick={() => setCreditoSel(c)}
                    title={`R$ ${nf2.format(c)}${sel ? " · usado no simulador" : " · usar no simulador"}`}
                    className={
                      "rounded-md border px-1 py-px text-[15px] leading-tight font-bold whitespace-nowrap tabular-nums " +
                      (sel ? "border-laranja bg-laranja-claro text-navy" : "border-transparent text-ouro-texto hover:border-borda-campo hover:bg-linha")
                    }
                  >
                    {nf0.format(Math.floor(c))}
                  </button>
                );
              })}
          </div>
        ) : (
          <span className="self-center text-[13px] text-tinta">Nenhum crédito cadastrado</span>
        )}
      </div>
      <div className={item}>
        <span id="rotulo-cotas-grupo" className={rotulo}>
          Qtd de cotas
        </span>
        <Cotas cotas={cotas} setCotas={setCotas} />
      </div>
      <div className={item}>
        <span id="rotulo-tipos-grupo" className={rotulo}>
          Tipos de parcela
        </span>
        {/* em preto os oferecidos; os demais ficam em cinza. A escolha do tipo é feita no simulador */}
        <div role="group" aria-labelledby="rotulo-tipos-grupo" className="flex flex-wrap gap-1">
          {tipos.map((t) => {
            const on = disponiveis.has(t.codigo);
            return (
              <span
                key={t.codigo}
                title={on ? `${t.descricao}: oferecido pelo grupo` : `${t.descricao}: não oferecido pelo grupo`}
                className={
                  "rounded-md border px-1.5 py-0.5 text-[12px] font-bold tabular-nums " +
                  (on ? "border-borda-campo bg-white text-navy" : "border-borda bg-linha text-tinta/50")
                }
              >
                {t.rotulo ?? `${t.pct}%`}<span className="sr-only">{on ? " oferecido" : " não oferecido"}</span>
              </span>
            );
          })}
        </div>
      </div>
      <div className={item}>
        <span className={rotulo}>Furo</span>
        <span className={"w-fit rounded-md border px-2 py-0.5 text-[12px] font-bold " + (furo ? "border-[#b8dcc0] bg-ok-fundo text-ok" : "border-borda bg-linha text-tinta")}>
          {furo ? "Sim" : "Não"}
        </span>
      </div>
    </section>
  );
}
