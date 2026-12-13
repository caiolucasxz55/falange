"use client";

import { useState, type ReactNode } from "react";

import { AtualizacaoProvider } from "@/components/Atualizacao";
import { BarraLateral } from "@/components/BarraLateral";
import { ComandosProvider } from "@/components/Comandos";
import { ListaAtalhos } from "@/components/ListaAtalhos";
import { Login } from "@/components/Login";
import { Paleta } from "@/components/Paleta";
import { SessaoProvider, useSessao } from "@/components/SessaoProvider";
import { Topo } from "@/components/Topo";

/**
 * O que toda rota tem em volta: a sessao, o portao de login, a barra
 * lateral, o topo da pagina, a paleta de comandos e os atalhos.
 *
 * Fica no layout raiz para a sessao e a moldura sobreviverem a navegacao:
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
      <ComandosProvider>
        <div className="flex min-h-dvh flex-col md:flex-row">
          <BarraLateral onEntrar={() => setQuerEntrar(true)} />
          <div className="flex min-w-0 flex-1 flex-col">
            <header>
              <Topo />
            </header>
            <main className="min-w-0 flex-1 px-4 py-6 md:px-6">{children}</main>
          </div>
        </div>
        <Paleta />
        <ListaAtalhos />
      </ComandosProvider>
    </AtualizacaoProvider>
  );
}
