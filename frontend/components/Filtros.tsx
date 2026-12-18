"use client";

import { useSessao } from "@/components/SessaoProvider";
import { Botao } from "@/components/ui/Botao";
import { Entrada, Escolha } from "@/components/ui/Campo";
import { Chip } from "@/components/ui/Chip";
import {
  BLOCOS,
  type FiltrosTask,
  isBloco,
  isPrioridade,
  PRIORIDADES,
} from "@/types/task";

/**
 * "Minhas" e preferencia de visualizacao, como o projeto (lib/projeto.ts):
 * fica no localStorage, protegido, porque ler ou gravar pode estourar em aba
 * anonima. A chave leva o id da conta: duas pessoas no mesmo navegador nao
 * herdam o filtro uma da outra.
 */
const chaveMinhas = (usuarioId: number) => `falange_filtro_minhas:${usuarioId}`;

export function minhasLembrada(usuarioId: number): boolean {
  try {
    return window.localStorage.getItem(chaveMinhas(usuarioId)) === "1";
  } catch {
    return false;
  }
}

function lembrarMinhas(usuarioId: number, ativa: boolean): void {
  try {
    window.localStorage.setItem(chaveMinhas(usuarioId), ativa ? "1" : "0");
  } catch {
    // Sem onde guardar: vale ate recarregar.
  }
}

/** Os filtros com que o board abre: "Minhas" volta se esta conta o deixou ligado. */
export function filtrosIniciais(usuario: { id: number; nome: string } | null | undefined): FiltrosTask {
  return usuario && minhasLembrada(usuario.id) ? { responsavel: usuario.nome } : {};
}

interface FiltrosProps {
  filtros: FiltrosTask;
  onMudar: (filtros: FiltrosTask) => void;
}

/**
 * Filtros do board: chips para o dia a dia (Todas, Minhas, Bloqueadas) e
 * menus para bloco e prioridade. Quem filtra e o backend: isto so monta o
 * pedido. "Minhas" e o responsavel com o seu nome; so existe para quem
 * entrou com uma conta.
 */
export function Filtros({ filtros, onMudar }: FiltrosProps) {
  const { eu } = useSessao();
  const usuario = eu?.usuario ?? null;
  const meuNome = usuario?.nome ?? null;
  const minhas = meuNome !== null && filtros.responsavel === meuNome;
  const bloqueadas = filtros.bloqueada === "true";
  const algumAtivo = Boolean(filtros.bloco || filtros.prioridade || filtros.responsavel || filtros.bloqueada);

  // Toda mudanca passa por aqui: o "Minhas" lembrado acompanha o que vale,
  // tambem quando a pessoa digita outro nome no campo de responsavel.
  function mudar(novos: FiltrosTask) {
    if (usuario) lembrarMinhas(usuario.id, novos.responsavel === usuario.nome);
    onMudar(novos);
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filtros do board">
      {/* "Todas" e a lista sem filtro nenhum: marcado so quando nada filtra, e
          clicar tira tudo (os menus tambem), como o Limpar. */}
      <Chip ativo={!algumAtivo} onClick={() => mudar({})}>
        Todas
      </Chip>
      {meuNome !== null && (
        <Chip ativo={minhas} onClick={() => mudar({ ...filtros, responsavel: minhas ? "" : meuNome })}>
          Minhas
        </Chip>
      )}
      <Chip ativo={bloqueadas} onClick={() => mudar({ ...filtros, bloqueada: bloqueadas ? "" : "true" })}>
        Bloqueadas
      </Chip>

      <span aria-hidden className="mx-1 hidden h-6 w-px bg-linha sm:block" />

      <Escolha
        value={filtros.bloco ?? ""}
        onChange={(e) => {
          const valor = e.target.value;
          mudar({ ...filtros, bloco: isBloco(valor) ? valor : "" });
        }}
        aria-label="Filtrar por bloco"
      >
        <option value="">todos os blocos</option>
        {BLOCOS.map((bloco) => (
          <option key={bloco} value={bloco}>
            {bloco}
          </option>
        ))}
      </Escolha>

      <Escolha
        value={filtros.prioridade ?? ""}
        onChange={(e) => {
          const valor = e.target.value;
          mudar({ ...filtros, prioridade: isPrioridade(valor) ? valor : "" });
        }}
        aria-label="Filtrar por prioridade"
      >
        <option value="">todas as prioridades</option>
        {PRIORIDADES.map((prioridade) => (
          <option key={prioridade} value={prioridade}>
            {prioridade}
          </option>
        ))}
      </Escolha>

      <Entrada
        placeholder="responsavel"
        value={filtros.responsavel ?? ""}
        onChange={(e) => mudar({ ...filtros, responsavel: e.target.value })}
        className="w-40"
        aria-label="Filtrar por responsavel"
      />

      {algumAtivo && (
        <Botao variante="fantasma" onClick={() => mudar({})}>
          Limpar
        </Botao>
      )}
    </div>
  );
}
