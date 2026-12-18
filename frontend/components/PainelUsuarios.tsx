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
import { type ItemMenu, Menu } from "@/components/ui/Menu";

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
  // Aberto de inicio: na rota /time ele e o assunto da pagina.
  const [aberto, setAberto] = useState(true);
  // "Convidar" e a acao principal da pagina: abre o formulario da conta nova.
  const [convidando, setConvidando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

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

  // O erro diz de quem e de que acao: um aviso solto em cima de N pessoas
  // nao diria qual linha falhou.
  async function aplicar(oQue: string, acao: () => Promise<unknown>) {
    setErro(null);
    try {
      await acao();
      recarregar();
    } catch (e) {
      setErro(`Nao foi possivel ${oQue}: ${mensagemDoErro(e)}`);
    }
  }

  // O foco segue quem convida: abrir leva ao primeiro campo (o autoFocus do
  // formulario), fechar devolve ao Convidar, e nao ao <body>.
  function fecharConvite() {
    setConvidando(false);
    window.setTimeout(() => document.getElementById("botao-convidar")?.focus(), 0);
  }

  return (
    <section className="mb-4 rounded-xl border border-linha p-4">
      {/* O titulo fora do botao: titulo dentro de botao some da lista de
          titulos do leitor de tela. */}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-tinta">Time</h2>
        <Botao variante="fantasma" tamanho="sm" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
          {aberto ? "fechar" : "abrir"}
        </Botao>
        {/* O unico botao preenchido da pagina. Com o formulario aberto, quem
            assume e o "Criar conta" dele. */}
        {aberto && !convidando && (
          <Botao id="botao-convidar" variante="primario" className="ml-auto" onClick={() => setConvidando(true)}>
            Convidar
          </Botao>
        )}
      </div>

      {aberto && (
        <>
          {convidando && (
            <Novo
              onCriado={() => {
                fecharConvite();
                recarregar();
              }}
              onCancelar={fecharConvite}
            />
          )}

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

          {erro !== null && (
            <p role="alert" className="mt-3 rounded-lg bg-perigo-fundo px-2 py-1 text-sm text-perigo">
              {erro}
            </p>
          )}

          {resultado?.tipo === "ok" && (
            <table className="mt-3 w-full text-left text-sm">
              <thead className="text-tinta-suave">
                <tr className="border-b border-linha">
                  <th scope="col" className="py-2 pr-2 font-medium">Pessoa</th>
                  <th scope="col" className="py-2 pr-2 font-medium">Papel</th>
                  <th scope="col" className="hidden py-2 pr-2 font-medium sm:table-cell">Situacao</th>
                  <th scope="col" className="py-2 text-right font-medium">
                    <span className="sr-only">Acoes</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {resultado.usuarios.map((usuario) => (
                  <Linha
                    key={usuario.id}
                    usuario={usuario}
                    souEu={usuario.id === eu?.usuario?.id}
                    aplicar={aplicar}
                  />
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}

function Linha({
  usuario,
  souEu,
  aplicar,
}: {
  usuario: Usuario;
  souEu: boolean;
  aplicar: (oQue: string, acao: () => Promise<unknown>) => void;
}) {
  // A conta de servico nao se edita pela API; um menu seria prometer o que
  // vai dar 403.
  const eServico = usuario.papel === "ia";

  const itens: ItemMenu[] = eServico
    ? []
    : [
        ...PAPEIS.filter((p) => p !== usuario.papel).map((papel) => ({
          rotulo: `Tornar ${papel}`,
          onEscolher: () => aplicar(`tornar ${usuario.nome} ${papel}`, () => editarUsuario(usuario.id, { papel })),
        })),
        {
          rotulo: usuario.ativo ? "Desativar" : "Reativar",
          perigo: usuario.ativo,
          onEscolher: () =>
            aplicar(`${usuario.ativo ? "desativar" : "reativar"} ${usuario.nome}`, () =>
              editarUsuario(usuario.id, { ativo: !usuario.ativo }),
            ),
        },
        // Derruba as sessoes abertas sem mexer na conta.
        {
          rotulo: "Cortar sessoes",
          onEscolher: () => aplicar(`cortar as sessoes de ${usuario.nome}`, () => cortarSessoes(usuario.id)),
        },
      ];

  return (
    <tr className="border-b border-linha last:border-b-0">
      <td className="py-2 pr-2 align-top">
        <span className="font-medium text-tinta">{usuario.nome}</span>
        {souEu && <span className="ml-1 text-xs text-tinta-suave">(voce)</span>}
        {/* No celular a coluna Situacao some: o inativo vem junto do nome. */}
        {!usuario.ativo && (
          <Etiqueta tom="aviso" className="ml-1 sm:hidden">
            inativo
          </Etiqueta>
        )}
        <span className="block text-xs text-tinta-suave">{usuario.email}</span>
      </td>
      <td className="py-2 pr-2 align-top">
        <Etiqueta>{eServico ? "IA" : usuario.papel}</Etiqueta>
      </td>
      <td className="hidden py-2 pr-2 align-top sm:table-cell">
        {eServico ? (
          <span className="text-xs text-tinta-suave">conta de servico do MCP</span>
        ) : usuario.ativo ? (
          <span className="text-tinta-suave">ativo</span>
        ) : (
          <Etiqueta tom="aviso">inativo</Etiqueta>
        )}
      </td>
      <td className="py-1 text-right align-top">
        {itens.length > 0 && <Menu rotulo={`Acoes de ${usuario.nome}`} itens={itens} alinharDireita />}
      </td>
    </tr>
  );
}

function Novo({ onCriado, onCancelar }: { onCriado: () => void; onCancelar: () => void }) {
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
    <form onSubmit={submeter} className="mt-3 rounded-[10px] border border-linha bg-superficie-2 p-3">
      <p className="mb-2 text-sm text-tinta-suave">
        Nova conta. Nao ha convite por email: entregue a senha a pessoa e peca
        que ela troque.
      </p>
      <div className="flex flex-col gap-2">
        <Entrada
          autoFocus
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
            Criar conta
          </Botao>
          <Botao variante="fantasma" onClick={onCancelar}>
            Cancelar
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
