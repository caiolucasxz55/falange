"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface Aba {
  id: string;
  rotulo: string;
  conteudo: ReactNode;
}

/**
 * Abas com o padrao do teclado: uma parada de Tab na lista, setas trocam a
 * aba (e mostram na hora), Home e End vao aos extremos.
 */
export function Abas({ rotulo, abas, inicial }: { rotulo: string; abas: Aba[]; inicial?: string }) {
  const [ativa, setAtiva] = useState(inicial ?? abas[0]?.id);
  const lista = useRef<HTMLDivElement>(null);
  const base = useId();

  function teclado(e: KeyboardEvent) {
    const i = abas.findIndex((a) => a.id === ativa);
    const alvo =
      e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? abas.length - 1 : null;
    if (alvo === null) return;
    e.preventDefault();
    const j = (alvo + abas.length) % abas.length;
    setAtiva(abas[j].id);
    lista.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[j]?.focus();
  }

  return (
    <div>
      <div ref={lista} role="tablist" aria-label={rotulo} onKeyDown={teclado} className="flex gap-1 border-b border-linha">
        {abas.map((aba) => {
          const selecionada = aba.id === ativa;
          return (
            <button
              key={aba.id}
              type="button"
              role="tab"
              id={`${base}-aba-${aba.id}`}
              aria-selected={selecionada}
              aria-controls={`${base}-painel-${aba.id}`}
              tabIndex={selecionada ? 0 : -1}
              onClick={() => setAtiva(aba.id)}
              className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-medium sm:min-h-[38px] ${
                selecionada ? "border-marca-forte text-tinta" : "border-transparent text-tinta-suave hover:text-tinta"
              }`}
            >
              {aba.rotulo}
            </button>
          );
        })}
      </div>
      {abas.map((aba) => (
        <div
          key={aba.id}
          role="tabpanel"
          id={`${base}-painel-${aba.id}`}
          aria-labelledby={`${base}-aba-${aba.id}`}
          hidden={aba.id !== ativa}
          tabIndex={0}
          className="pt-3"
        >
          {aba.conteudo}
        </div>
      ))}
    </div>
  );
}
