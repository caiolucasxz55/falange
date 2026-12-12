"use client";

import { useEffect, useRef, useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { Gaveta } from "@/components/Gaveta";
import { PainelNotas } from "@/components/PainelNotas";
import { useSessao } from "@/components/SessaoProvider";
import { TaskForm } from "@/components/TaskForm";
import { listarNotas } from "@/lib/api";

type Aberta = "notas" | "nova-task" | null;

/**
 * Notas e Nova task, de qualquer rota. Antes eram paineis da barra lateral
 * do board; agora sao botoes do cabecalho que abrem gaveta.
 */
export function AcoesRapidas() {
  const { pode } = useSessao();
  const { versao, recarregar } = useAtualizacao();
  const [aberta, setAberta] = useState<Aberta>(null);
  const [abertas, setAbertas] = useState<number | null>(null);
  // Formulario novo a cada task criada: sem isto, a gaveta reabria com o
  // aviso "criada" da anterior. Fechar sem criar guarda o rascunho.
  const [formulario, setFormulario] = useState(0);
  // A gaveta fecha ao criar: o numero da task (que vai no commit, #id) fica
  // aqui, ao lado do botao, ate a proxima abertura.
  const [criada, setCriada] = useState<number | null>(null);
  // Cada abertura das notas busca a lista de agora, sem desmontar o painel.
  const [aberturasNotas, setAberturasNotas] = useState(0);
  const botaoNotas = useRef<HTMLButtonElement>(null);
  const botaoNovaTask = useRef<HTMLButtonElement>(null);

  // Contador de notas abertas: acompanha o polling (em toda rota) e toda
  // mudanca feita na gaveta; os dois passam por `versao`.
  useEffect(() => {
    let ativo = true;
    listarNotas(false)
      .then((notas) => ativo && setAbertas(notas.length))
      .catch(() => ativo && setAbertas(null)); // sem numero, mas o botao segue
    return () => {
      ativo = false;
    };
  }, [versao]);

  const cria = pode("criar_task");

  return (
    <div className="flex items-center gap-2 text-sm">
      <button
        ref={botaoNotas}
        type="button"
        onClick={() => {
          setAberturasNotas((n) => n + 1);
          setAberta("notas");
        }}
        aria-haspopup="dialog"
        className="rounded border border-linha-campo px-3 py-1 text-tinta hover:bg-superficie-2"
      >
        Notas{" "}
        {abertas !== null && (
          <span className="ml-1.5 rounded bg-superficie-2 px-1.5 text-xs text-tinta">
            {abertas}
            <span className="sr-only"> abertas</span>
          </span>
        )}
      </button>
      {cria && (
        <button
          ref={botaoNovaTask}
          type="button"
          onClick={() => {
            setCriada(null);
            setAberta("nova-task");
          }}
          aria-haspopup="dialog"
          className="rounded bg-marca px-3 py-1 font-medium text-tinta hover:bg-marca-hover"
        >
          Nova task
        </button>
      )}
      <span role="status" className="text-tinta-suave">
        {criada !== null && `Task #${criada} criada.`}
      </span>

      <Gaveta
        aberta={aberta === "notas"}
        onFechar={() => setAberta(null)}
        rotulo="Notas"
        origem={botaoNotas}
      >
        {/* Sempre montado: fechar a gaveta nao perde a nota em rascunho. */}
        <PainelNotas onMudou={recarregar} recarga={aberturasNotas} />
      </Gaveta>
      {cria && (
        <Gaveta
          aberta={aberta === "nova-task"}
          onFechar={() => setAberta(null)}
          rotulo="Nova task"
          origem={botaoNovaTask}
        >
          <TaskForm
            key={formulario}
            onCriada={(task) => {
              setCriada(task.id);
              recarregar();
              setFormulario((f) => f + 1);
              setAberta(null);
            }}
          />
        </Gaveta>
      )}
    </div>
  );
}
