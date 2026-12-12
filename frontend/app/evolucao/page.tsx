import type { Metadata } from "next";

import { PainelEvolucao } from "@/components/PainelEvolucao";
import { PainelMarcos } from "@/components/PainelMarcos";

export const metadata: Metadata = { title: "Evolucao" };

/** Para onde o trabalho vai: o ritmo do time e os marcos com data. */
export default function PaginaEvolucao() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem] *:mt-0">
      <PainelEvolucao />
      <PainelMarcos />
    </div>
  );
}
