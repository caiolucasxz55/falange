"use client";

import { useEffect, useRef } from "react";

import { BotaoIcone } from "@/components/ui/BotaoIcone";

type TomAviso = "neutro" | "sucesso" | "perigo";

const TONS: Record<TomAviso, string> = {
  neutro: "border-linha bg-superficie text-tinta",
  sucesso: "border-sucesso-linha bg-sucesso-fundo text-tinta",
  perigo: "border-perigo-linha bg-perigo-fundo text-perigo",
};

interface AvisoProps {
  /** null: nada na tela. A regiao viva fica montada para o leitor de tela ouvir a troca. */
  mensagem: string | null;
  tom?: TomAviso;
  onFechar: () => void;
  /** Some sozinho depois disto (ms). 0: so fecha no botao. Erro nunca some sozinho. */
  duracao?: number;
}

/**
 * Toast: o resultado de uma acao, no canto, sem tirar ninguem do lugar.
 * Erro fica ate a pessoa fechar -- quem ainda nao leu nao perde o motivo.
 */
export function Aviso({ mensagem, tom = "neutro", onFechar, duracao = 5000 }: AvisoProps) {
  const persiste = tom === "perigo" || duracao === 0;
  // onFechar costuma vir como arrow nova a cada render; se fosse dependencia,
  // o polling do board reiniciaria o prazo sem fim e o aviso nunca sumiria.
  const fechar = useRef(onFechar);
  useEffect(() => {
    fechar.current = onFechar;
  });
  useEffect(() => {
    if (!mensagem || persiste) return;
    const t = window.setTimeout(() => fechar.current(), duracao);
    return () => window.clearTimeout(t);
  }, [mensagem, persiste, duracao]);

  return (
    <div
      role={tom === "perigo" ? "alert" : "status"}
      className="pointer-events-none fixed inset-x-4 bottom-4 z-30 flex justify-center sm:inset-x-auto sm:right-4"
    >
      {mensagem && (
        <div
          className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-xl border py-1 pr-1 pl-4 text-base shadow-lg ${TONS[tom]}`}
        >
          <p className="min-w-0 flex-1">{mensagem}</p>
          <BotaoIcone rotulo="Fechar aviso" onClick={onFechar}>
            <span aria-hidden>&times;</span>
          </BotaoIcone>
        </div>
      )}
    </div>
  );
}
