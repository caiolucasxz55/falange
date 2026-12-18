"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, useSyncExternalStore } from "react";

import { Hamburguer, Interrogacao, Seta } from "@/components/icones";
import { MenuUsuario } from "@/components/MenuUsuario";
import { Navegacao } from "@/components/Navegacao";
import { SeletorProjeto } from "@/components/SeletorProjeto";
import { BotaoIcone } from "@/components/ui/BotaoIcone";

const CHAVE_RECOLHIDA = "falange_barra_recolhida";
const DESKTOP = "(min-width: 768px)";

function lerRecolhida(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_RECOLHIDA) === "1";
  } catch {
    return false;
  }
}

function guardarRecolhida(valor: boolean): void {
  try {
    window.localStorage.setItem(CHAVE_RECOLHIDA, valor ? "1" : "0");
  } catch {
    // Sem onde guardar: recolhe so ate recarregar.
  }
}

/** A tela e larga o bastante para a barra lateral (do md para cima). */
function useDesktop(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const consulta = window.matchMedia(DESKTOP);
      consulta.addEventListener("change", avisar);
      return () => consulta.removeEventListener("change", avisar);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  );
}

interface BarraLateralProps {
  /** Modo sem login: a pessoa quer entrar com uma conta. */
  onEntrar: () => void;
}

/**
 * A moldura da esquerda: marca, projeto, paginas e, no rodape, Ajuda e a
 * conta. Recolhivel a icones (lembrado no navegador). No celular vira uma
 * faixa no topo com um botao de menu, porque 232px nao cabem do lado.
 */
export function BarraLateral({ onEntrar }: BarraLateralProps) {
  const rota = usePathname();
  const desktop = useDesktop();
  const [recolhidaGuardada, setRecolhidaGuardada] = useState(lerRecolhida);
  const [menuAberto, setMenuAberto] = useState(false);
  const idCorpo = useId();

  // Recolher e coisa do desktop: no celular o menu abre sempre inteiro.
  const recolhida = desktop && recolhidaGuardada;

  function alternar() {
    setRecolhidaGuardada((r) => {
      guardarRecolhida(!r);
      return !r;
    });
  }

  return (
    <aside
      aria-label="Barra lateral"
      // z-20: sticky cria contexto de empilhamento proprio, e sem isto o menu
      // da conta, que abre por cima da pagina, ficaria atras dos cards.
      className={`relative z-20 flex shrink-0 flex-col border-b border-linha bg-superficie md:sticky md:top-0 md:h-dvh md:border-r md:border-b-0 ${
        recolhida ? "md:w-16" : "md:w-[232px]"
      }`}
    >
      {/* Faixa da marca: as quatro bandas da paleta, na linha de cima. */}
      <div aria-hidden="true" className="faixa-marca h-1 shrink-0" />

      <div className={`flex items-center gap-2 px-3 py-2 md:pt-4 md:pb-3 ${recolhida ? "md:justify-center" : "justify-between"}`}>
        <span className="text-lg font-bold text-tinta">
          {recolhida ? <span title="Falange">F</span> : "Falange"}
        </span>
        <BotaoIcone
          rotulo={menuAberto ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuAberto}
          aria-controls={idCorpo}
          onClick={() => setMenuAberto((a) => !a)}
          className="md:hidden"
        >
          <Hamburguer tamanho={20} />
        </BotaoIcone>
      </div>

      <div
        id={idCorpo}
        className={`${menuAberto ? "flex" : "hidden"} min-h-0 flex-1 flex-col gap-3 px-3 pb-3 md:flex`}
      >
        {/* So o miolo rola: o rodape fica fora, senao o menu da conta, que
            abre por cima da pagina, seria cortado pela borda da barra. */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {!recolhida && <SeletorProjeto />}
          <Navegacao recolhida={recolhida} onIr={() => setMenuAberto(false)} />
        </div>

        <div className="flex flex-col gap-1 border-t border-linha pt-3">
          {/* A pagina de ajuda (primeiros passos e atalhos); a lista de atalhos
              segue no "?", na paleta e na propria pagina. */}
          <Link
            href="/ajuda"
            onClick={() => setMenuAberto(false)}
            aria-current={rota === "/ajuda" ? "page" : undefined}
            title={recolhida ? "Ajuda" : undefined}
            className={`flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 font-medium sm:min-h-[38px] ${
              recolhida ? "justify-center" : ""
            } ${rota === "/ajuda" ? "bg-tinta/10 text-tinta" : "text-tinta-suave hover:bg-tinta/10 hover:text-tinta"}`}
          >
            <Interrogacao tamanho={18} />
            <span className={recolhida ? "sr-only" : ""}>Ajuda</span>
          </Link>
          <MenuUsuario onEntrar={onEntrar} recolhida={recolhida} />
          <div className={`hidden md:flex ${recolhida ? "justify-center" : "justify-end"}`}>
            <BotaoIcone rotulo={recolhida ? "Abrir barra lateral" : "Recolher barra lateral"} onClick={alternar}>
              <Seta para={recolhida ? "direita" : "esquerda"} tamanho={18} />
            </BotaoIcone>
          </div>
        </div>
      </div>
    </aside>
  );
}
