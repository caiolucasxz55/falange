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

import { listarNotas } from "@/lib/api";
import type { Nota } from "@/types/task";

/**
 * "Algo mudou, busque de novo", compartilhado entre o cabecalho e a pagina.
 *
 * Nova task e notas moram em gavetas do cabecalho (layout), e o board mora na
 * pagina: sem um contador comum, criar uma task na gaveta nao faria o board
 * buscar. Quem mexe chama `recarregar`; quem mostra depende de `versao`.
 *
 * O polling mora aqui, e nao no board: assim o contador de notas do
 * cabecalho acompanha o time em qualquer rota.
 *
 * As notas abertas tambem: o contador do cabecalho e os cards do board usam
 * a mesma lista, buscada uma vez por `versao` (antes eram duas buscas iguais
 * a cada atualizacao do board).
 */
const INTERVALO_POLLING = 15_000;

interface Estado {
  versao: number;
  recarregar: () => void;
  /** Notas abertas do projeto; null antes da primeira resposta ou se falhou. */
  notasAbertas: Nota[] | null;
  /** A ultima busca de notas falhou: quem mostra avisa, em vez de mostrar zero. */
  falhaNotas: boolean;
}

const Contexto = createContext<Estado | null>(null);

export function AtualizacaoProvider({ children }: { children: ReactNode }) {
  const [versao, setVersao] = useState(0);
  // useCallback: uma funcao nova a cada render mudaria o contexto a toa.
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    // Aba escondida nao gasta requisicao.
    const tique = () => {
      if (document.visibilityState === "visible") recarregar();
    };
    let id = setInterval(tique, INTERVALO_POLLING);
    // Aba que volta a aparecer busca na hora, sem esperar o proximo tique.
    // O intervalo recomeca dali: sem isso, um tique logo depois buscaria
    // tudo de novo.
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      recarregar();
      clearInterval(id);
      id = setInterval(tique, INTERVALO_POLLING);
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [recarregar]);
  const [notasAbertas, setNotasAbertas] = useState<Nota[] | null>(null);
  const [falhaNotas, setFalhaNotas] = useState(false);
  useEffect(() => {
    let ativo = true;
    listarNotas(false)
      .then((notas) => {
        if (!ativo) return;
        setNotasAbertas(notas);
        setFalhaNotas(false);
      })
      // Sem notas o board segue, com aviso: o card perde o contador dele.
      .catch(() => {
        if (!ativo) return;
        setNotasAbertas(null);
        setFalhaNotas(true);
      });
    return () => {
      ativo = false;
    };
  }, [versao]);

  const valor = useMemo(
    () => ({ versao, recarregar, notasAbertas, falhaNotas }),
    [versao, recarregar, notasAbertas, falhaNotas],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAtualizacao(): Estado {
  const estado = useContext(Contexto);
  if (estado === null) {
    throw new Error("useAtualizacao precisa estar dentro de <AtualizacaoProvider>");
  }
  return estado;
}
