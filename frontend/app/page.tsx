"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { Board } from "@/components/Board";
import { emCampoDeTexto } from "@/components/Comandos";
import { filtrosIniciais, Filtros } from "@/components/Filtros";
import { FaixaSugerida } from "@/components/FaixaSugerida";
import { PainelTask } from "@/components/PainelTask";
import { useSessao } from "@/components/SessaoProvider";
import type { FiltrosTask } from "@/types/task";

/**
 * O board: a proxima sugerida, filtros e as colunas, e o painel de detalhe da task
 * aberta. Nova task e notas sao gavetas do topo, alcancaveis de qualquer rota.
 *
 * A task aberta mora na URL (?task=12): o link copiado reabre o mesmo painel.
 * Ler a URL no cliente pede um Suspense em volta (docs do Next,
 * use-search-params, "Prerendering").
 */
export default function PaginaBoard() {
  return (
    <Suspense fallback={null}>
      <BoardComDetalhe />
    </Suspense>
  );
}

/** "?task=12" -> 12; qualquer outra coisa, nenhuma. */
function taskDaUrl(valor: string | null): number | null {
  if (valor === null || !/^\d+$/.test(valor)) return null;
  const id = Number(valor);
  return id > 0 ? id : null;
}

function BoardComDetalhe() {
  const { eu } = useSessao();
  // "Minhas" lembrado no navegador volta ligado ao recarregar. A sessao ja
  // chegou: a moldura so mostra a pagina depois de /eu responder.
  const [filtros, setFiltros] = useState<FiltrosTask>(() => filtrosIniciais(eu?.usuario?.nome ?? null));
  // Compartilhado com o topo: criar task ou mexer em nota na gaveta faz o
  // board buscar de novo.
  const { versao, recarregar } = useAtualizacao();
  const router = useRouter();
  const aberta = taskDaUrl(useSearchParams().get("task"));

  const fechar = useCallback(() => {
    const id = aberta;
    router.replace("/", { scroll: false });
    // O foco volta ao card que abriu; escondido por filtro (ou aberto pela
    // paleta), vai ao titulo do board, e nao se perde no <body>.
    if (id !== null) {
      window.setTimeout(() => {
        const alvo = document.getElementById(`task-${id}`) ?? document.getElementById("titulo-tasks");
        alvo?.focus({ preventScroll: true });
      }, 0);
    }
  }, [aberta, router]);

  // Esc fecha o painel, como fecha a gaveta e a paleta. Nao quando um
  // dialogo esta por cima (o Esc e dele), nem quando alguem ja tratou a
  // tecla (o Esc de um campo editado no painel cancela so a edicao).
  useEffect(() => {
    if (aberta === null) return;
    function tecla(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("dialog[open]") !== null || emCampoDeTexto(e.target)) return;
      fechar();
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [aberta, fechar]);

  return (
    // Do xl para cima o painel e uma coluna ao lado: o board encolhe, e as
    // colunas rolam dentro dele em vez de ficar por baixo do painel.
    <div className="xl:flex xl:items-start xl:gap-6">
      <div className="min-w-0 xl:flex-1">
        <FaixaSugerida versao={versao} />
        <Filtros filtros={filtros} onMudar={setFiltros} />
        <Board filtros={filtros} versao={versao} onRecarregar={recarregar} aberta={aberta} />
      </div>
      {aberta !== null && <PainelTask key={aberta} taskId={aberta} onFechar={fechar} />}
    </div>
  );
}
