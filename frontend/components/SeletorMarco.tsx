"use client";

import { useEffect, useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { listarMarcos } from "@/lib/api";
import type { Marco } from "@/types/task";

/**
 * Em que entrega a task entra. Nao tem permissao propria (o backend trata
 * como `bloco`): dizer a entrega e transcrever, criar o marco e que e de
 * admin ou lead.
 *
 * O <select> fica em cada formulario, com o estilo de campo dele (e o
 * checar-cores le a borda ali); aqui ficam a busca e as opcoes.
 */
export function useMarcos(): { marcos: Marco[] | null; falhou: boolean } {
  // Acompanha o polling: marco criado com o formulario aberto aparece nele.
  const { versao } = useAtualizacao();
  const [marcos, setMarcos] = useState<Marco[] | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let ativo = true;
    listarMarcos(true)
      .then((lista) => {
        if (!ativo) return;
        setMarcos(lista);
        setFalhou(false);
      })
      // Falha no polling mantem a lista que ja estava.
      .catch(() => ativo && setFalhou(true));
    return () => {
      ativo = false;
    };
  }, [versao]);

  return { marcos, falhou };
}

/** O valor do <select>: "" e "sem marco". */
export function marcoDoSelect(valor: string): number | null {
  return valor === "" ? null : Number(valor);
}

/**
 * As opcoes. So marco aberto e oferecido; o fechado aparece apenas quando
 * ja e o da task, para o formulario nao trocar o valor sozinho.
 */
export function OpcoesMarco({ marcos, valor }: { marcos: Marco[] | null; valor: number | null }) {
  const opcoes = (marcos ?? []).filter((m) => m.fechado_em === null || m.id === valor);
  // O valor atual precisa de uma opcao, senao o select mostraria "sem marco"
  // enquanto a lista carrega (ou se ela falhar) e salvar tiraria a task dele.
  const semOpcao = valor !== null && !opcoes.some((m) => m.id === valor);
  return (
    <>
      <option value="">sem marco</option>
      {semOpcao && <option value={valor}>marco #{valor}</option>}
      {opcoes.map((m) => (
        <option key={m.id} value={m.id}>
          {m.nome}
          {m.fechado_em !== null ? " (fechado)" : ""}
        </option>
      ))}
    </>
  );
}

export function AvisoMarcos({ falhou, marcos }: { falhou: boolean; marcos: Marco[] | null }) {
  if (!falhou) return null;
  return (
    <span className="mt-1 block text-xs text-tinta-suave">
      {marcos === null
        ? "Nao foi possivel carregar os marcos; o da task, se houver, fica como esta."
        : "Nao foi possivel atualizar os marcos; a lista e a da ultima leitura."}
    </span>
  );
}
