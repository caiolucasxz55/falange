"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * O "?" ao lado de um conceito: abre a explicacao de uma linha. E um
 * toggletip (clique, nao hover): funciona no toque e no teclado, e o texto
 * entra numa regiao viva para o leitor de tela. Esc ou clique fora fecha.
 */
export function Dica({ conceito, children }: { conceito: string; children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const caixa = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!aberta) return;
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberta(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberta(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberta]);

  return (
    <span ref={caixa} className="relative inline-flex align-middle">
      {/* 24px visiveis, alvo de 24 no minimo (WCAG 2.5.8): vive no meio do texto. */}
      <button
        type="button"
        aria-label={`O que e ${conceito}?`}
        aria-expanded={aberta}
        aria-controls={id}
        onClick={() => setAberta((a) => !a)}
        className="inline-flex size-6 items-center justify-center rounded-full border border-linha-campo text-sm font-semibold text-tinta-suave hover:bg-tinta/10 hover:text-tinta"
      >
        ?
      </button>
      <span id={id} role="status" className="absolute top-full left-0 z-20 mt-1">
        {aberta && (
          <span className="block w-64 rounded-lg border border-linha bg-superficie p-3 text-sm text-tinta shadow-lg">
            {children}
          </span>
        )}
      </span>
    </span>
  );
}
