"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { useComandos } from "@/components/Comandos";
import { Mais, Nota } from "@/components/icones";
import { PainelNotas } from "@/components/PainelNotas";
import { useSessao } from "@/components/SessaoProvider";
import { TaskForm } from "@/components/TaskForm";
import { Botao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Gaveta } from "@/components/ui/Gaveta";

/**
 * Notas e Nova task, de qualquer rota: os botoes do topo e as gavetas que
 * eles abrem. O estado de aberta mora em Comandos, porque o atalho C e a
 * paleta tambem abrem estas gavetas.
 */
export function AcoesRapidas() {
  const { pode } = useSessao();
  const { recarregar, notasAbertas } = useAtualizacao();
  const { gaveta, abrirGaveta, fecharGaveta, origemNotas, origemNovaTask } = useComandos();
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

  // Aberta por qualquer caminho (botao, atalho C, paleta): conta a abertura
  // e tira o aviso da task anterior, ajustando no render (e nao num efeito,
  // que pintaria uma vez o estado velho).
  const [vista, setVista] = useState(gaveta);
  if (gaveta !== vista) {
    setVista(gaveta);
    if (gaveta === "notas") setAberturasNotas((n) => n + 1);
    if (gaveta === "nova-task") setCriada(null);
  }

  const cria = pode("criar_task");
  // Uma acao principal por tela, e ela e o unico botao preenchido: no Time,
  // para quem gere o time, a principal e Convidar, entao Nova task segue ali,
  // mas secundaria. Quem nao ve o Convidar continua com Nova task.
  const principalDaPagina = !(usePathname() === "/time" && pode("gerir_usuarios"));

  return (
    <div className="flex items-center gap-2">
      <Botao ref={origemNotas} onClick={() => abrirGaveta("notas")} aria-haspopup="dialog">
        <Nota />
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
          ref={origemNovaTask}
          variante={principalDaPagina ? "primario" : "secundario"}
          onClick={() => abrirGaveta("nova-task")}
          aria-haspopup="dialog"
          aria-keyshortcuts="c"
        >
          <Mais />
          Nova task
        </Botao>
      )}
      <span role="status" className="text-sm text-tinta-suave">
        {criada !== null && `Task #${criada} criada.`}
      </span>

      <Gaveta aberta={gaveta === "notas"} onFechar={() => fecharGaveta("notas")} rotulo="Notas" origem={origemNotas}>
        {/* Sempre montado: fechar a gaveta nao perde a nota em rascunho. */}
        <PainelNotas onMudou={recarregar} recarga={aberturasNotas} />
      </Gaveta>
      {cria && (
        <Gaveta aberta={gaveta === "nova-task"} onFechar={() => fecharGaveta("nova-task")} rotulo="Nova task" origem={origemNovaTask}>
          <TaskForm
            key={formulario}
            onCriada={(task) => {
              setCriada(task.id);
              recarregar();
              setFormulario((f) => f + 1);
              fecharGaveta("nova-task");
            }}
          />
        </Gaveta>
      )}
    </div>
  );
}
