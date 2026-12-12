"use client";

import type { CSSProperties, KeyboardEvent } from "react";

import { caixa, cantos, centro, RAIO } from "@/components/campanha/geometria";
import { COR_REGIAO, NOME_REGIAO, ROTULO_ESTADO } from "@/components/campanha/estilos";
import type { EstadoHexagono, Regiao, TaskDaCampanha } from "@/types/campanha";
import type { Bloco } from "@/types/task";

/**
 * Padroes de preenchimento, uma vez por pagina: um <pattern> e achado pelo
 * id em qualquer SVG do documento. As cores vem dos tokens (classes), entao
 * seguem o modo war room do lugar onde isto esta.
 */
export function PadroesHex() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <defs>
        {/* Fortaleza: a mesma pedra listrada do card bloqueado. */}
        <pattern id="padrao-pedra" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" className="fill-pedra" />
          <rect width="3" height="6" className="fill-superficie" />
        </pattern>
        {/* Sem prova: hachura escura por cima da cor da regiao. */}
        <pattern id="padrao-hachura" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="2" height="5" className="fill-fundo" />
        </pattern>
      </defs>
    </svg>
  );
}

interface DesenhoProps {
  x: number;
  y: number;
  estado: EstadoHexagono;
  bloco: Bloco;
  raio?: number;
  /** Classe extra no grupo (destaque, animacao de conquista). */
  className?: string;
  style?: CSSProperties;
}

/** Um hexagono no estado pedido. Cada estado tem desenho proprio. */
export function DesenhoHex({ x, y, estado, bloco, raio = RAIO, className = "", style }: DesenhoProps) {
  const cor = COR_REGIAO[bloco];
  const pontos = cantos(x, y, raio - 1);
  return (
    <g className={className} style={style}>
      {estado === "livre" && (
        <polygon points={pontos} className={`fill-fundo ${cor.contornoFraco}`} strokeWidth={1.5} />
      )}
      {estado === "em_combate" && (
        <polygon points={pontos} className={`hex-pulsa fill-fundo ${cor.contorno}`} strokeWidth={2.5} />
      )}
      {estado === "fortaleza" && (
        <>
          <polygon points={pontos} fill="url(#padrao-pedra)" className="stroke-pedra-forte" strokeWidth={1.5} />
          {/* Cadeado: corpo e argola, proporcionais ao raio. */}
          <rect
            x={x - raio * 0.3}
            y={y - raio * 0.05}
            width={raio * 0.6}
            height={raio * 0.45}
            rx={raio * 0.08}
            className="fill-tinta"
          />
          <path
            d={`M ${x - raio * 0.18} ${y - raio * 0.05} v ${-raio * 0.15} a ${raio * 0.18} ${raio * 0.18} 0 0 1 ${raio * 0.36} 0 v ${raio * 0.15}`}
            className="fill-none stroke-tinta"
            strokeWidth={raio * 0.09}
          />
        </>
      )}
      {(estado === "conquistado" || estado === "sem_prova") && (
        <polygon points={pontos} className={`${cor.preenche} stroke-fundo`} strokeWidth={1} />
      )}
      {estado === "sem_prova" && <polygon points={pontos} fill="url(#padrao-hachura)" />}
    </g>
  );
}

interface MapaProps {
  regiao: Regiao;
  tasks: Map<number, TaskDaCampanha>;
  selecionada: number | null;
  /** `teclado`: veio de Enter/Espaco, nao de clique. */
  onSelecionar: (taskId: number, teclado: boolean) => void;
  /**
   * Conquistadas desde a ultima visita: task -> ordem em que acende. A ordem
   * vale para o mapa inteiro, e nao por regiao, para a sequencia correr de
   * uma regiao para a outra.
   */
  acesas?: Map<number, number>;
}

/** Entre uma conquista e a seguinte; e entre as casas de uma mesma task. */
const PASSO_TASK_MS = 300;
const PASSO_CASA_MS = 60;

/** Os hexagonos de uma regiao. Tamanho fixo: o SVG cresce com o trabalho. */
export function MapaRegiao({ regiao, tasks, selecionada, onSelecionar, acesas }: MapaProps) {
  const area = caixa(regiao.hexagonos);

  function teclado(evento: KeyboardEvent<SVGGElement>, taskId: number) {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      onSelecionar(taskId, true);
    }
  }

  return (
    <svg
      viewBox={`${area.x} ${area.y} ${area.largura} ${area.altura}`}
      width={area.largura}
      height={area.altura}
      className="max-w-full overflow-visible"
      role="group"
      aria-label={`Territorio de ${NOME_REGIAO[regiao.bloco]}`}
    >
      {regiao.hexagonos.map((h) => {
        const { x, y } = centro(h.q, h.r);
        const task = tasks.get(h.task_id);
        const titulo = task ? `#${task.id} ${task.titulo}` : `#${h.task_id}`;
        // So o primeiro hexagono de cada task entra no Tab: uma G sao 8
        // casas, e 8 paradas para a mesma task so atrapalhariam.
        const primeiro = h.parte === 0;
        const ordem = acesas?.get(h.task_id);
        const acesa = ordem !== undefined;
        return (
          <g
            key={`${h.task_id}-${h.parte}`}
            role={primeiro ? "button" : undefined}
            tabIndex={primeiro ? 0 : undefined}
            data-hex-task={primeiro ? h.task_id : undefined}
            aria-label={primeiro ? `${titulo}, ${ROTULO_ESTADO[h.estado]}` : undefined}
            aria-pressed={primeiro ? selecionada === h.task_id : undefined}
            onClick={() => onSelecionar(h.task_id, false)}
            onKeyDown={primeiro ? (e) => teclado(e, h.task_id) : undefined}
            className="hex-alvo cursor-pointer"
          >
            <title>{`${titulo} - ${ROTULO_ESTADO[h.estado]}`}</title>
            <DesenhoHex
              x={x}
              y={y}
              estado={h.estado}
              bloco={regiao.bloco}
              className={acesa ? "hex-acende" : ""}
              style={
                acesa ? ({ "--atraso": `${ordem * PASSO_TASK_MS + h.parte * PASSO_CASA_MS}ms` } as CSSProperties) : undefined
              }
            />
            {/* Sem movimento, o destaque fica parado: o CSS so o mostra com
                prefers-reduced-motion. Tracejado, para nao virar selecao. */}
            {acesa && (
              <polygon
                points={cantos(x, y, RAIO - 1)}
                className="hex-destaque fill-none stroke-tinta"
                strokeWidth={2}
                strokeDasharray="3 2"
              />
            )}
            {selecionada === h.task_id && (
              <polygon points={cantos(x, y, RAIO - 1)} className="fill-none stroke-tinta" strokeWidth={2.5} />
            )}
          </g>
        );
      })}
    </svg>
  );
}
