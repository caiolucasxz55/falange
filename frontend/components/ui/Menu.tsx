"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { BotaoIcone } from "@/components/ui/BotaoIcone";

export interface ItemMenu {
  rotulo: string;
  onEscolher: () => void;
  perigo?: boolean;
  desabilitado?: boolean;
}

interface MenuProps {
  /** Nome do botao para o leitor de tela ("Mais acoes da task #12"). */
  rotulo: string;
  itens: ItemMenu[];
  /** O desenho do botao; por padrao, as reticencias. */
  icone?: ReactNode;
  /** Abre para a esquerda (botao no canto direito). */
  alinharDireita?: boolean;
}

/**
 * O "mais acoes" (...): um botao que abre uma lista de acoes. Teclado: setas
 * andam, Home e End vao aos extremos, Esc fecha e devolve o foco ao botao,
 * Tab fecha e segue. Clique fora fecha.
 */
export function Menu({ rotulo, itens, icone, alinharDireita = false }: MenuProps) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const id = useId();

  const itensDom = () => [...(lista.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not(:disabled)") ?? [])];

  useEffect(() => {
    if (!aberto) return;
    itensDom()[0]?.focus();
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto]);

  function teclado(e: KeyboardEvent) {
    const todos = itensDom();
    const atual = todos.indexOf(document.activeElement as HTMLButtonElement);
    const ir = (i: number) => {
      e.preventDefault();
      todos[(i + todos.length) % todos.length]?.focus();
    };
    if (e.key === "ArrowDown") ir(atual + 1);
    else if (e.key === "ArrowUp") ir(atual - 1);
    else if (e.key === "Home") ir(0);
    else if (e.key === "End") ir(todos.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      setAberto(false);
      botao.current?.focus();
    } else if (e.key === "Tab") setAberto(false);
  }

  return (
    <div ref={caixa} className="relative inline-block">
      <BotaoIcone
        ref={botao}
        rotulo={rotulo}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? id : undefined}
        onClick={() => setAberto((a) => !a)}
      >
        {icone ?? (
          <span aria-hidden className="text-lg leading-none">
            &hellip;
          </span>
        )}
      </BotaoIcone>
      {aberto && (
        <ul
          ref={lista}
          id={id}
          role="menu"
          aria-label={rotulo}
          onKeyDown={teclado}
          className={`absolute top-full z-20 mt-1 min-w-44 rounded-lg border border-linha bg-superficie p-1 shadow-lg ${alinharDireita ? "right-0" : "left-0"}`}
        >
          {itens.map((item) => (
            <li key={item.rotulo} role="none">
              <button
                type="button"
                role="menuitem"
                disabled={item.desabilitado}
                onClick={() => {
                  setAberto(false);
                  botao.current?.focus();
                  item.onEscolher();
                }}
                // Perigo com o fundo proprio: o vermelho nao se le sobre a
                // superficie escura do war room.
                className={`flex min-h-11 w-full items-center rounded-md px-3 text-left text-base disabled:opacity-60 sm:min-h-[38px] ${item.perigo ? "bg-perigo-fundo text-perigo hover:underline" : "text-tinta hover:bg-tinta/10"}`}
              >
                {item.rotulo}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
