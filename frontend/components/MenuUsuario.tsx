"use client";

import { useState } from "react";

import { useComandos } from "@/components/Comandos";
import { useSessao } from "@/components/SessaoProvider";
import { mensagemDoErro, sair, trocarSenha } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { Botao } from "@/components/ui/Botao";
import { Campo, Entrada } from "@/components/ui/Campo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Gaveta } from "@/components/ui/Gaveta";
import { Menu } from "@/components/ui/Menu";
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

interface MenuUsuarioProps {
  /** Chamado no modo sem login, quando a pessoa quer entrar de verdade. */
  onEntrar: () => void;
  /** Barra recolhida: so o avatar. */
  recolhida?: boolean;
}

/**
 * Quem esta usando a tela, no rodape da barra lateral: nome e papel, e o que
 * se faz com a propria conta (trocar senha, sair). O papel explicado mora
 * aqui, e nao mais no cabecalho de toda pagina.
 */
export function MenuUsuario({ onEntrar, recolhida = false }: MenuUsuarioProps) {
  const { eu, recarregar } = useSessao();
  const { gaveta, abrirGaveta, fecharGaveta, origemUsuario } = useComandos();

  if (eu === null) return null;

  if (eu.sem_login) {
    return (
      <Menu
        rotulo="Conta"
        abrirAcima
        refBotao={origemUsuario}
        gatilho={
          <span className="flex min-w-0 items-center gap-2">
            <Avatar nome="sem login" decorativo />
            <span className={recolhida ? "sr-only" : "min-w-0"}>
              <Etiqueta tom="aviso">sem login</Etiqueta>
            </span>
          </span>
        }
        cabecalho={
          <p className="text-sm text-tinta-suave">Tratado como admin (EXIGIR_LOGIN=false).</p>
        }
        itens={[{ rotulo: "Entrar com uma conta", onEscolher: onEntrar }]}
      />
    );
  }

  const nome = eu.usuario?.nome ?? "conta";

  async function encerrar() {
    try {
      await sair();
    } finally {
      // Mesmo se o backend reclamar, os cookies ja foram apagados pelo proxy.
      recarregar();
    }
  }

  return (
    <>
      <Menu
        rotulo="Conta"
        abrirAcima
        refBotao={origemUsuario}
        gatilho={
          <span className="flex min-w-0 items-center gap-2">
            <Avatar nome={nome} decorativo />
            <span className={recolhida ? "sr-only" : "flex min-w-0 flex-col leading-tight"}>
              <span className="truncate text-sm font-medium text-tinta">{nome}</span>
              {eu.papel && <span className="text-xs text-tinta-suave">{ROTULO_PAPEL[eu.papel]}</span>}
            </span>
          </span>
        }
        cabecalho={
          eu.papel && (
            <p className="text-sm text-tinta-suave">
              <span className="font-medium text-tinta">{ROTULO_PAPEL[eu.papel]}</span>: {RESUMO_PAPEL[eu.papel]}
            </p>
          )
        }
        itens={[
          { rotulo: "Trocar senha", onEscolher: () => abrirGaveta("senha") },
          { rotulo: "Sair", onEscolher: () => void encerrar() },
        ]}
      />
      <Gaveta aberta={gaveta === "senha"} onFechar={() => fecharGaveta("senha")} rotulo="Trocar senha" origem={origemUsuario}>
        <TrocaDeSenha onPronto={() => fecharGaveta("senha")} />
      </Gaveta>
    </>
  );
}

function TrocaDeSenha({ onPronto }: { onPronto: () => void }) {
  const { recarregar } = useSessao();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function submeter(evento: React.FormEvent) {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await trocarSenha(atual, nova);
      // Trocar a senha encerra todas as sessoes, inclusive esta: recarregar
      // leva de volta ao login, que e o comportamento esperado.
      onPronto();
      recarregar();
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={submeter} className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold text-tinta">Trocar senha</h2>
      <p className="text-sm text-tinta-suave">Trocar a senha encerra todas as sessoes, inclusive esta.</p>
      <Campo rotulo="Senha atual">
        <Entrada
          type="password"
          value={atual}
          onChange={(e) => setAtual(e.target.value)}
          required
          autoComplete="current-password"
        />
      </Campo>
      <Campo rotulo="Senha nova" ajuda="10 caracteres ou mais." erro={erro ?? undefined}>
        <Entrada
          type="password"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          required
          minLength={10}
          autoComplete="new-password"
        />
      </Campo>
      <Botao type="submit" variante="primario" carregando={enviando} className="self-start">
        Trocar senha
      </Botao>
    </form>
  );
}
