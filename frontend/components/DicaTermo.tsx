"use client";

import { Dica } from "@/components/ui/Dica";
import { type ChaveTermo, GLOSSARIO } from "@/lib/glossario";

/**
 * O "?" de um conceito do Falange, com o texto do glossario (lib/glossario.ts):
 * a mesma linha que a /ajuda mostra. Nenhum "?" da tela escreve o proprio
 * texto, para a explicacao nao divergir de uma tela para outra.
 */
export function DicaTermo({ termo }: { termo: ChaveTermo }) {
  const { nome, linha, exemplo } = GLOSSARIO[termo];
  return (
    <Dica conceito={nome}>
      <span className="block">{linha}</span>
      <span className="mt-1 block text-tinta-suave">Exemplo: {exemplo}</span>
    </Dica>
  );
}
