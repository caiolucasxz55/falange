"use client";

import { type FormEvent, useState } from "react";

import { criarTask, mensagemDoErro } from "@/lib/api";
import { AvisoMarcos, marcoDoSelect, OpcoesMarco, useMarcos } from "@/components/SeletorMarco";
import { useSessao } from "@/components/SessaoProvider";
import {
  BLOCOS,
  type Bloco,
  ESTIMATIVAS,
  type Estimativa,
  isBloco,
  isEstimativa,
  isPrioridade,
  PRIORIDADES,
  type Prioridade,
  type Task,
} from "@/types/task";

interface Campos {
  titulo: string;
  descricao: string;
  estimativa: Estimativa;
  bloco: Bloco;
  prioridade: Prioridade;
  responsavel: string;
  marco_id: number | null;
}

const CAMPOS_INICIAIS: Campos = {
  titulo: "",
  descricao: "",
  estimativa: "P",
  bloco: "backend",
  prioridade: "media",
  responsavel: "",
  marco_id: null,
};

interface TaskFormProps {
  onCriada: (task: Task) => void;
}

/** Formulario de criacao (POST /tasks). */
export function TaskForm({ onCriada }: TaskFormProps) {
  // O backend recusa de todo jeito; isto evita o dev digitar a task
  // inteira, escolher `alta` e perder o texto num 403.
  const { pode } = useSessao();
  const podePriorizar = pode("definir_prioridade");
  const podeAtribuir = pode("atribuir_responsavel");
  const marcos = useMarcos();
  const [campos, setCampos] = useState<Campos>(CAMPOS_INICIAIS);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [criadaId, setCriadaId] = useState<number | null>(null);

  function atualizar<K extends keyof Campos>(campo: K, valor: Campos[K]) {
    setCampos((atual) => ({ ...atual, [campo]: valor }));
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviando(true);
    setErro(null);
    setCriadaId(null);

    try {
      const task = await criarTask({
        titulo: campos.titulo.trim(),
        descricao: campos.descricao.trim(),
        estimativa: campos.estimativa,
        bloco: campos.bloco,
        prioridade: campos.prioridade,
        responsavel: campos.responsavel.trim() || null,
        marco_id: campos.marco_id,
      });
      setCampos(CAMPOS_INICIAIS);
      setCriadaId(task.id);
      onCriada(task);
    } catch (e: unknown) {
      setErro(mensagemDoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  const estiloCampo =
    "w-full rounded border border-linha-campo bg-superficie px-3 py-2 text-sm text-tinta focus:border-marca-forte focus:outline-none";

  return (
    <form onSubmit={enviar} className="space-y-4 rounded border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold text-tinta">Nova task</h2>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-tinta">Titulo</span>
        <input
          required
          maxLength={120}
          value={campos.titulo}
          onChange={(e) => atualizar("titulo", e.target.value)}
          className={estiloCampo}
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-tinta">Descricao</span>
        <textarea
          rows={4}
          value={campos.descricao}
          onChange={(e) => atualizar("descricao", e.target.value)}
          className={estiloCampo}
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-tinta">Estimativa</span>
          <select
            value={campos.estimativa}
            onChange={(e) => {
              const valor = e.target.value;
              if (isEstimativa(valor)) atualizar("estimativa", valor);
            }}
            className={estiloCampo}
          >
            {ESTIMATIVAS.map((estimativa) => (
              <option key={estimativa} value={estimativa}>
                {estimativa}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-tinta">Bloco</span>
          <select
            value={campos.bloco}
            onChange={(e) => {
              const valor = e.target.value;
              if (isBloco(valor)) atualizar("bloco", valor);
            }}
            className={estiloCampo}
          >
            {BLOCOS.map((bloco) => (
              <option key={bloco} value={bloco}>
                {bloco}
              </option>
            ))}
          </select>
        </label>
      </div>

      {podePriorizar ? (
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-tinta">
            Prioridade
          </span>
          <select
            value={campos.prioridade}
            onChange={(e) => {
              const valor = e.target.value;
              if (isPrioridade(valor)) atualizar("prioridade", valor);
            }}
            className={estiloCampo}
          >
            {PRIORIDADES.map((prioridade) => (
              <option key={prioridade} value={prioridade}>
                {prioridade}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-xs text-tinta-suave">
          A task nasce com prioridade media. Mudar a fila e de admin ou
          lead.
        </p>
      )}

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-tinta">
          Responsavel <span className="font-normal text-tinta-suave">(opcional)</span>
        </span>
        <input
          maxLength={80}
          value={campos.responsavel}
          onChange={(e) => atualizar("responsavel", e.target.value)}
          title={!podeAtribuir ? "Seu papel atribui a si mesmo ou deixa sem responsavel" : undefined}
          className={estiloCampo}
        />
        {!podeAtribuir && (
          <span className="mt-1 block text-xs text-tinta-suave">
            Seu papel atribui a si mesmo ou deixa sem responsavel.
          </span>
        )}
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-tinta">
          Marco <span className="font-normal text-tinta-suave">(opcional)</span>
        </span>
        <select
          value={campos.marco_id ?? ""}
          onChange={(e) => atualizar("marco_id", marcoDoSelect(e.target.value))}
          className={estiloCampo}
        >
          <OpcoesMarco marcos={marcos.marcos} valor={campos.marco_id} />
        </select>
        <AvisoMarcos falhou={marcos.falhou} marcos={marcos.marcos} />
      </label>

      {erro && (
        <p className="rounded border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">{erro}</p>
      )}
      {criadaId !== null && (
        <p className="rounded border border-sucesso-linha bg-sucesso-fundo p-2 text-sm text-sucesso">
          Task #{criadaId} criada.
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded bg-marca px-4 py-2 text-sm font-medium text-tinta hover:bg-marca-hover disabled:opacity-50"
      >
        {enviando ? "Criando..." : "Criar task"}
      </button>
    </form>
  );
}
