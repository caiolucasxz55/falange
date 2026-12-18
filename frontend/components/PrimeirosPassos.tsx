"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useComandos } from "@/components/Comandos";
import { ErroDeCarga } from "@/components/Estados";
import { Check } from "@/components/icones";
import { Botao, classesBotao } from "@/components/ui/Botao";
import { mensagemDoErro, verPrimeirosPassos } from "@/lib/api";
import { projetoLembrado } from "@/lib/projeto";
import type { PrimeirosPassos as Dados } from "@/types/task";

/**
 * Esconder a lista e preferencia deste navegador, por projeto (como o
 * projeto escolhido, lib/projeto.ts): protegido, porque ler ou gravar pode
 * estourar em aba anonima. Escondida, ela segue em /ajuda.
 */
const chave = () => `falange_passos_escondidos:${projetoLembrado() ?? "padrao"}`;

export function passosEscondidos(): boolean {
  try {
    return window.localStorage.getItem(chave()) === "1";
  } catch {
    return false;
  }
}

export function esconderPassos(escondidos: boolean): void {
  try {
    window.localStorage.setItem(chave(), escondidos ? "1" : "0");
  } catch {
    // Sem onde guardar: vale ate recarregar.
  }
}

type Resultado = { tipo: "ok"; dados: Dados } | { tipo: "erro"; mensagem: string };

interface PrimeirosPassosProps {
  /** No board: o botao de esconder. Na Ajuda a lista fica sempre. */
  onEsconder?: () => void;
  /** Muda quando algo muda (nova task, marco): o feito acompanha. */
  versao?: number;
}

/**
 * Os quatro passos de um projeto novo, com o feito de cada um. O feito vem
 * dos dados (GET /primeiros-passos); o texto e a acao, do papel de quem le:
 * o leitor nao recebe "crie uma task".
 */
export function PrimeirosPassos({ onEsconder, versao = 0 }: PrimeirosPassosProps) {
  const { abrirGaveta } = useComandos();
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    verPrimeirosPassos()
      .then((dados) => vivo && setResultado({ tipo: "ok", dados }))
      .catch((e: unknown) => vivo && setResultado({ tipo: "erro", mensagem: mensagemDoErro(e) }));
    return () => {
      vivo = false;
    };
  }, [versao, tentativa]);

  if (resultado === null) return <p className="text-sm text-tinta-suave">Carregando os primeiros passos...</p>;
  if (resultado.tipo === "erro") {
    return (
      <ErroDeCarga
        mensagem={`Nao foi possivel carregar os primeiros passos: ${resultado.mensagem}`}
        onTentar={() => setTentativa((t) => t + 1)}
      />
    );
  }

  const { passos, feitos, total } = resultado.dados;

  return (
    <section aria-labelledby="titulo-passos" className="max-w-2xl rounded-xl border border-linha bg-superficie p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-passos" className="text-xl font-semibold text-tinta">
          Primeiros passos
        </h2>
        <span className="text-sm text-tinta-suave">
          {feitos} de {total} feitos
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Primeiros passos feitos"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={feitos}
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-linha"
      >
        <div className="h-full rounded-full bg-sucesso" style={{ width: `${(feitos / total) * 100}%` }} />
      </div>

      <ol className="mt-4 space-y-3">
        {passos.map((passo, i) => (
          <li key={passo.id} className="flex items-start gap-3">
            <span
              aria-hidden
              className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-sm font-medium ${
                passo.feito ? "border-sucesso bg-sucesso text-sobre-sucesso" : "border-linha-campo text-tinta-suave"
              }`}
            >
              {passo.feito ? <Check tamanho={14} strokeWidth={3} /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-base font-medium ${passo.feito ? "text-tinta-suave" : "text-tinta"}`}>
                <span className="sr-only">{passo.feito ? "Feito: " : "A fazer: "}</span>
                {passo.titulo}
              </p>
              <p className="mt-0.5 text-sm text-tinta-suave">{passo.texto}</p>
            </div>
            {passo.acao &&
              (passo.acao.destino === "nova-task" ? (
                // Secundario: o unico botao preenchido da tela e o Nova task do topo.
                <Botao variante="secundario" tamanho="sm" onClick={() => abrirGaveta("nova-task")}>
                  {passo.acao.rotulo}
                </Botao>
              ) : (
                <Link href={passo.acao.destino} className={classesBotao("secundario", "sm")}>
                  {passo.acao.rotulo}
                </Link>
              ))}
          </li>
        ))}
      </ol>

      {onEsconder && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-linha pt-3">
          <p className="text-sm text-tinta-suave">A lista continua em Ajuda, na barra lateral.</p>
          <Botao variante="fantasma" tamanho="sm" onClick={onEsconder}>
            Esconder a lista
          </Botao>
        </div>
      )}
    </section>
  );
}
