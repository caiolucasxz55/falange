"use client";

import { useState } from "react";

import { entrar, mensagemDoErro } from "@/lib/api";
import { useSessao } from "@/components/SessaoProvider";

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
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(valor);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 1200);
      }}
      className="rounded border border-linha px-1.5 py-0.5 text-xs text-tinta hover:bg-superficie-2"
    >
      {copiado ? "copiado" : "copiar"}
    </button>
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
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-4">
      {/* Faixa da marca, acima do nome. */}
      <div aria-hidden="true" className="faixa-marca mb-3 h-1 w-full" />
      <h1 className="text-2xl font-semibold text-tinta">Falange</h1>
      <p className="mt-1 text-sm text-tinta-suave">
        Entre para ver e mexer no quadro do time.
      </p>

      <form onSubmit={submeter} className="mt-6 flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-tinta">Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="username"
            className="rounded border border-linha-campo px-3 py-2 text-sm text-tinta
                       focus:border-marca-forte focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-tinta">Senha</span>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            required
            autoComplete="current-password"
            className="rounded border border-linha-campo px-3 py-2 text-sm text-tinta
                       focus:border-marca-forte focus:outline-none"
          />
        </label>

        {erro !== null && (
          <p role="alert" className="text-sm text-perigo">
            {erro}
          </p>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="mt-1 rounded bg-marca px-3 py-2 text-sm font-medium text-tinta
                     hover:bg-marca-hover disabled:opacity-50"
        >
          {enviando ? "Entrando..." : "Entrar"}
        </button>
        {onCancelar && (
          <button
            type="button"
            onClick={onCancelar}
            className="text-xs text-tinta-suave underline hover:text-tinta"
          >
            voltar sem entrar
          </button>
        )}
      </form>

      {CONTAS.length > 0 && (
        <section className="mt-6 rounded border border-linha bg-superficie-2 p-3">
          <h2 className="text-sm font-medium text-tinta">Contas de acesso</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {CONTAS.map((conta) => (
              <li key={conta.email} className="rounded bg-superficie p-2 text-xs text-tinta">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{conta.papel || "conta"}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(conta.email);
                      setSenha(conta.senha);
                    }}
                    className="rounded bg-marca px-2 py-0.5 text-xs font-medium text-tinta hover:bg-marca-hover"
                  >
                    usar
                  </button>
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

      <p className="mt-6 text-xs text-tinta-suave">
        Nao existe cadastro aberto nem recuperacao de senha: um admin cria a
        conta e entrega a senha. Troque depois em &quot;Minha conta&quot;.
      </p>
    </main>
  );
}
