"use client";

import { useEffect, useRef, useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { useSessao } from "@/components/SessaoProvider";
import {
  criarTokenMCP,
  listarTokensMCP,
  mensagemDoErro,
  revogarTokenMCP,
} from "@/lib/api";
import type { TokenMCP, TokenMCPCriado } from "@/types/task";
import { Carregando, ErroDeCarga } from "@/components/Estados";
import { Vazio } from "@/components/ui/Vazio";
import { Botao } from "@/components/ui/Botao";
import { Entrada } from "@/components/ui/Campo";
import { Etiqueta } from "@/components/ui/Etiqueta";

/**
 * Porta e caminho do servidor MCP remoto nesta maquina.
 *
 * Fixos aqui, e nao vindos do backend, porque sao o endereco de UM processo
 * que o compose sobe ao lado -- o backend nao sabe nem se ele esta no ar.
 * Em outra instalacao, trocar aqui.
 *
 * `/mcp` e Streamable HTTP, que e o que o compose sobe
 * (`python -m falange_mcp.http`). O `/sse` do transporte antigo so existe
 * se alguem subir `falange_mcp.sse` por fora.
 *
 * Isto JA ESTEVE ERRADO: o painel seguiu apontando para `/sse` depois de o
 * compose passar a subir Streamable HTTP, e quem copiava a configuracao
 * levava 404 -- na porta de entrada inteira do produto.
 * `tests/test_conexao_mcp.py` compara estes valores com o docker-compose e
 * com o entrypoint, para o erro nao voltar em silencio.
 */
// Vem do build: a estavel publica o MCP em outra porta (PORTA_MCP no
// compose, que chega aqui como NEXT_PUBLIC_PORTA_MCP). Sem ela, a porta da
// instancia de desenvolvimento.
const PORTA_MCP = Number(process.env.NEXT_PUBLIC_PORTA_MCP ?? "8765");
const CAMINHO_MCP = "/mcp";

function enderecoMCP(): string {
  if (typeof window === "undefined") {
    return `http://127.0.0.1:${PORTA_MCP}${CAMINHO_MCP}`;
  }
  // O host de quem esta olhando, nao "localhost": quem abre a tela de outra
  // maquina da rede precisa do endereco que funciona para ELE.
  return `${window.location.protocol}//${window.location.hostname}:${PORTA_MCP}${CAMINHO_MCP}`;
}

/** O `.mcp.json` pronto para colar, com o token dentro. */
function configuracaoMCP(token: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        falange: {
          // "http" e Streamable HTTP. "sse" aponta para o transporte
          // legado, que o compose nao sobe.
          type: "http",
          url: enderecoMCP(),
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    null,
    2,
  );
}

function dataCurta(iso: string | null): string {
  if (!iso) return "nunca";
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

/**
 * "Conectar sua IA": a pessoa gera o proprio token e conecta como ela mesma.
 *
 * Existe porque, antes dele, ligar a IA no Falange exigia ter o repositorio
 * clonado -- e quem entrava pelo servidor remoto usava as credenciais DO
 * SERVIDOR, entao duas pessoas eram a mesma conta para o backend.
 *
 * O painel NAO guarda o segredo em lugar nenhum: ele aparece uma vez, no
 * estado desta tela, e se vai quando a pessoa fecha o aviso. Guardar em
 * `localStorage` para "poder ver depois" desfaria o ponto de so mostrar
 * uma vez.
 */
export function PainelConectarIA() {
  const { eu } = useSessao();
  const [tokens, setTokens] = useState<TokenMCP[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  // Qual acao esta no ar: so ela gira; as outras so ficam travadas.
  const [ocupadoEm, setOcupadoEm] = useState<"criar" | "revogar" | null>(null);
  const ocupado = ocupadoEm !== null;

  const [nome, setNome] = useState("");
  const [dias, setDias] = useState("");
  const [recemCriado, setRecemCriado] = useState<TokenMCPCriado | null>(null);
  const [copiou, setCopiou] = useState<"token" | "config" | null>(null);
  const [confirmando, setConfirmando] = useState<number | null>(null);

  // Sem conta, nao ha "meus tokens": a conta de servico entra pelo token
  // compartilhado e a API recusa criar token para ela.
  const logado = eu?.usuario != null;
  // A lista acompanha o polling da tela: o "ultimo uso: agora" do passo 3
  // aparece sozinho depois da primeira chamada da IA.
  const { versao: versaoTela } = useAtualizacao();
  const usoAnterior = useRef(new Map<number, string | null>());
  const tokensCarregados = useRef(false);
  const [usadosAgora, setUsadosAgora] = useState<Set<number>>(new Set());
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!logado) return;
    let ativo = true;
    listarTokensMCP()
      .then((lista) => {
        if (ativo) {
          // "Agora" tambem por mudanca: o uso que mudou desde a leitura
          // anterior acabou de acontecer, mesmo com o relogio da maquina
          // adiantado em relacao ao do servidor.
          const antes = usoAnterior.current;
          const mudaram = new Set(
            lista.filter((t) => t.ultimo_uso_em !== null && antes.has(t.id) && antes.get(t.id) !== t.ultimo_uso_em).map((t) => t.id),
          );
          usoAnterior.current = new Map(lista.map((t) => [t.id, t.ultimo_uso_em]));
          tokensCarregados.current = true;
          setUsadosAgora(mudaram);
          setTokens(lista);
          setErroCarga(null);
          setAgora(Date.now());
        }
      })
      .catch((e: unknown) => {
        // Polling que falha com a lista ja na tela nao vira aviso: a lista
        // segue valendo, e o proximo tique tenta de novo.
        if (ativo) setErroCarga((atual) => (tokensCarregados.current ? atual : mensagemDoErro(e)));
      });
    return () => {
      ativo = false;
    };
  }, [logado, versao, versaoTela]);

  async function copiar(texto: string, qual: "token" | "config") {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiou(qual);
      window.setTimeout(() => setCopiou(null), 2000);
    } catch {
      // Clipboard bloqueado (http sem localhost, permissao negada): o
      // texto esta na tela em campo selecionavel, entao da para copiar a
      // mao. Falhar em silencio aqui e melhor que um alerta inutil.
    }
  }

  function criar() {
    setOcupadoEm("criar");
    setErro(null);
    const prazo = dias.trim() === "" ? null : Number(dias);
    if (prazo !== null && (!Number.isInteger(prazo) || prazo < 1)) {
      setErro("dias tem de ser um numero inteiro de 1 em diante, ou vazio");
      setOcupadoEm(null);
      return;
    }

    criarTokenMCP({ nome: nome.trim(), dias: prazo })
      .then((criado) => {
        setRecemCriado(criado);
        setNome("");
        setDias("");
        setVersao((v) => v + 1);
      })
      .catch((e: unknown) => setErro(mensagemDoErro(e)))
      .finally(() => setOcupadoEm(null));
  }

  function revogar(tokenId: number) {
    setOcupadoEm("revogar");
    setErro(null);
    revogarTokenMCP(tokenId)
      .then(() => {
        setConfirmando(null);
        // Se o segredo na tela e justamente o que acabou de ser revogado,
        // sumir com ele: deixar visivel um token morto convida a colar.
        setRecemCriado((atual) => (atual?.id === tokenId ? null : atual));
        setVersao((v) => v + 1);
      })
      .catch((e: unknown) => setErro(mensagemDoErro(e)))
      .finally(() => setOcupadoEm(null));
  }

  return (
    <section className="mt-4 rounded-xl border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold text-tinta">Conectar sua IA</h2>
      <p className="mt-1 text-base text-tinta-suave">
        Liga o seu Claude (ou outro cliente MCP) ao Falange para ele trabalhar <strong>como voce</strong>: as tasks
        saem com o seu nome, e ele so alcanca o que o seu papel alcanca. Nao precisa ter o repositorio.
      </p>

      {!logado && (
        <p className="mt-2 rounded-lg border border-linha bg-superficie-2 p-2 text-sm text-tinta-suave">
          Entre com a sua conta para gerar um token: ele existe para
          identificar uma pessoa, e sem login nao ha quem identificar.
        </p>
      )}

      {logado && (
        <>
          <ol className="mt-4 space-y-5">
            <Passo numero={1} titulo="Gerar um token">
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Entrada
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="meu notebook"
                    aria-label="Nome do token"
                    className="w-44"
                  />
                  <Entrada
                    value={dias}
                    onChange={(e) => setDias(e.target.value)}
                    inputMode="numeric"
                    placeholder="dias (opcional)"
                    aria-label="Dias de validade"
                    className="w-36"
                  />
                  <Botao variante="secundario" disabled={nome.trim().length < 2 || ocupado} carregando={ocupadoEm === "criar"} onClick={criar}>
                    Gerar token
                  </Botao>
                  <span className="text-xs text-tinta-suave">
                    sem prazo, vale ate voce revogar
                  </span>
                </div>
                {erro && (
                  <p className="mt-2 rounded-lg border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">
                    {erro}
                  </p>
                )}
            </Passo>
            <Passo numero={2} titulo="Copiar a configuracao">
              {!recemCriado && (
                <p className="text-sm text-tinta-suave">
                  Ao gerar, o token e o <code>.mcp.json</code> pronto aparecem aqui uma vez so: copie para o seu
                  cliente.
                </p>
              )}
                {recemCriado && (
                  <div className="mt-3 rounded-xl border border-aviso bg-aviso-fundo p-3">
                    <p className="text-sm font-medium text-tinta">
                      Copie agora: este token nao volta a aparecer.
                    </p>
                    <p className="mt-1 text-sm text-tinta">
                      Perdido, o caminho e revogar e gerar outro. Nem o Falange
                      consegue mostrar de novo -- o banco guarda so o hash.
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Entrada
                        readOnly
                        value={recemCriado.token}
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label="Token de conexao"
                        className="min-w-0 flex-1 font-mono"
                      />
                      <Botao tamanho="sm" onClick={() => copiar(recemCriado.token, "token")}>
                        {copiou === "token" ? "copiado" : "copiar token"}
                      </Botao>
                    </div>

                    <p className="mt-3 text-sm font-medium text-tinta">
                      Ou cole isto direto no seu <code>.mcp.json</code>:
                    </p>
                    {/*
                      `whitespace-pre-wrap break-words`, e nao scroll horizontal:
                      o painel mora numa coluna de 20rem, e um token de 56 chars
                      nao cabe. Com scroll, a linha do `Authorization` ficava
                      cortada na borda e a pessoa nao via o que ia copiar.
                    */}
                    <pre className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-aviso bg-superficie p-2 font-mono break-words whitespace-pre-wrap text-xs leading-relaxed text-tinta">
                      {configuracaoMCP(recemCriado.token)}
                    </pre>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Botao
                        tamanho="sm"
                        onClick={() =>
                          copiar(configuracaoMCP(recemCriado.token), "config")
                        }
                      >
                        {copiou === "config" ? "copiado" : "copiar .mcp.json"}
                      </Botao>
                      <Botao
                        tamanho="sm"
                        onClick={() => setRecemCriado(null)}
                      >
                        Ja copiei, fechar
                      </Botao>
                    </div>
                  </div>
                )}
            </Passo>
            <Passo numero={3} titulo="Verificar a conexao">
              <p className="text-sm text-tinta-suave">
                Faca uma chamada pelo seu cliente (por exemplo, &quot;em que projeto estou?&quot;). Quando a conexao
                funciona, o token mostra <strong>ultimo uso: agora</strong>.
              </p>
                {tokens === null && !erroCarga && <Carregando />}

                {erroCarga && (
                  <ErroDeCarga
                    mensagem={`Nao foi possivel carregar os seus tokens: ${erroCarga}`}
                    onTentar={() => {
                      setErroCarga(null);
                      setVersao((v) => v + 1);
                    }}
                  />
                )}

                {tokens?.length === 0 && (
                  <Vazio className="mt-3">
                    Voce ainda nao tem token nenhum. Gere um no passo 1 e cole a
                    configuracao no seu cliente para o Claude trabalhar como voce.
                  </Vazio>
                )}

                {tokens && tokens.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {tokens.map((token) => (
                      <li
                        key={token.id}
                        className="rounded-[10px] border border-linha p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-medium text-tinta">
                            {token.nome}
                          </span>
                          <code className="rounded-md bg-superficie-2 px-2 py-0.5 text-xs text-tinta-suave">
                            flg_{token.prefixo}…
                          </code>
                          {token.ultimo_uso_em === null ? (
                            // Token gerado e nunca usado costuma ser o que a
                            // pessoa perdeu. Dizer isso ajuda a achar o que
                            // revogar.
                            <Etiqueta>ainda nao usado</Etiqueta>
                          ) : (
                            // "agora" e a prova de que a conexao funcionou.
                            <Etiqueta tom={usadosAgora.has(token.id) || usoRecente(token.ultimo_uso_em, agora) ? "sucesso" : "neutro"}>
                              ultimo uso: {usadosAgora.has(token.id) ? "agora" : textoUso(token.ultimo_uso_em, agora)}
                            </Etiqueta>
                          )}
                          {token.expira_em && (
                            <Etiqueta>vence {dataCurta(token.expira_em)}</Etiqueta>
                          )}
                          <Botao
                            tamanho="sm"
                            className="ml-auto"
                            disabled={ocupado}
                            onClick={() => setConfirmando(token.id)}
                          >
                            Revogar
                          </Botao>
                        </div>

                        {confirmando === token.id && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-perigo-fundo p-2 text-sm text-perigo">
                            <span>
                              Revogar &quot;{token.nome}&quot;? A IA conectada por
                              ele para de responder na proxima chamada.
                            </span>
                            <Botao variante="perigo" tamanho="sm" carregando={ocupadoEm === "revogar"} onClick={() => revogar(token.id)}>
                              {ocupadoEm === "revogar" ? "Revogando..." : "Sim, revogar"}
                            </Botao>
                            <Botao
                              tamanho="sm"
                              disabled={ocupado}
                              onClick={() => setConfirmando(null)}
                            >
                              Cancelar
                            </Botao>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
            </Passo>
          </ol>

          <p className="mt-3 text-sm text-tinta-suave">
            O token nasce amarrado ao projeto selecionado no cabecalho, e nao
            da para mover depois. Ele tambem nao amplia nada: vale o que o seu
            papel vale. Desativar ou rebaixar a sua conta revoga todos.
          </p>
        </>
      )}
    </section>
  );
}

/** Um passo numerado do "Conectar sua IA". */
function Passo({ numero, titulo, children }: { numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-tinta/10 text-sm font-semibold text-tinta"
      >
        {numero}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-semibold text-tinta">
          <span className="sr-only">Passo {numero}: </span>
          {titulo}
        </h3>
        <div className="mt-1">{children}</div>
      </div>
    </li>
  );
}

/** Usado ha menos de um minuto: a chamada que acabou de acontecer. */
function usoRecente(iso: string, agora: number): boolean {
  return agora - new Date(iso).getTime() < 60_000;
}

/** "agora", "ha 5 min", "ha 2 h" ou a data. */
function textoUso(iso: string, agora: number): string {
  const minutos = Math.floor((agora - new Date(iso).getTime()) / 60_000);
  if (minutos < 1) return "agora";
  if (minutos < 60) return `ha ${minutos} min`;
  if (minutos < 24 * 60) return `ha ${Math.floor(minutos / 60)} h`;
  return dataCurta(iso);
}
