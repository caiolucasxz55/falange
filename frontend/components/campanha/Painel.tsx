"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { COR_REGIAO, EXPLICA_ESTADO, NOME_REGIAO, ROTULO_ESTADO } from "@/components/campanha/estilos";
import { DesenhoHex } from "@/components/campanha/Hexagonos";
import { Vazio } from "@/components/ui/Vazio";
import { Check } from "@/components/icones";
import { BotaoIcone } from "@/components/ui/BotaoIcone";
import { type Campanha, ESTADOS_HEXAGONO, type TaskDaCampanha } from "@/types/campanha";
import type { VereditoMarco } from "@/types/task";

/** Titulo de bloco do painel: Geist Mono, caixa alta, como as regioes. */
function Titulo({ children }: { children: string }) {
  return <h3 className="font-mono text-sm font-semibold tracking-widest text-tinta-suave uppercase">{children}</h3>;
}

/** Os cinco estados, cada um com o desenho e o nome escrito. */
export function Legenda() {
  return (
    <section aria-labelledby="legenda-titulo">
      <h3 id="legenda-titulo" className="font-mono text-sm font-semibold tracking-widest text-tinta-suave uppercase">
        Legenda
      </h3>
      <ul className="mt-2 space-y-1.5">
        {ESTADOS_HEXAGONO.map((estado) => (
          <li key={estado} className="flex items-center gap-2 text-xs">
            <svg viewBox="-15 -15 30 30" width="22" height="22" aria-hidden focusable="false" className="shrink-0">
              <DesenhoHex x={0} y={0} estado={estado} bloco="backend" raio={13} />
            </svg>
            <span className="text-tinta">{ROTULO_ESTADO[estado]}</span>
            <span className="text-tinta-suave">{EXPLICA_ESTADO[estado]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Barra por regiao: conquistado cheio, sem prova hachurado ao lado. */
export function BarrasRegiao({ campanha }: { campanha: Campanha }) {
  return (
    <section>
      <Titulo>Por regiao</Titulo>
      <ul className="mt-2 space-y-2.5">
        {campanha.regioes.map((r) => (
          <li key={r.bloco}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className={`font-mono font-semibold tracking-widest uppercase ${COR_REGIAO[r.bloco].nome}`}>
                {NOME_REGIAO[r.bloco]}
              </span>
              <span className="text-tinta-suave">
                {r.total === 0 ? "sem task" : `${r.pct_conquistado}%${r.pct_sem_prova > 0 ? ` + ${r.pct_sem_prova}% sem prova` : ""}`}
              </span>
            </div>
            <div
              className="mt-1 flex h-2 overflow-hidden rounded-sm bg-linha"
              role="img"
              // Regiao sem task nao tem porcentagem: "0% conquistado" seria
              // narrar uma frente que nem existe nesta campanha.
              aria-label={
                r.total === 0
                  ? `${NOME_REGIAO[r.bloco]}: sem task`
                  : `${NOME_REGIAO[r.bloco]}: ${r.pct_conquistado}% conquistado, ${r.pct_sem_prova}% sem prova`
              }
            >
              <span className={COR_REGIAO[r.bloco].barra} style={{ width: `${r.pct_conquistado}%` }} />
              <span
                className={`barra-sem-prova ${COR_REGIAO[r.bloco].barra}`}
                style={{ width: `${r.pct_sem_prova}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const ESTILO_VEREDITO: Record<VereditoMarco, string> = {
  no_prazo: "bg-fundo text-sucesso",
  em_risco: "bg-fundo text-brasa-4",
  atrasado: "bg-fundo text-brasa-1",
  sem_data: "bg-fundo text-tinta-suave",
  concluido: "bg-fundo text-tinta-suave",
};

const ROTULO_VEREDITO: Record<VereditoMarco, string> = {
  no_prazo: "no prazo",
  em_risco: "em risco",
  atrasado: "atrasado",
  sem_data: "sem data",
  concluido: "concluido",
};

/** A previsao do marco (fase G1), a mesma conta da tela de evolucao. */
export function PrevisaoDoMarco({ campanha }: { campanha: Campanha }) {
  if (!campanha.marco) return null;
  const { previsao } = campanha.marco;
  return (
    <section>
      <Titulo>Previsao do marco</Titulo>
      <p className="mt-2 text-sm text-tinta">
        <span className={`mr-1.5 rounded border border-linha px-1.5 py-0.5 font-medium ${ESTILO_VEREDITO[previsao.veredito]}`}>
          {ROTULO_VEREDITO[previsao.veredito]}
        </span>
        {previsao.motivo}
      </p>
    </section>
  );
}

/** Em combate ha mais de `dias_parada` dias, de todas as regioes. */
export function FrentesParadas({ campanha }: { campanha: Campanha }) {
  const paradas = campanha.regioes
    .flatMap((r) => r.frentes_paradas.map((f) => ({ ...f, bloco: r.bloco })))
    .sort((a, b) => b.dias - a.dias);
  return (
    <section>
      <Titulo>Frentes paradas</Titulo>
      {paradas.length === 0 ? (
        <Vazio>Nenhuma task em combate ha mais de {campanha.dias_parada} dias.</Vazio>
      ) : (
        <ul className="mt-2 space-y-1 text-sm">
          {paradas.map((f) => (
            <li key={f.task_id} className="text-tinta">
              <span className="text-tinta-suave">#{f.task_id}</span> {f.titulo}
              <span className="text-tinta-suave"> - mais de {f.dias} dias em combate</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** As que mais travam outras, de todas as regioes. */
export function QueMaisTravam({ campanha }: { campanha: Campanha }) {
  const lista = campanha.regioes
    .flatMap((r) => r.mais_travam)
    .sort((a, b) => b.travando.length - a.travando.length || a.task_id - b.task_id)
    .slice(0, 5);
  return (
    <section>
      <Titulo>Fortalezas que mais travam</Titulo>
      {lista.length === 0 ? (
        <Vazio>Nenhuma task travando outra.</Vazio>
      ) : (
        <ul className="mt-2 space-y-1 text-sm">
          {lista.map((t) => (
            <li key={t.task_id} className="text-tinta">
              <span className="text-tinta-suave">#{t.task_id}</span> {t.titulo}
              <span className="text-tinta-suave"> - trava {t.travando.map((i) => `#${i}`).join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** O resumo da task clicada: titulo, criterios e o caminho ate o card. */
export function ResumoTask({
  task,
  rolar,
  onFechar,
}: {
  task: TaskDaCampanha;
  /** Rolar ate o resumo (escolha pelo teclado). Pelo mouse, so o foco. */
  rolar: boolean;
  onFechar: () => void;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);
  // O foco vai para o resumo: quem escolheu pelo teclado ouve o que abriu.
  // `rolar` fica de fora das dependencias de proposito: e a forma da
  // escolha que abriu ESTE resumo, nao motivo para focar de novo.
  useEffect(() => titulo.current?.focus({ preventScroll: !rolar }), [task.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="rounded border border-linha bg-superficie p-3" aria-labelledby="resumo-titulo">
      <div className="flex items-start justify-between gap-2">
        <h3 id="resumo-titulo" ref={titulo} tabIndex={-1} className="text-sm font-semibold text-tinta">
          <span className="mr-1 text-tinta-suave">#{task.id}</span>
          {task.titulo}
        </h3>
        <BotaoIcone rotulo="Fechar resumo" onClick={onFechar} className="-mt-2 -mr-2">
          <span aria-hidden className="text-lg leading-none">
            &times;
          </span>
        </BotaoIcone>
      </div>
      <p className="mt-1 text-xs text-tinta-suave">
        {NOME_REGIAO[task.bloco]} - {task.estimativa} - {ROTULO_ESTADO[task.estado]}
      </p>
      {task.criterios.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {task.criterios.map((c, i) => (
            <li key={i} className="flex items-start gap-1.5 text-sm text-tinta">
              <span className={`mt-0.5 shrink-0 ${c.provado ? "text-sucesso" : "text-tinta-suave"}`} aria-hidden>
                {c.provado ? <Check tamanho={12} /> : "-"}
              </span>
              <span>
                <span className="sr-only">{c.provado ? "provado: " : "sem prova: "}</span>
                {c.texto}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Vazio>Sem criterio escrito.</Vazio>
      )}
      <Link href={`/#task-${task.id}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-tinta underline hover:no-underline sm:min-h-[38px]">
        Ver o card no board
      </Link>
    </section>
  );
}
