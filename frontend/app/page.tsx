"use client";

import { useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { Board } from "@/components/Board";
import { Filtros } from "@/components/Filtros";
import { PainelRecomendadas } from "@/components/PainelRecomendadas";
import type { FiltrosTask } from "@/types/task";

/**
 * O board: recomendadas, filtros e as colunas. Nova task e notas sao
 * gavetas do cabecalho, alcancaveis de qualquer rota.
 */
export default function PaginaBoard() {
  const [filtros, setFiltros] = useState<FiltrosTask>({});
  // Compartilhado com o cabecalho: criar task ou mexer em nota na gaveta faz
  // o board buscar de novo.
  const { versao, recarregar } = useAtualizacao();

  return (
    <div className="min-w-0">
      <PainelRecomendadas versao={versao} />
      <p className="mb-2 text-xs text-tinta-suave">
        A lista atualiza sozinha a cada 15s enquanto a aba estiver visivel.
      </p>
      <Filtros filtros={filtros} onMudar={setFiltros} />
      <Board filtros={filtros} versao={versao} onRecarregar={recarregar} />
    </div>
  );
}
