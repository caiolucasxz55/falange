import type { Metadata } from "next";

import { PainelAprendizado } from "@/components/PainelAprendizado";
import { PainelAutonomia } from "@/components/PainelAutonomia";

export const metadata: Metadata = { title: "Aprendizado" };

/** O que o Falange aprendeu com o time e quanto a IA pode fazer sozinha. */
export default function PaginaAprendizado() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2 *:mt-0">
      <PainelAprendizado />
      <PainelAutonomia />
    </div>
  );
}
