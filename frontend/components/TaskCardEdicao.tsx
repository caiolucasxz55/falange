"use client";

import { type FormEvent, useState } from "react";

import { AvisoMarcos, marcoDoSelect, OpcoesMarco, useMarcos } from "@/components/SeletorMarco";
import { useSessao } from "@/components/SessaoProvider";

import {
  BLOCOS,
  type Bloco,
  type EdicaoTask,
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

interface TaskCardEdicaoProps {
  task: Task;
  salvando: boolean;
  onSalvar: (campos: EdicaoTask) => void;
  onCancelar: () => void;
}

/** Formulario inline do card. Nao chama a API: devolve os campos ao card. */
export function TaskCardEdicao({
  task,
  salvando,
  onSalvar,
  onCancelar,
}: TaskCardEdicaoProps) {
  // Esconder nao autoriza; o backend recusa. Isto evita oferecer um
  // controle que ja se sabe que vai dar 403 ao salvar.
  const { pode } = useSessao();
  const podePriorizar = pode("definir_prioridade");
  const podeAtribuir = pode("atribuir_responsavel");
  const marcos = useMarcos();
  // O marco de quando o formulario abriu. Comparar com `task.marco_id` nao
  // serve: o polling troca a prop com o formulario aberto, e a troca feita
  // em outra aba pareceria mudanca daqui e seria desfeita ao salvar.
  const [marcoInicial] = useState(task.marco_id);
  const [campos, setCampos] = useState<Campos>({
    titulo: task.titulo,
    descricao: task.descricao,
    estimativa: task.estimativa,
    bloco: task.bloco,
    prioridade: task.prioridade,
    responsavel: task.responsavel ?? "",
    marco_id: task.marco_id,
  });

  function atualizar<K extends keyof Campos>(campo: K, valor: Campos[K]) {
    setCampos((atual) => ({ ...atual, [campo]: valor }));
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    onSalvar({
      titulo: campos.titulo.trim(),
      descricao: campos.descricao.trim(),
      estimativa: campos.estimativa,
      bloco: campos.bloco,
      prioridade: campos.prioridade,
      // "" chega na api como null e desatribui.
      responsavel: campos.responsavel.trim(),
      // So quando o dev mudou aqui: reenviar o marco de sempre devolveria
      // ao antigo a task que trocou de marco em outra aba.
      ...(campos.marco_id !== marcoInicial ? { marco_id: campos.marco_id } : {}),
    });
  }

  const estilo =
    "w-full rounded border border-linha-campo bg-superficie px-2 py-1 text-sm text-tinta focus:border-marca-forte focus:outline-none";

  return (
    <form onSubmit={enviar} className="space-y-2">
      <input
        required
        maxLength={120}
        value={campos.titulo}
        onChange={(e) => atualizar("titulo", e.target.value)}
        className={estilo}
        aria-label="Titulo"
      />
      <textarea
        rows={3}
        value={campos.descricao}
        onChange={(e) => atualizar("descricao", e.target.value)}
        className={estilo}
        aria-label="Descricao"
      />
      <div className="grid grid-cols-3 gap-2">
        <select
          value={campos.estimativa}
          onChange={(e) => {
            const valor = e.target.value;
            if (isEstimativa(valor)) atualizar("estimativa", valor);
          }}
          className={estilo}
          aria-label="Estimativa"
        >
          {ESTIMATIVAS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          value={campos.bloco}
          onChange={(e) => {
            const valor = e.target.value;
            if (isBloco(valor)) atualizar("bloco", valor);
          }}
          className={estilo}
          aria-label="Bloco"
        >
          {BLOCOS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          value={campos.prioridade}
          onChange={(e) => {
            const valor = e.target.value;
            if (isPrioridade(valor)) atualizar("prioridade", valor);
          }}
          disabled={!podePriorizar}
          title={
            !podePriorizar ? "Mudar a prioridade e de admin ou lead" : undefined
          }
          className={estilo}
          aria-label="Prioridade"
        >
          {PRIORIDADES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>
      <input
        maxLength={80}
        placeholder="responsavel (vazio remove)"
        value={campos.responsavel}
        onChange={(e) => atualizar("responsavel", e.target.value)}
        title={!podeAtribuir ? "Seu papel atribui a si mesmo ou deixa sem responsavel" : undefined}
        className={estilo}
        aria-label="Responsavel"
      />
      <select
        value={campos.marco_id ?? ""}
        onChange={(e) => atualizar("marco_id", marcoDoSelect(e.target.value))}
        className={estilo}
        aria-label="Marco"
      >
        <OpcoesMarco marcos={marcos.marcos} valor={campos.marco_id} />
      </select>
      <AvisoMarcos falhou={marcos.falhou} marcos={marcos.marcos} />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={salvando}
          className="rounded bg-marca px-3 py-1 text-xs font-medium text-tinta hover:bg-marca-hover disabled:opacity-50"
        >
          {salvando ? "Salvando..." : "Salvar"}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          disabled={salvando}
          className="rounded border border-linha px-3 py-1 text-xs text-tinta hover:bg-superficie-2 disabled:opacity-50"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
