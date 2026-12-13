"use client";

import { Botao } from "@/components/ui/Botao";
import { Entrada, Escolha } from "@/components/ui/Campo";
import {
  BLOCOS,
  type FiltrosTask,
  isBloco,
  isPrioridade,
  PRIORIDADES,
} from "@/types/task";

interface FiltrosProps {
  filtros: FiltrosTask;
  onMudar: (filtros: FiltrosTask) => void;
}

/** Barra de filtros. Quem filtra e o backend: isto so monta o pedido. */
export function Filtros({ filtros, onMudar }: FiltrosProps) {
  const algumAtivo = Boolean(filtros.bloco || filtros.prioridade || filtros.responsavel);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Escolha
        value={filtros.bloco ?? ""}
        onChange={(e) => {
          const valor = e.target.value;
          onMudar({ ...filtros, bloco: isBloco(valor) ? valor : "" });
        }}
        aria-label="Filtrar por bloco"
      >
        <option value="">todos os blocos</option>
        {BLOCOS.map((bloco) => (
          <option key={bloco} value={bloco}>
            {bloco}
          </option>
        ))}
      </Escolha>

      <Escolha
        value={filtros.prioridade ?? ""}
        onChange={(e) => {
          const valor = e.target.value;
          onMudar({ ...filtros, prioridade: isPrioridade(valor) ? valor : "" });
        }}
        aria-label="Filtrar por prioridade"
      >
        <option value="">todas as prioridades</option>
        {PRIORIDADES.map((prioridade) => (
          <option key={prioridade} value={prioridade}>
            {prioridade}
          </option>
        ))}
      </Escolha>

      <Entrada
        placeholder="responsavel"
        value={filtros.responsavel ?? ""}
        onChange={(e) => onMudar({ ...filtros, responsavel: e.target.value })}
        className="w-40"
        aria-label="Filtrar por responsavel"
      />

      {algumAtivo && (
        <Botao variante="secundario" onClick={() => onMudar({})}>
          Limpar
        </Botao>
      )}
    </div>
  );
}
