"use client";

import { useCallback, useState } from "react";

import { Board } from "@/components/Board";
import { Filtros } from "@/components/Filtros";
import { PainelNotas } from "@/components/PainelNotas";
import { PainelRecomendadas } from "@/components/PainelRecomendadas";
import { useSessao } from "@/components/SessaoProvider";
import { TaskForm } from "@/components/TaskForm";
import type { FiltrosTask } from "@/types/task";

/**
 * O board: recomendadas, filtros e as colunas. Nova task e notas ficam ao
 * lado ate virarem gaveta do cabecalho (#125).
 */
export default function PaginaBoard() {
  const { pode } = useSessao();
  const [filtros, setFiltros] = useState<FiltrosTask>({});
  // Incrementar a versao faz o Board buscar de novo.
  const [versao, setVersao] = useState(0);
  // useCallback: o Board usa isto na dependencia do polling, e uma funcao
  // nova a cada render reiniciaria o intervalo sem parar.
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  // Um leitor nao escreve nada: o formulario sai da tela em vez de oferecer
  // botao que vai dar 403.
  const escreve = pode("criar_task");

  return (
    // min-w-0: item de grade cresce ate a largura do conteudo, e as colunas
    // do board (que rolam de lado no celular) empurrariam a pagina inteira.
    <div className="grid gap-6 md:grid-cols-[20rem_1fr]">
      <aside className="min-w-0">
        {escreve && <TaskForm onCriada={recarregar} />}
        <PainelNotas onMudou={recarregar} />
      </aside>
      <div className="min-w-0">
        <PainelRecomendadas versao={versao} />
        <p className="mb-2 text-xs text-tinta-suave">
          A lista atualiza sozinha a cada 15s enquanto a aba estiver visivel.
        </p>
        <Filtros filtros={filtros} onMudar={setFiltros} />
        <Board filtros={filtros} versao={versao} onRecarregar={recarregar} />
      </div>
    </div>
  );
}
