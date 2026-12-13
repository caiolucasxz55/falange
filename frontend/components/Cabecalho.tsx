"use client";

import { useState } from "react";

import { mensagemDoErro, sair, trocarSenha } from "@/lib/api";
import { AcoesRapidas } from "@/components/AcoesRapidas";
import { Navegacao } from "@/components/Navegacao";
import { SeletorProjeto } from "@/components/SeletorProjeto";
import { useSessao } from "@/components/SessaoProvider";
import { Botao } from "@/components/ui/Botao";
import { Entrada } from "@/components/ui/Campo";
import { Etiqueta } from "@/components/ui/Etiqueta";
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
              <Etiqueta tom="aviso">sem login</Etiqueta>
              <span className="text-xs text-tinta-suave">
                tratado como admin (EXIGIR_LOGIN=false)
              </span>
              <Botao variante="fantasma" tamanho="sm" onClick={onEntrar}>
                entrar com uma conta
              </Botao>
            </>
          ) : (
            <>
              <span className="font-medium text-tinta">{eu.usuario?.nome}</span>
              <span className="text-xs text-tinta-suave">
                {eu.papel ? `${ROTULO_PAPEL[eu.papel]} - ${RESUMO_PAPEL[eu.papel]}` : ""}
              </span>
              <div className="flex gap-1">
                <Botao variante="fantasma" tamanho="sm" aria-expanded={trocando} onClick={() => setTrocando((v) => !v)}>
                  {trocando ? "cancelar" : "trocar senha"}
                </Botao>
                <Botao variante="fantasma" tamanho="sm" onClick={encerrar}>
                  sair
                </Botao>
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
      className="w-full rounded-xl border border-linha bg-superficie-2 p-3"
    >
      <p className="mb-2 text-sm text-tinta-suave">
        Trocar a senha encerra todas as sessoes, inclusive esta.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <Entrada
          type="password"
          value={atual}
          onChange={(e) => setAtual(e.target.value)}
          placeholder="senha atual"
          aria-label="senha atual"
          required
          autoComplete="current-password"
        />
        <Entrada
          type="password"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          placeholder="senha nova"
          aria-label="senha nova"
          required
          minLength={10}
          autoComplete="new-password"
        />
        <Botao type="submit" variante="primario">
          Trocar
        </Botao>
      </div>
      {erro !== null && (
        <p role="alert" className="mt-2 rounded-lg bg-perigo-fundo px-2 py-1 text-sm text-perigo">
          {erro}
        </p>
      )}
    </form>
  );
}
