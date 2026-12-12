import type { Metadata } from "next";

import { PainelConectarIA } from "@/components/PainelConectarIA";
import { PainelUsuarios } from "@/components/PainelUsuarios";

export const metadata: Metadata = { title: "Time" };

/** Quem esta no time (so o admin gere) e a conexao do Claude de cada um. */
export default function PaginaTime() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2 *:mt-0">
      <PainelUsuarios />
      <PainelConectarIA />
    </div>
  );
}
