import type { Metadata } from "next";

import { PainelAprendizado } from "@/components/PainelAprendizado";
import { PainelAutonomia } from "@/components/PainelAutonomia";
import { Proposito } from "@/components/Proposito";

export const metadata: Metadata = { title: "Aprendizado" };

/** O que o Falange aprendeu com o time e quanto a IA pode fazer sozinha. */
export default function PaginaAprendizado() {
  return (
    <>
      <Proposito>
        O que o Falange aprendeu com as decisoes do time, e quanto a IA pode fazer sozinha em cada tipo de acao. Quem
        confirma uma regra ou sobe a autonomia e sempre uma pessoa.
      </Proposito>
      <div className="grid items-start gap-6 lg:grid-cols-2 *:mt-0">
        <PainelAprendizado />
        <PainelAutonomia />
      </div>
    </>
  );
}
