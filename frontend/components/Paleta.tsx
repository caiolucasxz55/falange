"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";

import { useComandos } from "@/components/Comandos";
import { Interrogacao, Lupa, Mais, Nota, Pasta } from "@/components/icones";
import { PAGINAS } from "@/components/Navegacao";
import { useSessao } from "@/components/SessaoProvider";
import { listarProjetos, listarTasks, mensagemDoErro, verProjeto } from "@/lib/api";
import { lembrarProjeto } from "@/lib/projeto";
import { Entrada } from "@/components/ui/Campo";
import { Janela } from "@/components/ui/Janela";
import type { Projeto, Task } from "@/types/task";

interface Opcao {
  chave: string;
  rotulo: string;
  /** O que e: task, pagina, comando, projeto. Vai ao lado, em texto. */
  tipo: string;
  icone?: ReactNode;
  /** Texto em que a busca procura, alem do rotulo. */
  busca?: string;
  executar: () => void;
}

type Dados =
  | { tipo: "carregando" }
  | { tipo: "ok"; tasks: Task[]; projetos: Projeto[]; atual: string | null }
  | { tipo: "erro"; mensagem: string };

const MAX_TASKS = 8;

/**
 * Roda depois de a paleta fechar: enquanto ela esta aberta o resto da
 * pagina e inerte, e focar um card ou um campo ali nao pega.
 */
function depoisDeFechar(fazer: () => void): void {
  window.setTimeout(fazer, 50);
}

/** Sem acento e sem caixa: "evolucao" acha "Evolução". */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Tasks que casam com a busca. "#12" ou "12" acha pelo numero (exato
 * primeiro, depois quem comeca com ele); o resto, por trecho do titulo.
 */
export function filtrarTasks(tasks: Task[], consulta: string): Task[] {
  const q = consulta.trim();
  // So "#": a pessoa comecou a digitar um numero; ainda e a lista padrao.
  if (q === "" || q === "#") return tasks.filter((t) => t.status !== "concluida").slice(0, MAX_TASKS);
  const numero = /^#?(\d+)$/.exec(q)?.[1];
  if (numero !== undefined) {
    const exata = tasks.filter((t) => String(t.id) === numero);
    const comeca = tasks.filter((t) => String(t.id) !== numero && String(t.id).startsWith(numero));
    const noTitulo = tasks.filter((t) => !String(t.id).startsWith(numero) && normalizar(t.titulo).includes(numero));
    return [...exata, ...comeca, ...noTitulo].slice(0, MAX_TASKS);
  }
  const alvo = normalizar(q.replace(/^#/, ""));
  return tasks.filter((t) => normalizar(t.titulo).includes(alvo)).slice(0, MAX_TASKS);
}

/**
 * A paleta de comandos (Ctrl K): a porta de entrada para tudo. Acha task por
 * #id ou titulo, vai a qualquer pagina, cria task ou nota e troca de
 * projeto. Sem biblioteca: e uma lista filtrada com teclado de combobox.
 */
export function Paleta() {
  const { paleta, fecharPaleta } = useComandos();
  return (
    <Janela
      aberta={paleta}
      onFechar={fecharPaleta}
      rotulo="Busca e comandos"
      className="mx-auto mt-[12vh] mb-auto w-[min(36rem,calc(100vw-2rem))]"
    >
      {/* Montada so aberta: cada abertura comeca vazia e busca as tasks de agora. */}
      {paleta && <Conteudo />}
    </Janela>
  );
}

function Conteudo() {
  const { pode } = useSessao();
  const { fecharPaleta, abrirGaveta, abrirAtalhos } = useComandos();
  const router = useRouter();
  const rota = usePathname();
  const [consulta, setConsulta] = useState("");
  const [dados, setDados] = useState<Dados>({ tipo: "carregando" });
  const [ativa, setAtiva] = useState(0);
  // Task escolhida que o board esconde (filtro): a paleta fica e explica.
  const [escondida, setEscondida] = useState<number | null>(null);
  const idLista = useId();

  const geraProjetos = pode("gerir_projetos");

  useEffect(() => {
    let vivo = true;
    Promise.all([
      listarTasks(),
      geraProjetos ? listarProjetos().catch(() => [] as Projeto[]) : Promise.resolve([] as Projeto[]),
      verProjeto().catch(() => null),
    ])
      .then(([tasks, projetos, atual]) => {
        if (vivo) setDados({ tipo: "ok", tasks, projetos, atual: atual?.projeto.slug ?? null });
      })
      .catch((e: unknown) => {
        if (vivo) setDados({ tipo: "erro", mensagem: mensagemDoErro(e) });
      });
    return () => {
      vivo = false;
    };
  }, [geraProjetos]);

  const opcoes = useMemo<Opcao[]>(() => {
    function irParaTask(id: number) {
      const card = rota === "/" ? document.getElementById(`task-${id}`) : null;
      if (rota === "/" && !card) {
        // Ja no board, e o card nao esta na tela: um filtro esconde. Ir
        // para a mesma rota nao faria nada; melhor dizer o porque.
        setEscondida(id);
        return;
      }
      fecharPaleta();
      if (card) {
        // Ja no board e o card esta na tela: rola e foca, e a URL guarda.
        window.history.replaceState(null, "", `/#task-${id}`);
        depoisDeFechar(() => {
          card.scrollIntoView({ block: "center" });
          card.focus({ preventScroll: true });
        });
        return;
      }
      router.push(`/#task-${id}`);
    }

    const lista: Opcao[] = [];
    const tasks = dados.tipo === "ok" ? filtrarTasks(dados.tasks, consulta) : [];
    for (const t of tasks) {
      lista.push({
        chave: `task-${t.id}`,
        rotulo: `#${t.id} ${t.titulo}`,
        tipo: t.status === "concluida" ? "task concluida" : "task",
        executar: () => irParaTask(t.id),
      });
    }

    const comandos: Opcao[] = [];
    if (pode("criar_task")) {
      comandos.push({
        chave: "nova-task",
        rotulo: "Nova task",
        tipo: "comando",
        icone: <Mais />,
        busca: "criar task",
        executar: () => {
          fecharPaleta();
          abrirGaveta("nova-task");
        },
      });
    }
    comandos.push({
      chave: "nova-nota",
      rotulo: pode("criar_nota") ? "Nova nota" : "Ver notas",
      tipo: "comando",
      icone: <Nota />,
      busca: "notas criar nota",
      executar: () => {
        fecharPaleta();
        abrirGaveta("notas");
        // O foco vai ao texto da nota, dentro da gaveta que acabou de abrir.
        depoisDeFechar(() => document.querySelector<HTMLElement>('[data-campo="nota-texto"]')?.focus());
      },
    });
    for (const p of PAGINAS) {
      comandos.push({
        chave: `pagina-${p.href}`,
        rotulo: `Ir para ${p.rotulo}`,
        tipo: "pagina",
        icone: <p.Icone />,
        executar: () => {
          fecharPaleta();
          router.push(p.href);
        },
      });
    }
    comandos.push({
      chave: "atalhos",
      rotulo: "Atalhos de teclado",
      tipo: "ajuda",
      icone: <Interrogacao />,
      busca: "ajuda teclas",
      executar: () => {
        fecharPaleta();
        abrirAtalhos();
      },
    });
    if (dados.tipo === "ok") {
      for (const p of dados.projetos) {
        if (p.slug === dados.atual) continue;
        comandos.push({
          chave: `projeto-${p.slug}`,
          rotulo: `Trocar para o projeto ${p.nome}`,
          tipo: "projeto",
          icone: <Pasta />,
          busca: p.slug,
          executar: () => {
            // Igual ao seletor: o projeto atravessa tudo, e recarregar
            // evita a tela misturar dados de dois projetos.
            lembrarProjeto(p.slug);
            window.location.reload();
          },
        });
      }
    }

    const alvo = normalizar(consulta.trim().replace(/^#/, ""));
    const soNumero = /^#?\d+$/.test(consulta.trim());
    const filtrados = alvo === "" ? comandos : soNumero ? [] : comandos.filter((c) => normalizar(`${c.rotulo} ${c.busca ?? ""}`).includes(alvo));
    return [...lista, ...filtrados];
  }, [dados, consulta, pode, rota, router, fecharPaleta, abrirGaveta, abrirAtalhos]);

  const indice = Math.min(ativa, Math.max(opcoes.length - 1, 0));

  function teclado(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (opcoes.length === 0) return;
      const passo = e.key === "ArrowDown" ? 1 : -1;
      setAtiva((indice + passo + opcoes.length) % opcoes.length);
    } else if (e.key === "Home" && e.ctrlKey) {
      e.preventDefault();
      setAtiva(0);
    } else if (e.key === "End" && e.ctrlKey) {
      e.preventDefault();
      setAtiva(opcoes.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      opcoes[indice]?.executar();
    }
  }

  useEffect(() => {
    document.getElementById(`${idLista}-${indice}`)?.scrollIntoView({ block: "nearest" });
  }, [idLista, indice]);

  const semResultado = opcoes.length === 0 && dados.tipo !== "carregando";

  return (
    <div className="flex max-h-[70vh] flex-col">
      <div className="flex items-center gap-2 border-b border-linha px-3 py-2">
        <span className="text-tinta-suave">
          <Lupa tamanho={18} />
        </span>
        <Entrada
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={idLista}
          aria-autocomplete="list"
          aria-activedescendant={opcoes.length > 0 ? `${idLista}-${indice}` : undefined}
          aria-label="Buscar task por #id ou titulo, pagina ou comando"
          placeholder="Buscar task (#12 ou titulo), pagina ou comando"
          value={consulta}
          onChange={(e) => {
            setConsulta(e.target.value);
            setAtiva(0);
            setEscondida(null);
          }}
          onKeyDown={teclado}
          className="min-w-0 flex-1 border-transparent bg-transparent px-1"
        />
      </div>

      <ul id={idLista} role="listbox" aria-label="Resultados" className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {opcoes.map((o, i) => (
          <li
            key={o.chave}
            id={`${idLista}-${i}`}
            role="option"
            aria-selected={i === indice}
            onPointerMove={() => setAtiva(i)}
            onClick={() => o.executar()}
            className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 sm:min-h-[38px] ${
              i === indice ? "bg-tinta/10 text-tinta" : "text-tinta"
            }`}
          >
            <span className="flex w-5 shrink-0 justify-center text-tinta-suave">{o.icone}</span>
            <span className="min-w-0 flex-1 truncate">{o.rotulo}</span>
            <span className="shrink-0 text-xs text-tinta-suave">{o.tipo}</span>
          </li>
        ))}
      </ul>

      <p role="status" className="border-t border-linha px-3 py-2 text-sm text-tinta-suave">
        {dados.tipo === "carregando" && "Buscando as tasks..."}
        {dados.tipo === "erro" && `Nao deu para buscar as tasks: ${dados.mensagem}`}
        {escondida !== null
          ? `A #${escondida} esta escondida pelos filtros do board. Limpe os filtros para ve-la.`
          : dados.tipo === "ok" &&
            (semResultado ? "Nada encontrado. Tente o numero da task, como #12." : "Setas escolhem, Enter abre, Esc fecha.")}
      </p>
    </div>
  );
}
