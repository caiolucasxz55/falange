"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";

import { Colunas, Faisca, Fogo, Grafico, Pessoas } from "@/components/icones";

interface Pagina {
  href: string;
  rotulo: string;
  Icone: ComponentType<{ tamanho?: number }>;
}

/**
 * As paginas da tela, numa lista so: a barra lateral, o titulo do topo e a
 * paleta de comandos leem daqui, e por isso nao divergem.
 */
export const PAGINAS: readonly Pagina[] = [
  { href: "/", rotulo: "Board", Icone: Colunas },
  { href: "/campanha", rotulo: "War room", Icone: Fogo },
  { href: "/evolucao", rotulo: "Evolucao", Icone: Grafico },
  { href: "/aprendizado", rotulo: "IA e aprendizado", Icone: Faisca },
  { href: "/time", rotulo: "Time", Icone: Pessoas },
];

/** A rota atual e esta, ou uma rota filha dela (/campanha/42). */
function ativa(atual: string, href: string): boolean {
  if (href === "/") return atual === "/";
  return atual === href || atual.startsWith(`${href}/`);
}

/** Paginas fora da navegacao principal (a Ajuda mora no rodape da barra). */
const OUTRAS: readonly { href: string; rotulo: string }[] = [{ href: "/ajuda", rotulo: "Ajuda" }];

/** A pagina da rota atual, para o titulo do topo. */
export function paginaDe(atual: string): { href: string; rotulo: string } | undefined {
  return PAGINAS.find((p) => ativa(atual, p.href)) ?? OUTRAS.find((p) => ativa(atual, p.href));
}

interface NavegacaoProps {
  /** Barra recolhida: so o icone, com o nome no title e para o leitor de tela. */
  recolhida?: boolean;
  /** Chamado ao escolher uma pagina (no celular, fecha o menu). */
  onIr?: () => void;
}

export function Navegacao({ recolhida = false, onIr }: NavegacaoProps) {
  const atual = usePathname();

  return (
    <nav aria-label="Principal">
      <ul className="flex flex-col gap-0.5">
        {PAGINAS.map(({ href, rotulo, Icone }) => {
          const ativo = ativa(atual, href);
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={onIr}
                aria-current={ativo ? "page" : undefined}
                title={recolhida ? rotulo : undefined}
                className={`flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 font-medium sm:min-h-[38px] ${
                  recolhida ? "justify-center" : ""
                } ${ativo ? "bg-tinta/10 text-tinta" : "text-tinta-suave hover:bg-tinta/10 hover:text-tinta"}`}
              >
                <Icone tamanho={18} />
                <span className={recolhida ? "sr-only" : ""}>{rotulo}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
