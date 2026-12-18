"use client";

import { useState } from "react";

import { entrar, mensagemDoErro } from "@/lib/api";
import { useSessao } from "@/components/SessaoProvider";
import { Botao } from "@/components/ui/Botao";
import { Campo, Entrada } from "@/components/ui/Campo";

interface ContaAcesso {
  email: string;
  senha: string;
  papel: string;
}

/**
 * Contas mostradas na tela, lidas de `NEXT_PUBLIC_CONTAS_ACESSO` no
 * `.env.local` (fora do git), no formato `email:senha:papel;...`.
 *
 * Vazio, o painel nao aparece. E atalho de instancia de uma pessoa so: o
 * valor vai para o bundle do navegador, entao NAO defina isto numa
 * instancia que outra pessoa alcanca.
 */
const CONTAS: ContaAcesso[] = (process.env.NEXT_PUBLIC_CONTAS_ACESSO ?? "")
  .split(";")
  .map((item) => item.trim())
  .filter(Boolean)
  .map((item) => {
    const [email = "", senha = "", papel = ""] = item.split(":");
    return { email, senha, papel };
  })
  .filter((c) => c.email && c.senha);

function BotaoCopiar({ valor }: { valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Botao
      tamanho="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(valor);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 1200);
      }}
    >
      {copiado ? "copiado" : "copiar"}
    </Botao>
  );
}

interface LoginProps {
  /**
   * Chamado depois de entrar. Existe porque, no modo sem login, quem
   * pediu a tela de login foi a propria pagina: sem avisar de volta, ela
   * continuaria mostrando o formulario para sempre.
   */
  onEntrou?: () => void;
  /** Modo sem login: volta para a tela sem entrar. Sem isto, quem abriu o
   * login por engano so saia dele entrando ou recarregando a pagina. */
  onCancelar?: () => void;
}

/**
 * Tela de entrada.
 *
 * A senha nunca sai daqui para o estado global nem para o localStorage: vai
 * no corpo do POST e e esquecida. O que volta sao cookies HttpOnly, gravados
 * pelo proxy -- este componente nao ve token nenhum.
 */
export function Login({ onEntrou, onCancelar }: LoginProps = {}) {
  const { recarregar } = useSessao();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function submeter(evento: React.FormEvent) {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await entrar({ email: email.trim(), senha });
      setSenha("");
      onEntrou?.();
      recarregar();
    } catch (e) {
      setErro(mensagemDoErro(e));
      setEnviando(false);
    }
  }

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center gap-6 px-4 py-10">
      {/* O cartao: a faixa da marca no topo, e tudo o que e entrar dentro
          dele, inclusive o erro. */}
      <div
        aria-labelledby="titulo-login"
        className="w-full max-w-sm overflow-hidden rounded-xl border border-linha bg-superficie shadow-sm"
        role="region"
      >
        <div aria-hidden="true" className="faixa-marca h-1 w-full" />
        <div className="p-6">
          <h1 id="titulo-login" className="text-2xl font-semibold text-tinta">
            Falange
          </h1>
          <p className="mt-1 text-sm text-tinta-suave">
            Entre para ver e mexer no quadro do time.
          </p>

          <form onSubmit={submeter} className="mt-6 flex flex-col gap-3">
            <Campo rotulo="Email">
              <Entrada
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
              />
            </Campo>

            <Campo rotulo="Senha">
              <Entrada
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
                autoComplete="current-password"
              />
            </Campo>

            {erro !== null && (
              // O erro diz o que aconteceu e o que fazer.
              <div
                role="alert"
                className="rounded-lg bg-perigo-fundo px-3 py-2 text-sm text-perigo"
              >
                <p className="font-medium">{erro}</p>
                <p className="mt-0.5">
                  Confira o email e a senha. Esqueceu a senha? Um admin troca
                  para voce.
                </p>
              </div>
            )}

            <Botao
              type="submit"
              variante="primario"
              carregando={enviando}
              className="mt-1"
            >
              {enviando ? "Entrando..." : "Entrar"}
            </Botao>
            {onCancelar && (
              <Botao variante="fantasma" tamanho="sm" onClick={onCancelar}>
                voltar sem entrar
              </Botao>
            )}
          </form>

          <p className="mt-6 text-sm text-tinta-suave">
            Nao existe cadastro aberto nem recuperacao de senha: um admin cria a
            conta e entrega a senha. Troque depois em &quot;Trocar senha&quot;,
            no menu da sua conta.
          </p>
        </div>
      </div>

      {CONTAS.length > 0 && (
        <section className="w-full max-w-sm rounded-xl border border-linha bg-superficie-2 p-3">
          <h2 className="text-sm font-medium text-tinta">Contas de acesso</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {CONTAS.map((conta) => (
              <li
                key={conta.email}
                className="rounded-lg bg-superficie p-2 text-sm text-tinta"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{conta.papel || "conta"}</span>
                  <Botao
                    tamanho="sm"
                    onClick={() => {
                      setEmail(conta.email);
                      setSenha(conta.senha);
                    }}
                  >
                    usar
                  </Botao>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <code className="select-all break-all">{conta.email}</code>
                  <BotaoCopiar valor={conta.email} />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <code className="select-all break-all">{conta.senha}</code>
                  <BotaoCopiar valor={conta.senha} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
