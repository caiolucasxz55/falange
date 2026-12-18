"use client";

import { type KeyboardEvent, useId, useRef } from "react";
import { flushSync } from "react-dom";

import { DicaTermo } from "@/components/DicaTermo";
import { Mais } from "@/components/icones";
import { Botao } from "@/components/ui/Botao";
import { BotaoIcone } from "@/components/ui/BotaoIcone";
import { Campo, Entrada } from "@/components/ui/Campo";

// Os mesmos limites de backend/models/criterio.py. A API confere de novo;
// aqui e para a pessoa saber antes de perder o envio.
export const MAX_CRITERIOS = 5;
export const MIN_TEXTO_CRITERIO = 10;
export const MAX_TEXTO_CRITERIO = 200;

/** Um criterio ainda no formulario. A `chave` so existe para o React. */
export interface CriterioRascunho {
  chave: number;
  texto: string;
}

let ultimaChave = 0;

export function novoCriterio(): CriterioRascunho {
  ultimaChave += 1;
  return { chave: ultimaChave, texto: "" };
}

export interface ErrosCriterios {
  /** Sobre a lista inteira (nenhum preenchido). */
  geral: string | null;
  /** Sobre um criterio, pela chave. */
  porChave: Record<number, string>;
}

export const SEM_ERROS: ErrosCriterios = { geral: null, porChave: {} };

/**
 * Linha em branco nao conta (a API descarta do mesmo jeito); o que tem
 * texto precisa de 10 caracteres, e a lista precisa de ao menos um.
 */
export function validarCriterios(lista: CriterioRascunho[]): ErrosCriterios {
  const porChave: Record<number, string> = {};
  let preenchidos = 0;
  for (const { chave, texto } of lista) {
    const tamanho = texto.trim().length;
    if (tamanho === 0) continue;
    preenchidos += 1;
    if (tamanho < MIN_TEXTO_CRITERIO) {
      porChave[chave] = `Use ao menos ${MIN_TEXTO_CRITERIO} caracteres (este tem ${tamanho}).`;
    }
  }
  const geral = preenchidos === 0 ? "Escreva ao menos 1 criterio de aceite: como se sabe que a task acabou." : null;
  return { geral, porChave };
}

export function temErro(erros: ErrosCriterios): boolean {
  return erros.geral !== null || Object.keys(erros.porChave).length > 0;
}

/** O nome do campo do criterio na posicao `indice`, para achar e focar. */
export function nomeDoCriterio(indice: number): string {
  return `criterio-${indice}`;
}

/** Onde o foco vai quando o envio para nos criterios: o primeiro com erro. */
export function indiceDoPrimeiroErro(lista: CriterioRascunho[], erros: ErrosCriterios): number {
  if (erros.geral !== null) return 0;
  const indice = lista.findIndex((c) => erros.porChave[c.chave] !== undefined);
  return Math.max(indice, 0);
}

interface CamposCriteriosProps {
  lista: CriterioRascunho[];
  erros: ErrosCriterios;
  onMudar: (lista: CriterioRascunho[]) => void;
}

/**
 * A lista de criterios de aceite da Nova task: de 1 a 5, com adicionar e
 * remover. Cada campo se chama "Criterio N" para o leitor de tela; na vista,
 * o numero vem da lista ordenada.
 */
export function CamposCriterios({ lista, erros, onMudar }: CamposCriteriosProps) {
  const id = useId();
  const idTitulo = `${id}-titulo`;
  const idAjuda = `${id}-ajuda`;
  const idGeral = `${id}-geral`;
  const caixa = useRef<HTMLOListElement>(null);

  // flushSync: o campo novo (ou o vizinho do removido) precisa existir para
  // receber o foco, senao ele cai no <body> e o teclado perde o lugar.
  function focar(indice: number) {
    caixa.current?.querySelector<HTMLInputElement>(`[name="${nomeDoCriterio(indice)}"]`)?.focus();
  }

  function adicionar() {
    flushSync(() => onMudar([...lista, novoCriterio()]));
    focar(lista.length);
  }

  function remover(indice: number) {
    flushSync(() => onMudar(lista.filter((_, i) => i !== indice)));
    focar(Math.max(indice - 1, 0));
  }

  // Enter numa lista de itens anda para o proximo item, como num editor de
  // lista; se submetesse, quem digita o 1o criterio e aperta Enter para
  // escrever o 2o criaria a task com um so. No ultimo, com texto, abre um
  // novo; no ultimo de 5, deixa o Enter criar a task.
  function aoTeclar(evento: KeyboardEvent<HTMLInputElement>, indice: number) {
    if (evento.key !== "Enter" || evento.nativeEvent.isComposing) return;
    const ultimo = indice === lista.length - 1;
    if (ultimo && lista.length >= MAX_CRITERIOS) return;
    evento.preventDefault();
    if (!ultimo) focar(indice + 1);
    else if (lista[indice].texto.trim()) adicionar();
  }

  function escrever(chave: number, texto: string) {
    onMudar(lista.map((c) => (c.chave === chave ? { ...c, texto } : c)));
  }

  return (
    <div role="group" aria-labelledby={idTitulo} aria-describedby={idAjuda} className="flex flex-col gap-2">
      <span className="flex items-center gap-1.5">
        <span id={idTitulo} className="text-sm font-medium text-tinta">
          Criterios de aceite
        </span>
        <DicaTermo termo="criterio" />
      </span>
      <p id={idAjuda} className="text-sm text-tinta-suave">
        Como se sabe que a task acabou: algo que da para olhar e dizer se cumpriu. De 1 a {MAX_CRITERIOS}, cada
        um com {MIN_TEXTO_CRITERIO} a {MAX_TEXTO_CRITERIO} caracteres.
      </p>

      <ol ref={caixa} className="flex list-decimal flex-col gap-2 pl-6 text-sm text-tinta-suave">
        {lista.map((criterio, indice) => (
          <li key={criterio.chave} className="pl-1">
            <div className="flex items-start gap-2">
              <Campo
                rotulo={`Criterio ${indice + 1}`}
                rotuloOculto
                erro={erros.porChave[criterio.chave]}
                className="min-w-0 flex-1"
              >
                <Entrada
                  name={nomeDoCriterio(indice)}
                  maxLength={MAX_TEXTO_CRITERIO}
                  value={criterio.texto}
                  placeholder={indice === 0 ? "Ex.: o login com token vencido responde 401" : undefined}
                  aria-describedby={indice === 0 && erros.geral ? idGeral : undefined}
                  // O erro da lista mora fora do Campo, entao o Campo nao marca
                  // o 1o como invalido sozinho. Espalhado so quando ha erro:
                  // um `undefined` apagaria o aria-invalid do erro do proprio campo.
                  {...(indice === 0 && erros.geral ? { "aria-invalid": true } : {})}
                  onChange={(e) => escrever(criterio.chave, e.target.value)}
                  onKeyDown={(e) => aoTeclar(e, indice)}
                />
              </Campo>
              {lista.length > 1 && (
                <BotaoIcone rotulo={`Remover criterio ${indice + 1}`} onClick={() => remover(indice)}>
                  <span aria-hidden className="text-lg leading-none">
                    &times;
                  </span>
                </BotaoIcone>
              )}
            </div>
          </li>
        ))}
      </ol>

      {erros.geral && (
        <p id={idGeral} className="rounded-md bg-perigo-fundo px-2 py-1 text-sm text-perigo">
          {erros.geral}
        </p>
      )}

      {lista.length < MAX_CRITERIOS ? (
        <Botao variante="fantasma" tamanho="sm" onClick={adicionar} className="self-start">
          <Mais />
          Adicionar criterio
        </Botao>
      ) : (
        <p className="text-sm text-tinta-suave">O maximo e {MAX_CRITERIOS} criterios por task.</p>
      )}
    </div>
  );
}
