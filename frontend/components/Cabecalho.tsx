"use client";

import { useState } from "react";

import { mensagemDoErro, sair, trocarSenha } from "@/lib/api";
import { AcoesRapidas } from "@/components/AcoesRapidas";
import { Navegacao } from "@/components/Navegacao";
import { SeletorProjeto } from "@/components/SeletorProjeto";
import { useSessao } from "@/components/SessaoProvider";
import type { Papel } from "@/types/task";

const ROTULO_PAPEL: Record<Papel, string> = {
  admin: "admin",
  lead: "lead",
  dev: "dev",
  leitor: "leitor",
  ia: "IA",
};

/** O que cada papel pode, em uma linha, para a pessoa saber onde esta. */
const RESUMO_PAPEL: Record<Papel, string> = {
  admin: "gerencia o time e a plataforma",
  lead: "prioriza, atribui e sobe a autonomia da IA",
  dev: "cria e executa; apaga o que e seu",
  leitor: "somente leitura",
  ia: "conta de servico do MCP",
};

interface CabecalhoProps {
  /** Chamado no modo sem login, quando a pessoa quer entrar de verdade. */
  onEntrar: () => void;
}

export function Cabecalho({ onEntrar }: CabecalhoProps) {
  const { eu, recarregar } = useSessao();
  const [trocando, setTrocando] = useState(false);

  if (eu === null) return null;

  async function encerrar() {
    try {
      await sair();
    } finally {
      // Mesmo se o backend reclamar, os cookies ja foram apagados pelo proxy.
      recarregar();
    }
  }

  return (
    <header className="mb-6 flex flex-col gap-3">
      {/* Faixa da marca: as quatro bandas da paleta, na linha de cima. */}
      <div aria-hidden="true" className="faixa-marca h-1" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col items-start gap-1">
          <h1 className="text-2xl font-semibold text-tinta">Falange</h1>
          <SeletorProjeto />
        </div>

        <div className="flex flex-col items-end gap-1 text-sm">
          {eu.sem_login ? (
            <>
              <span className="rounded bg-aviso px-2 py-1 text-xs font-medium text-tinta">
                sem login
              </span>
              <span className="text-xs text-tinta-suave">
                tratado como admin (EXIGIR_LOGIN=false)
              </span>
              <button
                type="button"
                onClick={onEntrar}
                className="mt-1 text-xs text-tinta-suave underline hover:text-tinta"
              >
                entrar com uma conta
              </button>
            </>
          ) : (
            <>
              <span className="font-medium text-tinta">{eu.usuario?.nome}</span>
              <span className="text-xs text-tinta-suave">
                {eu.papel ? `${ROTULO_PAPEL[eu.papel]} - ${RESUMO_PAPEL[eu.papel]}` : ""}
              </span>
              <div className="mt-1 flex gap-3">
                <button
                  type="button"
                  onClick={() => setTrocando((v) => !v)}
                  className="text-xs text-tinta-suave underline hover:text-tinta"
                >
                  {trocando ? "cancelar" : "trocar senha"}
                </button>
                <button
                  type="button"
                  onClick={encerrar}
                  className="text-xs text-tinta-suave underline hover:text-tinta"
                >
                  sair
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {trocando && <TrocaDeSenha onPronto={() => setTrocando(false)} />}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linha pb-2">
        <Navegacao />
        <AcoesRapidas />
      </div>
    </header>
  );
}

function TrocaDeSenha({ onPronto }: { onPronto: () => void }) {
  const { recarregar } = useSessao();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  async function submeter(evento: React.FormEvent) {
    evento.preventDefault();
    setErro(null);
    try {
      await trocarSenha(atual, nova);
      // Trocar a senha encerra todas as sessoes, inclusive esta: recarregar
      // leva de volta ao login, que e o comportamento esperado.
      onPronto();
      recarregar();
    } catch (e) {
      setErro(mensagemDoErro(e));
    }
  }

  return (
    <form
      onSubmit={submeter}
      className="w-full rounded border border-linha bg-superficie-2 p-3"
    >
      <p className="mb-2 text-xs text-tinta-suave">
        Trocar a senha encerra todas as sessoes, inclusive esta.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <input
          type="password"
          value={atual}
          onChange={(e) => setAtual(e.target.value)}
          placeholder="senha atual"
          required
          autoComplete="current-password"
          className="rounded border border-linha-campo px-2 py-1 text-sm"
        />
        <input
          type="password"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          placeholder="senha nova"
          required
          minLength={10}
          autoComplete="new-password"
          className="rounded border border-linha-campo px-2 py-1 text-sm"
        />
        <button
          type="submit"
          className="rounded bg-marca px-3 py-1 text-sm font-medium text-tinta hover:bg-marca-hover"
        >
          Trocar
        </button>
      </div>
      {erro !== null && (
        <p role="alert" className="mt-2 text-sm text-perigo">
          {erro}
        </p>
      )}
    </form>
  );
}
