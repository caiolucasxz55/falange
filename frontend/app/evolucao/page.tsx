import type { Metadata } from "next";

import { PainelEvolucao } from "@/components/PainelEvolucao";
import { PainelMarcos } from "@/components/PainelMarcos";
import { Proposito } from "@/components/Proposito";

export const metadata: Metadata = { title: "Evolucao" };

/** Para onde o trabalho vai: o ritmo do time e os marcos com data. */
export default function PaginaEvolucao() {
  return (
    <>
      <Proposito>
        Para onde o trabalho vai: quantas tasks o time conclui por semana, quanto tempo uma task leva do inicio ao fim
        e se cada marco chega na data.
      </Proposito>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem] *:mt-0">
        <PainelEvolucao />
        <PainelMarcos />
      </div>
    </>
  );
}
