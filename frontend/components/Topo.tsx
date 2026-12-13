"use client";

import { usePathname } from "next/navigation";

import { AcoesRapidas } from "@/components/AcoesRapidas";
import { useComandos } from "@/components/Comandos";
import { Lupa } from "@/components/icones";
import { paginaDe } from "@/components/Navegacao";
import { Botao } from "@/components/ui/Botao";

/**
 * O topo de cada pagina: o titulo dela, a busca (Ctrl K), Notas e a acao
 * principal. O titulo vem da mesma lista da barra lateral.
 */
export function Topo() {
  const rota = usePathname();
  const { abrirPaleta } = useComandos();
  const pagina = paginaDe(rota);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-linha px-4 py-3 md:px-6">
      <h1 className="text-lg font-semibold text-tinta">{pagina?.rotulo ?? "Falange"}</h1>
      <Botao
        variante="secundario"
        onClick={abrirPaleta}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K /"
        className="ml-auto justify-start font-normal text-tinta-suave sm:w-[min(20rem,100%)]"
      >
        <Lupa />
        <span className="sr-only sm:not-sr-only">Buscar task ou comando</span>
        <kbd aria-hidden className="ml-auto hidden rounded-md border border-linha px-1.5 font-mono text-xs sm:inline">Ctrl K</kbd>
      </Botao>
      <AcoesRapidas />
    </div>
  );
}
