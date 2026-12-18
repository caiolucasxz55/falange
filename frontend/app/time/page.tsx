import type { Metadata } from "next";

import { PainelConectarIA } from "@/components/PainelConectarIA";
import { PainelUsuarios } from "@/components/PainelUsuarios";
import { Proposito } from "@/components/Proposito";

export const metadata: Metadata = { title: "Time" };

/** Quem esta no time (so o admin gere) e a conexao do Claude de cada um. */
export default function PaginaTime() {
  return (
    <>
      <Proposito>
        Quem esta no time e com que papel, e como ligar o seu Claude ao Falange para ele trabalhar como voce.
      </Proposito>
      <div className="grid items-start gap-6 lg:grid-cols-2 *:mt-0">
        <PainelUsuarios />
        <PainelConectarIA />
      </div>
    </>
  );
}
