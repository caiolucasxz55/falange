"use client";

import { type FormEvent, useEffect, useState } from "react";

import { NotaItem } from "@/components/NotaItem";
import { listarNotas, mensagemDoErro, registrarNota } from "@/lib/api";
import { useSessao } from "@/components/SessaoProvider";
import type { Nota } from "@/types/task";
import { Carregando, ErroDeCarga } from "@/components/Estados";
import { Vazio } from "@/components/ui/Vazio";
import { Botao } from "@/components/ui/Botao";
import { AreaTexto, Entrada } from "@/components/ui/Campo";
import { Segmentado } from "@/components/ui/Segmentado";

// Mesmo padrao do Board: o resultado guarda a chave que o produziu, para
// "carregando" ser derivado em vez de setState sincrono no efeito.
type Resultado =
  | { chave: string; tipo: "ok"; notas: Nota[] }
  | { chave: string; tipo: "erro"; mensagem: string };

interface PainelNotasProps {
  /** Avisa o board: nota nova pode mudar o contador do card da task. */
  onMudou: () => void;
  /**
   * Muda para buscar a lista de novo sem desmontar o painel (a gaveta muda
   * a cada abertura): desmontar jogaria fora o rascunho da nota.
   */
  recarga?: number;
}

/** Notas do time: registro, lista (abertas ou resolvidas) e acoes. */
export function PainelNotas({ onMudou, recarga = 0 }: PainelNotasProps) {
  const { pode } = useSessao();
  const podeCriar = pode("criar_nota");
  const [mostrarResolvidas, setMostrarResolvidas] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [versao, setVersao] = useState(0);
  const [texto, setTexto] = useState("");
  const [autor, setAutor] = useState("");
  const [taskId, setTaskId] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const chave = `${mostrarResolvidas}#${versao}#${recarga}`;

  useEffect(() => {
    let ativo = true;
    listarNotas(mostrarResolvidas)
      .then((notas) => {
        if (ativo) setResultado({ chave, tipo: "ok", notas });
      })
      .catch((e: unknown) => {
        if (ativo) setResultado({ chave, tipo: "erro", mensagem: mensagemDoErro(e) });
      });
    return () => {
      ativo = false;
    };
  }, [chave, mostrarResolvidas]);

  function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const alvo = taskId.trim();
    if (alvo && !/^\d+$/.test(alvo)) {
      setErro("task deve ser um numero, ex.: 7");
      return;
    }

    setOcupado(true);
    setErro(null);
    void (async () => {
      try {
        await registrarNota({
          texto: texto.trim(),
          autor: autor.trim() || null,
          task_id: alvo ? Number(alvo) : null,
        });
        setTexto("");
        setTaskId("");
        setVersao((v) => v + 1);
        onMudou();
      } catch (e: unknown) {
        setErro(mensagemDoErro(e));
      } finally {
        setOcupado(false);
      }
    })();
  }

  function substituir(atualizada: Nota) {
    // Nota que saiu do filtro atual (resolvida/reaberta) some da lista.
    setResultado((atual) =>
      atual?.tipo === "ok"
        ? {
            ...atual,
            notas:
              atualizada.resolvida === mostrarResolvidas
                ? atual.notas.map((n) => (n.id === atualizada.id ? atualizada : n))
                : atual.notas.filter((n) => n.id !== atualizada.id),
          }
        : atual,
    );
    onMudou();
  }

  function remover(notaId: number) {
    setResultado((atual) =>
      atual?.tipo === "ok"
        ? { ...atual, notas: atual.notas.filter((n) => n.id !== notaId) }
        : atual,
    );
    onMudou();
  }

  const notas = resultado?.tipo === "ok" ? resultado.notas : [];

  return (
    <section className="mt-4 rounded-xl border border-linha bg-superficie p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-tinta">
          Notas
          {resultado?.tipo === "ok" && (
            <span className="ml-2 text-sm font-normal text-tinta-suave">({notas.length})</span>
          )}
        </h2>
        <Segmentado
          rotulo="Quais notas"
          opcoes={[
            { valor: "abertas", rotulo: "abertas" },
            { valor: "resolvidas", rotulo: "resolvidas" },
          ]}
          valor={mostrarResolvidas ? "resolvidas" : "abertas"}
          onMudar={(v) => setMostrarResolvidas(v === "resolvidas")}
        />
      </div>
      <p className="mt-1 text-sm text-tinta-suave">
        Problema, decisao ou duvida que precisa de mais gente, sem virar task.
      </p>

      {podeCriar && (
      <form onSubmit={registrar} className="mt-3 space-y-2">
        <AreaTexto
          data-campo="nota-texto"
          required
          rows={3}
          minLength={5}
          maxLength={2000}
          placeholder="o que precisa ser discutido"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          className="w-full"
          aria-label="Texto da nota"
        />
        <div className="grid grid-cols-2 gap-2">
          <Entrada
            maxLength={80}
            placeholder="autor (opcional)"
            value={autor}
            onChange={(e) => setAutor(e.target.value)}
            className="w-full"
            aria-label="Autor da nota"
          />
          <Entrada
            inputMode="numeric"
            placeholder="task # (opcional)"
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            className="w-full"
            aria-label="Task ligada a nota"
          />
        </div>
        <Botao type="submit" variante="primario" carregando={ocupado} className="w-full">
          {ocupado ? "Registrando..." : "Registrar nota"}
        </Botao>
      </form>
      )}

      {erro && (
        <p className="mt-2 rounded-lg border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">
          {erro}
        </p>
      )}
      {resultado === null && <Carregando />}

      {resultado?.tipo === "erro" && (
        <ErroDeCarga
          mensagem={`Nao foi possivel carregar as notas: ${resultado.mensagem}`}
          onTentar={() => {
            setResultado(null);
            setVersao((v) => v + 1);
          }}
        />
      )}

      <ul className="mt-3 space-y-2">
        {notas.map((nota) => (
          <NotaItem
            key={nota.id}
            nota={nota}
            onAtualizada={substituir}
            onApagada={remover}
          />
        ))}
      </ul>

      {resultado?.tipo === "ok" && notas.length === 0 && (
        <Vazio className="mt-3 text-center">
          {mostrarResolvidas
            ? "Nenhuma nota resolvida ainda. Uma nota resolvida sai das abertas e fica aqui, sem ser apagada."
            : podeCriar
              ? "Nenhuma nota aberta. Registre acima o problema, a decisao ou a duvida que precisa de mais gente."
              : "Nenhuma nota aberta: nada esperando discussao do time."}
        </Vazio>
      )}
    </section>
  );
}
