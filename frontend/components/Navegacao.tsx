"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Os dois modos de ver o trabalho. O board e o dia a dia; o war room e a
 * campanha do time inteiro. Alternador, e nao link comum: e a mesma coisa
 * vista de dois jeitos.
 */
const MODOS = [
  { href: "/", rotulo: "Board" },
  { href: "/campanha", rotulo: "War room" },
] as const;

/** Os assuntos que sairam da barra lateral, cada um na sua rota. */
const ASSUNTOS = [
  { href: "/evolucao", rotulo: "Evolucao" },
  { href: "/aprendizado", rotulo: "Aprendizado" },
  { href: "/time", rotulo: "Time" },
] as const;

/** A rota atual e esta, ou uma rota filha dela (/campanha/42). */
function ativa(atual: string, href: string): boolean {
  if (href === "/") return atual === "/";
  return atual === href || atual.startsWith(`${href}/`);
}

export function Navegacao() {
  const atual = usePathname();

  return (
    <nav
      aria-label="Principal"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-linha pb-2"
    >
      <div
        role="group"
        aria-label="Modo de ver"
        className="flex rounded border border-linha-campo p-0.5 text-sm"
      >
        {MODOS.map(({ href, rotulo }) => {
          const ativo = ativa(atual, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={ativo ? "page" : undefined}
              className={`rounded px-3 py-1 ${
                ativo
                  ? "bg-marca font-medium text-tinta"
                  : "text-tinta-suave hover:bg-superficie-2 hover:text-tinta"
              }`}
            >
              {rotulo}
            </Link>
          );
        })}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {ASSUNTOS.map(({ href, rotulo }) => {
          const ativo = ativa(atual, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={ativo ? "page" : undefined}
                className={`border-b-2 py-1 ${
                  ativo
                    ? "border-marca-forte font-medium text-tinta"
                    : "border-transparent text-tinta-suave hover:text-tinta"
                }`}
              >
                {rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
