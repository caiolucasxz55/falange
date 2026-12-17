"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

interface JanelaProps {
  aberta: boolean;
  onFechar: () => void;
  /** Nome para o leitor de tela, quando nao ha titulo visivel ligado por `tituloId`. */
  rotulo?: string;
  /** Id do titulo visivel que nomeia a janela. */
  tituloId?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Janela modal generica (a paleta de comandos, a lista de atalhos). Para
 * confirmar uma acao, use o Dialogo, que ja diz o efeito.
 *
 * E um <dialog> de verdade: foco preso dentro, resto inerte e Esc fecha. Ao
 * fechar, o foco volta a quem o tinha antes de abrir -- a nao ser que outra
 * janela tenha aberto no lugar (a paleta que abre uma gaveta): ai o foco e
 * dela, e devolver aqui o roubaria.
 */
export function Janela({ aberta, onFechar, rotulo, tituloId, className = "", children }: JanelaProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const antes = useRef<HTMLElement | null>(null);
  const apertouFora = useRef(false);

  function foraDaCaixa(evento: MouseEvent<HTMLDialogElement>): boolean {
    if (evento.target !== evento.currentTarget) return false;
    const caixa = evento.currentTarget.getBoundingClientRect();
    return (
      evento.clientX < caixa.left ||
      evento.clientX > caixa.right ||
      evento.clientY < caixa.top ||
      evento.clientY > caixa.bottom
    );
  }

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberta && !dialogo.open) {
      antes.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialogo.showModal();
    }
    if (!aberta && dialogo.open) dialogo.close();
  }, [aberta]);

  return (
    <dialog
      ref={ref}
      aria-label={tituloId ? undefined : rotulo}
      aria-labelledby={tituloId}
      onClose={() => {
        onFechar();
        if (document.querySelector("dialog[open]") === null) antes.current?.focus();
      }}
      // Clique no fundo escurecido fecha. Como na Gaveta, vale so se apertou
      // E soltou fora da caixa: o clique de um arraste (selecionar o texto da
      // busca e soltar alem dela) vai para o proprio dialog, e nao e "fora".
      onPointerDown={(e) => {
        apertouFora.current = foraDaCaixa(e);
      }}
      onClick={(e) => {
        if (apertouFora.current && foraDaCaixa(e)) ref.current?.close();
        apertouFora.current = false;
      }}
      className={`rounded-xl border border-linha bg-superficie p-0 text-tinta shadow-lg backdrop:bg-tinta/40 ${className}`}
    >
      {children}
    </dialog>
  );
}
