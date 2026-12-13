"use client";

import { useEffect, useState } from "react";

import {
  criarUsuario,
  cortarSessoes,
  editarUsuario,
  listarUsuarios,
  mensagemDoErro,
} from "@/lib/api";
import { useSessao } from "@/components/SessaoProvider";
import type { Papel, Usuario } from "@/types/task";
import { Carregando, ErroDeCarga } from "@/components/Estados";
import { Botao } from "@/components/ui/Botao";
import { Entrada, Escolha } from "@/components/ui/Campo";
import { Etiqueta } from "@/components/ui/Etiqueta";

/** Papeis que um admin pode atribuir. `ia` fica fora: e conta de servico. */
const PAPEIS: Papel[] = ["admin", "lead", "dev", "leitor"];

type Resultado =
  | { tipo: "ok"; usuarios: Usuario[] }
  | { tipo: "erro"; mensagem: string };

/**
 * Gestao de usuarios. So aparece para quem tem `gerir_usuarios`.
 *
 * Nao oferece apagar: a API nao tem DELETE de usuario de proposito, porque
 * apagar deixaria as tasks e decisoes da pessoa sem autor. Desativar corta o
 * acesso na hora e preserva o historico.
 */
export function PainelUsuarios() {
  const { pode, eu } = useSessao();
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [versao, setVersao] = useState(0);
  // Aberto de inicio: na rota /time ele e o assunto da pagina. Fechado fazia
  // sentido quando dividia a barra lateral com outros seis paineis.
  const [aberto, setAberto] = useState(true);

  const podeGerir = pode("gerir_usuarios");

  useEffect(() => {
    if (!podeGerir || !aberto) return;
    let ativo = true;
    listarUsuarios()
      .then((usuarios) => ativo && setResultado({ tipo: "ok", usuarios }))
      .catch(
        (e) =>
          ativo && setResultado({ tipo: "erro", mensagem: mensagemDoErro(e) }),
      );
    return () => {
      ativo = false;
    };
  }, [podeGerir, aberto, versao]);

  // Na rota /time este e o assunto da pagina: quem nao gere ve por que o
  // painel esta vazio, em vez de meia grade sem explicacao.
  if (!podeGerir) {
    return (
      <section className="mb-4 rounded-xl border border-linha p-4">
        <h2 className="text-lg font-semibold text-tinta">Time</h2>
        <p className="mt-1 text-sm text-tinta-suave">
          Cadastrar pessoas e mudar papel e do admin. Aqui ao lado voce conecta
          o seu Claude ao Falange.
        </p>
      </section>
    );
  }

  const recarregar = () => setVersao((v) => v + 1);

  return (
    <section className="mb-4 rounded-xl border border-linha p-4">
      {/* O titulo fora do botao: titulo dentro de botao some da lista de
          titulos do leitor de tela. */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-tinta">Time</h2>
        <Botao variante="fantasma" tamanho="sm" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
          {aberto ? "fechar" : "abrir"}
        </Botao>
      </div>

      {aberto && (
        <>
          {resultado === null && <Carregando />}

          {resultado?.tipo === "erro" && (
            <ErroDeCarga
              mensagem={`Nao foi possivel carregar o time: ${resultado.mensagem}`}
              onTentar={() => {
                setResultado(null);
                recarregar();
              }}
            />
          )}

          {resultado?.tipo === "ok" && (
            <ul className="mt-3 flex flex-col gap-2">
              {resultado.usuarios.map((usuario) => (
                <Linha
                  key={usuario.id}
                  usuario={usuario}
                  souEu={usuario.id === eu?.usuario?.id}
                  onMudou={recarregar}
                />
              ))}
            </ul>
          )}

          <Novo onCriado={recarregar} />
        </>
      )}
    </section>
  );
}

function Linha({
  usuario,
  souEu,
  onMudou,
}: {
  usuario: Usuario;
  souEu: boolean;
  onMudou: () => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  // A conta de servico nao se edita pela API; mostrar os controles seria
  // prometer o que vai dar 403.
  const eServico = usuario.papel === "ia";

  async function aplicar(acao: () => Promise<unknown>) {
    setErro(null);
    try {
      await acao();
      onMudou();
    } catch (e) {
      setErro(mensagemDoErro(e));
    }
  }

  return (
    <li className="rounded-[10px] border border-linha bg-superficie-2 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-medium text-tinta">{usuario.nome}</span>
          {souEu && <span className="ml-1 text-xs text-tinta-suave">(voce)</span>}
          <span className="ml-2 text-xs text-tinta-suave">{usuario.email}</span>
          {!usuario.ativo && <Etiqueta className="ml-2">inativo</Etiqueta>}
        </div>

        {eServico ? (
          <span className="text-xs text-tinta-suave">conta de servico do MCP</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1">
            <Escolha
              value={usuario.papel}
              aria-label={`Papel de ${usuario.nome}`}
              onChange={(e) =>
                aplicar(() =>
                  editarUsuario(usuario.id, { papel: e.target.value as Papel }),
                )
              }
            >
              {PAPEIS.map((papel) => (
                <option key={papel} value={papel}>
                  {papel}
                </option>
              ))}
            </Escolha>

            <Botao
              variante="fantasma"
              tamanho="sm"
              onClick={() =>
                aplicar(() => editarUsuario(usuario.id, { ativo: !usuario.ativo }))
              }
            >
              {usuario.ativo ? "desativar" : "reativar"}
            </Botao>

            <Botao
              variante="fantasma"
              tamanho="sm"
              onClick={() => aplicar(() => cortarSessoes(usuario.id))}
              title="Derruba as sessoes abertas sem mexer na conta"
            >
              cortar sessoes
            </Botao>
          </div>
        )}
      </div>

      {erro !== null && (
        <p role="alert" className="mt-2 rounded-lg bg-perigo-fundo px-2 py-1 text-sm text-perigo">
          {erro}
        </p>
      )}
    </li>
  );
}

function Novo({ onCriado }: { onCriado: () => void }) {
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [papel, setPapel] = useState<Papel>("dev");
  const [erro, setErro] = useState<string | null>(null);

  async function submeter(evento: React.FormEvent) {
    evento.preventDefault();
    setErro(null);
    try {
      await criarUsuario({ email: email.trim(), nome: nome.trim(), senha, papel });
      setEmail("");
      setNome("");
      setSenha("");
      onCriado();
    } catch (e) {
      setErro(mensagemDoErro(e));
    }
  }

  return (
    <form onSubmit={submeter} className="mt-3 border-t border-linha pt-3">
      <p className="mb-2 text-sm text-tinta-suave">
        Nova conta. Nao ha convite por email: entregue a senha a pessoa e peca
        que ela troque.
      </p>
      <div className="flex flex-col gap-2">
        <Entrada
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="nome"
          aria-label="nome"
          required
          minLength={2}
        />
        <Entrada
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="email"
          aria-label="email"
          required
        />
        <Entrada
          type="password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          placeholder="senha inicial (10+ caracteres)"
          aria-label="senha inicial (10+ caracteres)"
          required
          minLength={10}
          autoComplete="new-password"
        />
        <div className="flex items-center gap-2">
          <Escolha value={papel} onChange={(e) => setPapel(e.target.value as Papel)} aria-label="Papel da conta nova">
            {PAPEIS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Escolha>
          <Botao type="submit" variante="primario">
            Criar
          </Botao>
        </div>
      </div>
      {erro !== null && (
        <p role="alert" className="mt-2 rounded-lg bg-perigo-fundo px-2 py-1 text-sm text-perigo">
          {erro}
        </p>
      )}
    </form>
  );
}
