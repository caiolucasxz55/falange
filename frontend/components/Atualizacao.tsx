"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * "Algo mudou, busque de novo", compartilhado entre o cabecalho e a pagina.
 *
 * Nova task e notas moram em gavetas do cabecalho (layout), e o board mora na
 * pagina: sem um contador comum, criar uma task na gaveta nao faria o board
 * buscar. Quem mexe chama `recarregar`; quem mostra depende de `versao`.
 *
 * O polling mora aqui, e nao no board: assim o contador de notas do
 * cabecalho acompanha o time em qualquer rota.
 */
const INTERVALO_POLLING = 15_000;

interface Estado {
  versao: number;
  recarregar: () => void;
}

const Contexto = createContext<Estado | null>(null);

export function AtualizacaoProvider({ children }: { children: ReactNode }) {
  const [versao, setVersao] = useState(0);
  // useCallback: uma funcao nova a cada render mudaria o contexto a toa.
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    const id = setInterval(() => {
      // Aba escondida nao gasta requisicao.
      if (document.visibilityState === "visible") recarregar();
    }, INTERVALO_POLLING);
    return () => clearInterval(id);
  }, [recarregar]);
  const valor = useMemo(() => ({ versao, recarregar }), [versao, recarregar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAtualizacao(): Estado {
  const estado = useContext(Contexto);
  if (estado === null) {
    throw new Error("useAtualizacao precisa estar dentro de <AtualizacaoProvider>");
  }
  return estado;
}
