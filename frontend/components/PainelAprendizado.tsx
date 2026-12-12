"use client";

import { useEffect, useState } from "react";

import {
  definirPreferencia,
  listarPreferencias,
  mensagemDoErro,
  verPerfil,
} from "@/lib/api";
import { useSessao } from "@/components/SessaoProvider";
import type { ClasseCalibrada, Perfil, Preferencia } from "@/types/task";
import { Carregando, ErroDeCarga, Vazio } from "@/components/Estados";

const ESTILO_VEREDITO: Record<ClasseCalibrada["veredito"], string> = {
  coerente: "bg-superficie-2 text-tinta",
  superestimada: "bg-aviso text-tinta",
  subestimada: "bg-aviso text-tinta",
  sem_dados: "bg-superficie-2 text-tinta-suave",
};

type Resultado =
  | { versao: number; tipo: "ok"; perfil: Perfil; preferencias: Preferencia[] }
  | { versao: number; tipo: "erro"; mensagem: string };

/** O que o Falange aprendeu: calibracao, correcoes e preferencias.
 *
 * As inferidas aparecem para confirmar ou descartar. Desativar qualquer uma
 * e sempre um clique: a regra e do time, nao da IA. */
export function PainelAprendizado() {
  const { pode } = useSessao();
  const podeAtivar = pode("ativar_preferencia");
  // Desligar uma regra passa por `criar_preferencia` na API; um leitor
  // nao tem, e via os botoes mesmo assim.
  const podeMexer = pode("criar_preferencia");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let ativo = true;
    Promise.all([verPerfil(), listarPreferencias()])
      .then(([perfil, preferencias]) => {
        if (ativo) setResultado({ versao, tipo: "ok", perfil, preferencias });
      })
      .catch((e: unknown) => {
        if (ativo) setResultado({ versao, tipo: "erro", mensagem: mensagemDoErro(e) });
      });
    return () => {
      ativo = false;
    };
  }, [versao]);

  function alternar(id: number, ativa: boolean) {
    setOcupado(true);
    setErro(null);
    definirPreferencia(id, ativa)
      .then(() => setVersao((v) => v + 1))
      .catch((e: unknown) => setErro(mensagemDoErro(e)))
      .finally(() => setOcupado(false));
  }

  const perfil = resultado?.tipo === "ok" ? resultado.perfil : null;
  const preferencias = resultado?.tipo === "ok" ? resultado.preferencias : [];
  const inferidas = preferencias.filter((p) => p.origem === "inferida" && !p.ativa);
  const ativas = preferencias.filter((p) => p.ativa);
  const classes = Object.entries(perfil?.calibracao?.por_estimativa ?? {}).filter(
    ([, dados]) => dados.n > 0,
  );

  const botao =
    "rounded border border-linha px-2 py-0.5 text-xs text-tinta hover:bg-superficie-2 disabled:opacity-50";

  return (
    <section className="mt-4 rounded border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold text-tinta">O que o Falange aprendeu</h2>
      <p className="mt-1 text-xs text-tinta-suave">
        Sai das escolhas do time, nao de palpite da IA.
      </p>

      {erro && (
        <p className="mt-2 rounded border border-perigo-linha bg-perigo-fundo p-2 text-xs text-perigo">
          {erro}
        </p>
      )}
      {resultado === null && <Carregando />}

      {resultado?.tipo === "erro" && (
        <ErroDeCarga
          mensagem={`Nao foi possivel carregar: ${resultado.mensagem}`}
          onTentar={() => {
            setResultado(null);
            setVersao((v) => v + 1);
          }}
        />
      )}

      <h3 className="mt-3 text-xs font-medium text-tinta">Estimativas</h3>
      {classes.length === 0 ? (
        <p className="mt-1 text-xs text-tinta-suave">
          Ainda sem task concluida com os dois marcos de tempo.
        </p>
      ) : (
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {classes.map(([classe, dados]) => (
            <li
              key={classe}
              className={`rounded px-2 py-0.5 text-xs ${ESTILO_VEREDITO[dados.veredito]}`}
              title={`mediana ${dados.mediana_dias} dias`}
            >
              {classe}: {dados.veredito} (n={dados.n})
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-3 text-xs font-medium text-tinta">Correcoes mais comuns</h3>
      {perfil && perfil.ajustes_comuns.length > 0 ? (
        <ul className="mt-1 space-y-1">
          {perfil.ajustes_comuns.map((frase) => (
            <li key={frase} className="text-xs text-tinta-suave">
              {frase}
            </li>
          ))}
        </ul>
      ) : (
        <Vazio className="mt-1">
          Ninguem corrigiu a IA ainda. Quando alguem mudar a estimativa, a
          prioridade ou o bloco de uma task que ela criou, aparece aqui.
        </Vazio>
      )}

      {inferidas.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-medium text-tinta">
            Padroes aguardando confirmacao
          </h3>
          <ul className="mt-1 space-y-2">
            {inferidas.map((preferencia) => (
              <li
                key={preferencia.id}
                className="rounded border border-aviso bg-aviso-fundo p-2"
              >
                <p className="text-xs text-tinta">{preferencia.descricao}</p>
                <div className="mt-1.5 flex gap-1.5">
                  {podeAtivar && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => alternar(preferencia.id, true)}
                      className="rounded bg-marca px-2 py-0.5 text-xs font-medium text-tinta hover:bg-marca-hover disabled:opacity-50"
                    >
                      Confirmar
                    </button>
                  )}
                  {podeMexer && (
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => alternar(preferencia.id, false)}
                    className={botao}
                  >
                    Descartar
                  </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-3 text-xs font-medium text-tinta">Preferencias ativas</h3>
      {ativas.length === 0 ? (
        <Vazio className="mt-1">
          Nenhuma ainda. Uma preferencia nasce de um padrao do time confirmado
          aqui em cima, e so vale depois que admin ou lead a ativa.
        </Vazio>
      ) : (
        <ul className="mt-1 space-y-1">
          {ativas.map((preferencia) => (
            <li
              key={preferencia.id}
              className="flex items-center gap-2 rounded border border-linha p-2"
            >
              <span className="min-w-0 text-xs text-tinta">
                {preferencia.descricao}
              </span>
              <span className="text-xs text-tinta-suave">{preferencia.origem}</span>
              {podeMexer && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => alternar(preferencia.id, false)}
                  className={`ml-auto shrink-0 ${botao}`}
                >
                  Desativar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
