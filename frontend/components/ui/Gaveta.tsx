"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode, type RefObject } from "react";

import { Botao } from "@/components/ui/Botao";

interface GavetaProps {
  aberta: boolean;
  onFechar: () => void;
  /** Nome da gaveta para leitor de tela ("Notas", "Nova task"). */
  rotulo: string;
  /** O botao que abriu: o foco volta para ele ao fechar. */
  origem: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}

/**
 * Painel que desliza da direita, por cima da pagina.
 *
 * E um <dialog> modal de verdade: o navegador prende o foco dentro, deixa o
 * resto da pagina inerte e fecha no Esc (evento `cancel`). O foco volta ao
 * botao de origem a mao, porque nem todo navegador devolve sozinho. No
 * celular ocupa a tela inteira; do sm para cima, 28rem na direita.
 */
export function Gaveta({ aberta, onFechar, rotulo, origem, children }: GavetaProps) {
  const ref = useRef<HTMLDialogElement>(null);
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
    if (aberta && !dialogo.open) dialogo.showModal();
    if (!aberta && dialogo.open) dialogo.close();
  }, [aberta]);

  return (
    <dialog
      ref={ref}
      aria-label={rotulo}
      // Esc ou close(): o estado de fora acompanha, e o foco volta -- a nao
      // ser que outra janela tenha aberto no lugar: ai o foco e dela.
      onClose={() => {
        onFechar();
        if (document.querySelector("dialog[open]") === null) origem.current?.focus();
      }}
      // Clique no fundo escurecido fecha. O clique de um arraste vai para o
      // ancestral comum (o proprio dialog), e a barra de rolagem e a borda
      // tambem sao o dialog: por isso vale so se apertou E soltou fora da
      // caixa da gaveta.
      onPointerDown={(evento) => {
        apertouFora.current = foraDaCaixa(evento);
      }}
      onClick={(evento) => {
        if (apertouFora.current && foraDaCaixa(evento)) ref.current?.close();
        apertouFora.current = false;
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-fundo p-0 text-tinta backdrop:bg-tinta/40 sm:max-w-md sm:border-l sm:border-linha"
    >
      <div className="flex min-h-full flex-col p-4">
        <div className="flex justify-end">
          <Botao variante="fantasma" tamanho="sm" onClick={() => ref.current?.close()}>
            Fechar <span aria-hidden="true">&times;</span>
          </Botao>
        </div>
        {/* Os paineis vem com margem de quando ficavam empilhados. */}
        <div className="*:mt-2">{children}</div>
      </div>
    </dialog>
  );
}
