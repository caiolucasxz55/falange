"use client";

import { type FormEvent, useState } from "react";

import { apagarNota, editarNota, mensagemDoErro, resolverNota } from "@/lib/api";
import { useSessao } from "@/components/SessaoProvider";
import { Botao } from "@/components/ui/Botao";
import { AreaTexto, Entrada } from "@/components/ui/Campo";
import { diasDesde, type Nota } from "@/types/task";

interface NotaItemProps {
  nota: Nota;
  onAtualizada: (nota: Nota) => void;
  onApagada: (notaId: number) => void;
}

/** Uma nota da lista, com as acoes sobre ela. Erro fica dentro do item. */
export function NotaItem({ nota, onAtualizada, onApagada }: NotaItemProps) {
  // Um leitor via Resolver, Editar e Apagar e levava 403 nos tres.
  const { pode, eu } = useSessao();
  const podeResolver = pode("resolver_nota");
  const podeEditar = pode("editar_nota");
  const podeApagar =
    pode("apagar_nota") ||
    (pode("apagar_nota_propria") &&
      nota.autor_id !== null &&
      nota.autor_id === eu?.usuario?.id);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [texto, setTexto] = useState(nota.texto);
  const [autor, setAutor] = useState(nota.autor ?? "");
  const [taskId, setTaskId] = useState(nota.task_id === null ? "" : String(nota.task_id));

  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    setErro(null);
    try {
      await acao();
    } catch (e: unknown) {
      setErro(mensagemDoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const alvo = taskId.trim();
    if (alvo && !/^\d+$/.test(alvo)) {
      setErro("task deve ser um numero, ex.: 7");
      return;
    }
    void executar(async () => {
      onAtualizada(
        await editarNota(nota.id, {
          texto: texto.trim(),
          autor: autor.trim() || null,
          task_id: alvo ? Number(alvo) : null,
        }),
      );
      setEditando(false);
    });
  }

  const alternarResolvida = () =>
    executar(async () => {
      // Resolver tem rota propria; reabrir passa pela edicao.
      onAtualizada(
        nota.resolvida
          ? await editarNota(nota.id, { resolvida: false })
          : await resolverNota(nota.id),
      );
    });

  const apagar = () =>
    executar(async () => {
      await apagarNota(nota.id);
      onApagada(nota.id);
    });

  return (
    <li className={`rounded-[10px] border p-3 ${nota.resolvida ? "border-linha bg-superficie-2" : "border-linha bg-superficie"}`}>
      {editando ? (
        <form onSubmit={salvar} className="space-y-2">
          <AreaTexto
            required
            rows={3}
            minLength={5}
            maxLength={2000}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="w-full"
            aria-label="Texto da nota em edicao"
          />
          <Entrada
            maxLength={80}
            placeholder="autor (vazio remove)"
            value={autor}
            onChange={(e) => setAutor(e.target.value)}
            className="w-full"
            aria-label="Autor da nota em edicao"
          />
          <Entrada
            inputMode="numeric"
            placeholder="task # (vazio desliga)"
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            className="w-full"
            aria-label="Task ligada em edicao"
          />
          <div className="flex gap-2">
            <Botao type="submit" variante="primario" tamanho="sm" carregando={ocupado}>
              {ocupado ? "Salvando..." : "Salvar"}
            </Botao>
            <Botao
              tamanho="sm"
              disabled={ocupado}
              onClick={() => setEditando(false)}
            >
              Cancelar
            </Botao>
          </div>
        </form>
      ) : (
        <>
          <p
            className={`text-sm whitespace-pre-line ${nota.resolvida ? "text-tinta-suave" : "text-tinta"}`}
          >
            {nota.texto}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tinta-suave">
            {nota.autor && <span>{nota.autor}</span>}
            {nota.task_id !== null && <span>task #{nota.task_id}</span>}
            <span>ha {diasDesde(nota.criada_em)}d</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {podeResolver && (
              <Botao
                tamanho="sm"
                disabled={ocupado}
                onClick={alternarResolvida}
              >
                {nota.resolvida ? "Reabrir" : "Resolver"}
              </Botao>
            )}
            {podeEditar && (
              <Botao
                tamanho="sm"
                disabled={ocupado}
                onClick={() => setEditando(true)}
              >
                Editar
              </Botao>
            )}
            {podeApagar && (
              <Botao
                tamanho="sm"
                disabled={ocupado}
                onClick={() => setConfirmando(true)}
              >
                Apagar
              </Botao>
            )}
          </div>
        </>
      )}

      {confirmando && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-perigo-fundo p-2 text-sm text-perigo">
          <span>Apagar de vez?</span>
          <Botao variante="perigo" tamanho="sm" carregando={ocupado} onClick={apagar}>
            {ocupado ? "Apagando..." : "Sim"}
          </Botao>
          <Botao
            tamanho="sm"
            disabled={ocupado}
            onClick={() => setConfirmando(false)}
          >
            Cancelar
          </Botao>
        </div>
      )}

      {erro && (
        <p className="mt-2 rounded-lg border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">
          {erro}
        </p>
      )}
    </li>
  );
}
