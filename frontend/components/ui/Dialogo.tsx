"use client";

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";

import { Botao } from "@/components/ui/Botao";

interface DialogoProps {
  aberto: boolean;
  titulo: string;
  /** O que acontece ao confirmar, dito por inteiro ("A task #12 some do board e das dependencias."). */
  efeito: ReactNode;
  /** O verbo da acao ("Apagar task"), nunca "Ok". */
  rotuloConfirmar: string;
  perigo?: boolean;
  ocupado?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
  /** O botao que abriu: o foco volta para ele ao fechar. */
  origem?: RefObject<HTMLElement | null>;
}

/**
 * Confirmacao num <dialog> modal: o navegador prende o foco, deixa o resto
 * inerte e fecha no Esc (que conta como cancelar). O foco comeca no
 * Cancelar: confirmar uma acao com efeito pede um gesto a mais.
 */
export function Dialogo({
  aberto,
  titulo,
  efeito,
  rotuloConfirmar,
  perigo = false,
  ocupado = false,
  onConfirmar,
  onCancelar,
  origem,
}: DialogoProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) {
      dialogo.showModal();
      cancelar.current?.focus();
    }
    if (!aberto && dialogo.open) dialogo.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titulo`}
      aria-describedby={`${id}-efeito`}
      // Esc com a confirmacao no ar fecharia o dialogo como "cancelado"
      // enquanto a acao segue e termina: trava, como o botao Cancelar.
      onCancel={(e) => {
        if (ocupado) e.preventDefault();
      }}
      onClose={() => {
        if (aberto) onCancelar();
        origem?.current?.focus();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-linha bg-superficie p-5 text-tinta shadow-lg backdrop:bg-tinta/40"
    >
      <h2 id={`${id}-titulo`} className="text-lg font-semibold">
        {titulo}
      </h2>
      <div id={`${id}-efeito`} className="mt-2 text-base text-tinta-suave">
        {efeito}
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Botao ref={cancelar} variante="secundario" onClick={() => ref.current?.close()} disabled={ocupado}>
          Cancelar
        </Botao>
        <Botao variante={perigo ? "perigo" : "primario"} onClick={onConfirmar} carregando={ocupado}>
          {rotuloConfirmar}
        </Botao>
      </div>
    </dialog>
  );
}
