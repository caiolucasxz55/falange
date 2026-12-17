"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { useSessao } from "@/components/SessaoProvider";

export type GavetaAberta = "notas" | "nova-task" | "senha" | null;

interface Estado {
  gaveta: GavetaAberta;
  abrirGaveta: (qual: Exclude<GavetaAberta, null>) => void;
  /**
   * Fecha a gaveta `qual`, se ainda for ela a aberta. A gaveta que sai
   * dispara o fechamento depois de a proxima ja ter aberto (a paleta troca
   * Notas por Nova task): sem o `qual`, ela fecharia a nova.
   */
  fecharGaveta: (qual: Exclude<GavetaAberta, null>) => void;
  paleta: boolean;
  abrirPaleta: () => void;
  fecharPaleta: () => void;
  atalhos: boolean;
  abrirAtalhos: () => void;
  fecharAtalhos: () => void;
  /**
   * Os botoes do topo que abrem as gavetas: aberta pelo atalho ou pela
   * paleta, a gaveta devolve o foco a eles ao fechar, e nao ao nada.
   */
  origemNotas: RefObject<HTMLButtonElement | null>;
  origemNovaTask: RefObject<HTMLButtonElement | null>;
  origemUsuario: RefObject<HTMLButtonElement | null>;
}

const Contexto = createContext<Estado | null>(null);

/** Campo onde a tecla e texto, e nao atalho. Caixa de marcar nao conta. */
const NAO_TEXTO = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"]);

export function emCampoDeTexto(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false;
  if (alvo.isContentEditable) return true;
  if (alvo instanceof HTMLTextAreaElement || alvo instanceof HTMLSelectElement) return true;
  return alvo instanceof HTMLInputElement && !NAO_TEXTO.has(alvo.type);
}

/** Ha um dialogo modal aberto (gaveta, paleta, confirmacao). */
function dialogoAberto(): boolean {
  return document.querySelector("dialog[open]") !== null;
}

/**
 * O que abre por cima da pagina e os atalhos que abrem cada coisa.
 *
 * Atalhos (docs/ux.md, U2): Ctrl K e / abrem a paleta, C a nova task, ? a
 * lista de atalhos. Tecla de um caractere nunca dispara com o foco num campo
 * de texto, nem com um dialogo aberto: ali ela e texto, ou e do dialogo.
 * Ctrl K vale em qualquer lugar, porque com o modificador nao digita nada.
 * Esc e do proprio <dialog>, que o navegador ja fecha.
 */
export function ComandosProvider({ children }: { children: ReactNode }) {
  const { pode } = useSessao();
  const [gaveta, setGaveta] = useState<GavetaAberta>(null);
  const [paleta, setPaleta] = useState(false);
  const [atalhos, setAtalhos] = useState(false);
  const origemNotas = useRef<HTMLButtonElement>(null);
  const origemNovaTask = useRef<HTMLButtonElement>(null);
  const origemUsuario = useRef<HTMLButtonElement>(null);

  const abrirGaveta = useCallback((qual: Exclude<GavetaAberta, null>) => setGaveta(qual), []);
  const fecharGaveta = useCallback(
    (qual: Exclude<GavetaAberta, null>) => setGaveta((g) => (g === qual ? null : g)),
    [],
  );
  const abrirPaleta = useCallback(() => setPaleta(true), []);
  const fecharPaleta = useCallback(() => setPaleta(false), []);
  const abrirAtalhos = useCallback(() => setAtalhos(true), []);
  const fecharAtalhos = useCallback(() => setAtalhos(false), []);

  const cria = pode("criar_task");

  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaleta((aberta) => !aberta);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Num menu aberto a tecla e dele (o Menu anda pelas setas; uma letra
      // ali nao pode abrir uma gaveta por tras).
      const emMenu = e.target instanceof Element && e.target.closest('[role="menu"]') !== null;
      if (emCampoDeTexto(e.target) || dialogoAberto() || emMenu) return;
      if (e.key === "/") {
        e.preventDefault();
        setPaleta(true);
      } else if (e.key === "?") {
        e.preventDefault();
        setAtalhos(true);
      } else if ((e.key === "c" || e.key === "C") && !e.shiftKey && cria) {
        e.preventDefault();
        setGaveta("nova-task");
      }
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [cria]);

  const valor = useMemo(
    () => ({
      gaveta,
      abrirGaveta,
      fecharGaveta,
      paleta,
      abrirPaleta,
      fecharPaleta,
      atalhos,
      abrirAtalhos,
      fecharAtalhos,
      origemNotas,
      origemNovaTask,
      origemUsuario,
    }),
    [gaveta, abrirGaveta, fecharGaveta, paleta, abrirPaleta, fecharPaleta, atalhos, abrirAtalhos, fecharAtalhos],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useComandos(): Estado {
  const estado = useContext(Contexto);
  if (estado === null) throw new Error("useComandos fora do ComandosProvider");
  return estado;
}

/** Os atalhos, para a lista do "?" e para a Ajuda. */
export const ATALHOS: readonly { teclas: string[]; faz: string }[] = [
  { teclas: ["Ctrl", "K"], faz: "abre a busca: task por #id ou titulo, paginas e comandos" },
  { teclas: ["/"], faz: "tambem abre a busca" },
  { teclas: ["C"], faz: "nova task" },
  { teclas: ["Esc"], faz: "fecha a busca, a gaveta ou o painel aberto" },
  { teclas: ["?"], faz: "mostra esta lista" },
];
