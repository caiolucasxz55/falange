"use client";

import { useState, type ReactNode } from "react";

import { AtualizacaoProvider } from "@/components/Atualizacao";
import { Cabecalho } from "@/components/Cabecalho";
import { Login } from "@/components/Login";
import { SessaoProvider, useSessao } from "@/components/SessaoProvider";

/**
 * O que toda rota tem em volta: a sessao, o portao de login e o cabecalho.
 *
 * Fica no layout raiz para a sessao e o cabecalho sobreviverem a navegacao:
 * trocar de /evolucao para / nao busca /eu de novo nem pisca o login.
 */
export function Moldura({ children }: { children: ReactNode }) {
  return (
    <SessaoProvider>
      <Portao>{children}</Portao>
    </SessaoProvider>
  );
}

function Portao({ children }: { children: ReactNode }) {
  const { eu, carregando } = useSessao();
  // No modo sem login a tela funciona sem conta, mas ainda tem de DAR
  // para entrar; sem isto, o login ficaria inalcancavel.
  const [querEntrar, setQuerEntrar] = useState(false);

  // Enquanto /eu nao responde, nao da para saber se e login ou tela. Mostrar
  // um dos dois aqui faria a tela piscar o errado.
  if (carregando) {
    return (
      <div className="mx-auto w-full max-w-[90rem] px-4 py-8">
        <p className="text-sm text-tinta-suave">Carregando...</p>
      </div>
    );
  }

  if (eu === null || querEntrar) {
    return (
      <Login
        onEntrou={() => setQuerEntrar(false)}
        onCancelar={eu?.sem_login ? () => setQuerEntrar(false) : undefined}
      />
    );
  }

  return (
    <AtualizacaoProvider>
      <div className="mx-auto w-full max-w-[90rem] px-4 py-8">
        <Cabecalho onEntrar={() => setQuerEntrar(true)} />
        <main>{children}</main>
      </div>
    </AtualizacaoProvider>
  );
}
