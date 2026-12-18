"use client";

import { useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { useComandos } from "@/components/Comandos";
import { esconderPassos, PrimeirosPassos, passosEscondidos } from "@/components/PrimeirosPassos";
import { Botao } from "@/components/ui/Botao";

/**
 * A pagina de ajuda. Os primeiros passos ficam sempre aqui, mesmo escondidos
 * no board: esconder tira a lista do caminho, nao do alcance. O glossario e
 * as dicas chegam na #15.
 */
export function ConteudoAjuda() {
  const { abrirAtalhos } = useComandos();
  // Criar a task ou o marco por aqui (a gaveta do topo) conta como passo
  // feito: a lista acompanha o `versao` como o board.
  const { versao } = useAtualizacao();
  const [escondidos, setEscondidos] = useState(passosEscondidos);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PrimeirosPassos versao={versao} />
      {escondidos && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-linha bg-superficie-2 px-4 py-3">
          <p className="text-sm text-tinta-suave">A lista esta escondida do board deste projeto.</p>
          <Botao
            variante="secundario"
            tamanho="sm"
            onClick={() => {
              esconderPassos(false);
              setEscondidos(false);
            }}
          >
            Mostrar no board de novo
          </Botao>
        </div>
      )}
      <section aria-labelledby="titulo-atalhos" className="rounded-xl border border-linha bg-superficie p-5">
        <h2 id="titulo-atalhos" className="text-xl font-semibold text-tinta">
          Atalhos de teclado
        </h2>
        <p className="mt-1 text-sm text-tinta-suave">Ctrl K abre a busca de qualquer tela, e ? mostra a lista inteira.</p>
        <Botao variante="secundario" tamanho="sm" onClick={abrirAtalhos} className="mt-3">
          Ver os atalhos
        </Botao>
      </section>
    </div>
  );
}
