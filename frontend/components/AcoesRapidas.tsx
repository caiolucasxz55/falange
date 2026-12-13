"use client";

import { useRef, useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { Gaveta } from "@/components/ui/Gaveta";
import { PainelNotas } from "@/components/PainelNotas";
import { useSessao } from "@/components/SessaoProvider";
import { TaskForm } from "@/components/TaskForm";
import { Botao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";

type Aberta = "notas" | "nova-task" | null;

/**
 * Notas e Nova task, de qualquer rota. Antes eram paineis da barra lateral
 * do board; agora sao botoes do cabecalho que abrem gaveta.
 */
export function AcoesRapidas() {
  const { pode } = useSessao();
  const { recarregar, notasAbertas } = useAtualizacao();
  const [aberta, setAberta] = useState<Aberta>(null);
  // Contador de notas abertas: a lista e do provider, que acompanha o polling
  // (em toda rota) e toda mudanca feita na gaveta.
  const abertas = notasAbertas?.length ?? null;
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

  const cria = pode("criar_task");

  return (
    <div className="flex items-center gap-2 text-sm">
      <Botao
        ref={botaoNotas}
        onClick={() => {
          setAberturasNotas((n) => n + 1);
          setAberta("notas");
        }}
        aria-haspopup="dialog"
      >
        Notas{" "}
        {abertas !== null && (
          <Etiqueta className="ml-0.5">
            {abertas}
            <span className="sr-only"> abertas</span>
          </Etiqueta>
        )}
      </Botao>
      {cria && (
        <Botao
          ref={botaoNovaTask}
          variante="primario"
          onClick={() => {
            setCriada(null);
            setAberta("nova-task");
          }}
          aria-haspopup="dialog"
        >
          Nova task
        </Botao>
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
