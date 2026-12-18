"use client";

import { type FormEvent, useState } from "react";

import { AvisoMarcos, marcoDoSelect, OpcoesMarco, useMarcos } from "@/components/SeletorMarco";
import { useSessao } from "@/components/SessaoProvider";
import { Botao } from "@/components/ui/Botao";
import { AreaTexto, Entrada, Escolha } from "@/components/ui/Campo";
import { rotuloEstimativa } from "@/lib/glossario";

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

  return (
    <form onSubmit={enviar} className="space-y-2">
      <Entrada
        required
        maxLength={120}
        value={campos.titulo}
        onChange={(e) => atualizar("titulo", e.target.value)}
        className="w-full"
        aria-label="Titulo"
      />
      <AreaTexto
        rows={3}
        value={campos.descricao}
        onChange={(e) => atualizar("descricao", e.target.value)}
        className="w-full"
        aria-label="Descricao"
      />
      <div className="grid grid-cols-3 gap-2">
        <Escolha
          value={campos.estimativa}
          onChange={(e) => {
            const valor = e.target.value;
            if (isEstimativa(valor)) atualizar("estimativa", valor);
          }}
          className="w-full"
          aria-label="Estimativa"
        >
          {ESTIMATIVAS.map((item) => (
            <option key={item} value={item}>
              {rotuloEstimativa(item)}
            </option>
          ))}
        </Escolha>
        <Escolha
          value={campos.bloco}
          onChange={(e) => {
            const valor = e.target.value;
            if (isBloco(valor)) atualizar("bloco", valor);
          }}
          className="w-full"
          aria-label="Bloco"
        >
          {BLOCOS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Escolha>
        <Escolha
          value={campos.prioridade}
          onChange={(e) => {
            const valor = e.target.value;
            if (isPrioridade(valor)) atualizar("prioridade", valor);
          }}
          disabled={!podePriorizar}
          title={
            !podePriorizar ? "Mudar a prioridade e de admin ou lead" : undefined
          }
          className="w-full"
          aria-label="Prioridade"
        >
          {PRIORIDADES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Escolha>
      </div>
      <Entrada
        maxLength={80}
        placeholder="responsavel (vazio remove)"
        value={campos.responsavel}
        onChange={(e) => atualizar("responsavel", e.target.value)}
        title={!podeAtribuir ? "Seu papel atribui a si mesmo ou deixa sem responsavel" : undefined}
        className="w-full"
        aria-label="Responsavel"
      />
      <Escolha
        value={campos.marco_id ?? ""}
        onChange={(e) => atualizar("marco_id", marcoDoSelect(e.target.value))}
        className="w-full"
        aria-label="Marco"
      >
        <OpcoesMarco marcos={marcos.marcos} valor={campos.marco_id} />
      </Escolha>
      <AvisoMarcos falhou={marcos.falhou} marcos={marcos.marcos} />
      <div className="flex gap-2">
        <Botao type="submit" variante="primario" tamanho="sm" carregando={salvando}>
          {salvando ? "Salvando..." : "Salvar"}
        </Botao>
        <Botao tamanho="sm" onClick={onCancelar} disabled={salvando}>
          Cancelar
        </Botao>
      </div>
    </form>
  );
}
