"use client";

import { useId } from "react";

import { ATALHOS, useComandos } from "@/components/Comandos";
import { Botao } from "@/components/ui/Botao";
import { Janela } from "@/components/ui/Janela";

/** A tabela dos atalhos: aqui, no "?", e inteira na pagina /ajuda. */
export function TabelaAtalhos() {
  return (
    <dl className="flex flex-col gap-2">
      {ATALHOS.map(({ teclas, faz }) => (
        <div key={teclas.join("+")} className="flex items-baseline gap-3">
          <dt className="flex w-24 shrink-0 gap-1">
            {teclas.map((t) => (
              <kbd key={t} className="rounded-md border border-linha-campo bg-fundo px-1.5 font-mono text-sm">
                {t}
              </kbd>
            ))}
          </dt>
          <dd className="text-base text-tinta-suave">{faz}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Os atalhos de teclado, abertos pelo "?" e pela Ajuda. */
export function ListaAtalhos() {
  const { atalhos, fecharAtalhos } = useComandos();
  const titulo = useId();

  return (
    <Janela
      aberta={atalhos}
      onFechar={fecharAtalhos}
      tituloId={titulo}
      className="m-auto w-[min(30rem,calc(100vw-2rem))]"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id={titulo} className="text-xl font-semibold">
          Atalhos de teclado
        </h2>
        <TabelaAtalhos />
        <p className="text-sm text-tinta-suave">
          As teclas de uma letra nao funcionam enquanto voce digita num campo.
        </p>
        <Botao variante="secundario" onClick={fecharAtalhos} className="self-end">
          Fechar
        </Botao>
      </div>
    </Janela>
  );
}
