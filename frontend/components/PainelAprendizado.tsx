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
import { Carregando, ErroDeCarga } from "@/components/Estados";
import { Vazio } from "@/components/ui/Vazio";
import { Botao } from "@/components/ui/Botao";
import { Etiqueta, type TomEtiqueta } from "@/components/ui/Etiqueta";
import { DicaTermo } from "@/components/DicaTermo";

// Fora da faixa e o que pede atencao: so ele leva cor.
const TOM_VEREDITO: Record<ClasseCalibrada["veredito"], TomEtiqueta> = {
  coerente: "neutro",
  superestimada: "aviso",
  subestimada: "aviso",
  sem_dados: "neutro",
};

/**
 * O veredito da calibracao dito como frase, para quem nao sabe o que e
 * "superestimada (n=5)": o que a classe valeu aqui, com a conta.
 */
export function fraseCalibracao(classe: string, dados: ClasseCalibrada): string {
  const mediana =
    dados.mediana_dias === null
      ? ""
      : `mediana de ${dados.mediana_dias.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} dia${dados.mediana_dias === 1 ? "" : "s"}, `;
  const conta = `${mediana}n=${dados.n}`;
  switch (dados.veredito) {
    case "coerente":
      return `As tasks ${classe} levam o que a estimativa promete (${conta}).`;
    case "superestimada":
      return `As tasks ${classe} levam menos do que o previsto aqui (${conta}): a proxima talvez seja uma classe menor.`;
    case "subestimada":
      return `As tasks ${classe} levam mais do que o previsto aqui (${conta}): a proxima talvez seja uma classe maior.`;
    default:
      return `As tasks ${classe} ainda tem pouca amostra para dizer (${conta}).`;
  }
}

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

  return (
    <section className="mt-4 rounded-xl border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold text-tinta">O que o Falange aprendeu</h2>
      <p className="mt-1 text-sm text-tinta-suave">
        Sai das escolhas do time, nao de palpite da IA.
      </p>

      {erro && (
        <p className="mt-2 rounded-lg border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">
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

      <div className="mt-4 flex items-center gap-1.5">
        {/* O ? fica ao lado do titulo, fora dele: dentro, o botao entraria no nome da secao. */}
        <h3 className="text-sm font-semibold text-tinta">Estimativas: a calibracao</h3>
        <DicaTermo termo="calibracao" />
      </div>
      {classes.length === 0 ? (
        <p className="mt-1 text-sm text-tinta-suave">
          Ainda sem task concluida com os dois marcos de tempo.
        </p>
      ) : (
        <ul className="mt-1 space-y-1.5">
          {classes.map(([classe, dados]) => (
            <li key={classe} className="flex items-start gap-2 text-sm text-tinta">
              <Etiqueta tom={TOM_VEREDITO[dados.veredito]} className="mt-0.5 shrink-0">
                {dados.veredito.replace("_", " ")}
              </Etiqueta>
              <span>{fraseCalibracao(classe, dados)}</span>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 text-sm font-semibold text-tinta">Correcoes mais comuns</h3>
      {perfil && perfil.ajustes_comuns.length > 0 ? (
        <ul className="mt-1 space-y-1">
          {perfil.ajustes_comuns.map((frase) => (
            <li key={frase} className="text-sm text-tinta-suave">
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
          <h3 className="mt-4 text-sm font-semibold text-tinta">
            Padroes aguardando confirmacao
          </h3>
          <ul className="mt-1 space-y-2">
            {inferidas.map((preferencia) => (
              <li
                key={preferencia.id}
                className="rounded-[10px] border border-aviso bg-aviso-fundo p-3"
              >
                <p className="text-sm text-tinta">{preferencia.descricao}</p>
                <div className="mt-2 flex gap-1.5">
                  {podeAtivar && (
                    <Botao variante="primario" tamanho="sm" disabled={ocupado} onClick={() => alternar(preferencia.id, true)}>
                      Confirmar
                    </Botao>
                  )}
                  {podeMexer && (
                    <Botao tamanho="sm" disabled={ocupado} onClick={() => alternar(preferencia.id, false)}>
                      Descartar
                    </Botao>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-4 flex items-center gap-1.5">
        <h3 className="text-sm font-semibold text-tinta">Preferencias ativas</h3>
        <DicaTermo termo="preferencia" />
      </div>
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
              className="flex items-center gap-2 rounded-[10px] border border-linha p-2 pl-3"
            >
              <span className="min-w-0 text-sm text-tinta">
                {preferencia.descricao}
              </span>
              <span className="text-xs text-tinta-suave">{preferencia.origem}</span>
              {podeMexer && (
                <Botao tamanho="sm" className="ml-auto" disabled={ocupado} onClick={() => alternar(preferencia.id, false)}>
                  Desativar
                </Botao>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
