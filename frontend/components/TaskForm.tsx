"use client";

import { type FormEvent, useState } from "react";
import { flushSync } from "react-dom";

import { criarTask, mensagemDoErro } from "@/lib/api";
import {
  CamposCriterios,
  type CriterioRascunho,
  indiceDoPrimeiroErro,
  nomeDoCriterio,
  novoCriterio,
  SEM_ERROS,
  temErro,
  validarCriterios,
} from "@/components/CamposCriterios";
import { AvisoMarcos, marcoDoSelect, OpcoesMarco, useMarcos } from "@/components/SeletorMarco";
import { useSessao } from "@/components/SessaoProvider";
import { Botao } from "@/components/ui/Botao";
import { AreaTexto, Campo, Entrada, Escolha } from "@/components/ui/Campo";
import { DicaTermo } from "@/components/DicaTermo";
import { rotuloEstimativa } from "@/lib/glossario";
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
  const [criterios, setCriterios] = useState<CriterioRascunho[]>(() => [novoCriterio()]);
  // Os erros dos criterios so aparecem depois da primeira tentativa de
  // criar, e dali em diante acompanham a digitacao.
  const [tentou, setTentou] = useState(false);
  const errosCriterios = tentou ? validarCriterios(criterios) : SEM_ERROS;

  function atualizar<K extends keyof Campos>(campo: K, valor: Campos[K]) {
    setCampos((atual) => ({ ...atual, [campo]: valor }));
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const erros = validarCriterios(criterios);
    if (temErro(erros)) {
      // flushSync: o foco tem de chegar com o erro ja no campo
      // (aria-invalid e aria-describedby), senao o leitor de tela le o campo
      // sem o erro, e o erro que aparece depois ninguem anuncia.
      const formulario = evento.currentTarget;
      flushSync(() => {
        setTentou(true);
        setCriadaId(null);
      });
      const indice = indiceDoPrimeiroErro(criterios, erros);
      formulario.querySelector<HTMLInputElement>(`[name="${nomeDoCriterio(indice)}"]`)?.focus();
      return;
    }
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
        criterios: criterios.map((c) => c.texto.trim()).filter(Boolean),
      });
      setCampos(CAMPOS_INICIAIS);
      setCriterios([novoCriterio()]);
      setTentou(false);
      setCriadaId(task.id);
      onCriada(task);
    } catch (e: unknown) {
      setErro(mensagemDoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4 rounded-xl border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold text-tinta">Nova task</h2>

      <Campo rotulo="Titulo">
        <Entrada
          required
          maxLength={120}
          value={campos.titulo}
          onChange={(e) => atualizar("titulo", e.target.value)}
        />
      </Campo>

      <Campo rotulo="Descricao">
        <AreaTexto
          rows={4}
          value={campos.descricao}
          onChange={(e) => atualizar("descricao", e.target.value)}
        />
      </Campo>

      <CamposCriterios lista={criterios} erros={errosCriterios} onMudar={setCriterios} />

      {/* Um embaixo do outro: com o significado ("P - de meio dia a um dia e
          meio"), a estimativa nao cabe em meia gaveta. */}
      <div className="flex flex-col gap-3">
        <Campo rotulo="Estimativa" dica={<DicaTermo termo="estimativa" />}>
          <Escolha
            value={campos.estimativa}
            onChange={(e) => {
              const valor = e.target.value;
              if (isEstimativa(valor)) atualizar("estimativa", valor);
            }}
          >
            {ESTIMATIVAS.map((estimativa) => (
              // Com o significado: "PP" sozinho nao diz nada a quem chegou agora.
              <option key={estimativa} value={estimativa}>
                {rotuloEstimativa(estimativa)}
              </option>
            ))}
          </Escolha>
        </Campo>

        <Campo rotulo="Bloco">
          <Escolha
            value={campos.bloco}
            onChange={(e) => {
              const valor = e.target.value;
              if (isBloco(valor)) atualizar("bloco", valor);
            }}
          >
            {BLOCOS.map((bloco) => (
              <option key={bloco} value={bloco}>
                {bloco}
              </option>
            ))}
          </Escolha>
        </Campo>
      </div>

      {podePriorizar ? (
        <Campo rotulo="Prioridade">
          <Escolha
            value={campos.prioridade}
            onChange={(e) => {
              const valor = e.target.value;
              if (isPrioridade(valor)) atualizar("prioridade", valor);
            }}
          >
            {PRIORIDADES.map((prioridade) => (
              <option key={prioridade} value={prioridade}>
                {prioridade}
              </option>
            ))}
          </Escolha>
        </Campo>
      ) : (
        <p className="text-sm text-tinta-suave">
          A task nasce com prioridade media. Mudar a fila e de admin ou
          lead.
        </p>
      )}

      <Campo
        rotulo={
          <>
            Responsavel <span className="font-normal text-tinta-suave">(opcional)</span>
          </>
        }
        ajuda={!podeAtribuir ? "Seu papel atribui a si mesmo ou deixa sem responsavel." : undefined}
      >
        <Entrada
          maxLength={80}
          value={campos.responsavel}
          onChange={(e) => atualizar("responsavel", e.target.value)}
          title={!podeAtribuir ? "Seu papel atribui a si mesmo ou deixa sem responsavel" : undefined}
        />
      </Campo>

      <Campo
        rotulo={
          <>
            Marco <span className="font-normal text-tinta-suave">(opcional)</span>
          </>
        }
      >
        <Escolha
          value={campos.marco_id ?? ""}
          onChange={(e) => atualizar("marco_id", marcoDoSelect(e.target.value))}
        >
          <OpcoesMarco marcos={marcos.marcos} valor={campos.marco_id} />
        </Escolha>
        <AvisoMarcos falhou={marcos.falhou} marcos={marcos.marcos} />
      </Campo>

      {erro && (
        <p className="rounded border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">{erro}</p>
      )}
      {criadaId !== null && (
        <p className="rounded border border-sucesso-linha bg-sucesso-fundo p-2 text-sm text-sucesso">
          Task #{criadaId} criada.
        </p>
      )}

      <Botao type="submit" variante="primario" carregando={enviando} className="w-full">
        {enviando ? "Criando..." : "Criar task"}
      </Botao>
    </form>
  );
}
