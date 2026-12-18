"use client";

import { useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { TabelaAtalhos } from "@/components/ListaAtalhos";
import { esconderPassos, PrimeirosPassos, passosEscondidos } from "@/components/PrimeirosPassos";
import { Botao } from "@/components/ui/Botao";
import { GLOSSARIO, TERMOS } from "@/lib/glossario";

/**
 * A pagina de ajuda: o que e o Falange, o glossario (o mesmo texto de cada
 * "?" da tela, de lib/glossario.ts), os primeiros passos e os atalhos.
 *
 * Os primeiros passos ficam sempre aqui, mesmo escondidos no board: esconder
 * tira a lista do caminho, nao do alcance.
 */
export function ConteudoAjuda() {
  // Criar a task ou o marco por aqui (a gaveta do topo) conta como passo
  // feito: a lista acompanha o `versao` como o board.
  const { versao } = useAtualizacao();
  const [escondidos, setEscondidos] = useState(passosEscondidos);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <section aria-labelledby="titulo-falange" className="flex flex-col gap-2">
        <h2 id="titulo-falange" className="text-xl font-semibold text-tinta">
          O que e o Falange
        </h2>
        <p className="text-base text-tinta">
          O Falange organiza as tasks do time num board, com a IA trabalhando junto pelo MCP.
        </p>
        <p className="text-base text-tinta">
          Toda task nasce com criterios de aceite, e so conclui quando cada criterio tem uma prova ligada.
        </p>
        <p className="text-base text-tinta">
          Com o tempo ele aprende com as decisoes do time: a calibracao das estimativas, as preferencias e o quanto a
          IA pode fazer sozinha.
        </p>
      </section>

      <section aria-labelledby="titulo-glossario" className="rounded-xl border border-linha bg-superficie p-5">
        <h2 id="titulo-glossario" className="text-xl font-semibold text-tinta">
          Glossario
        </h2>
        <dl className="mt-3 flex flex-col gap-3">
          {TERMOS.map((chave) => {
            const termo = GLOSSARIO[chave];
            return (
              <div key={chave}>
                <dt className="text-base font-medium text-tinta first-letter:uppercase">{termo.nome}</dt>
                <dd className="text-sm text-tinta-suave">
                  {termo.linha} <span className="text-tinta">Exemplo: {termo.exemplo}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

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
        <div className="mt-3">
          <TabelaAtalhos />
        </div>
        <p className="mt-3 text-sm text-tinta-suave">As teclas de uma letra nao funcionam enquanto voce digita num campo.</p>
      </section>
    </div>
  );
}
