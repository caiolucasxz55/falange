/**
 * Hexagono de ponta para cima em coordenada axial (q, r), em SVG puro.
 *
 * O tamanho e o MESMO em todas as regioes: territorio e trabalho, e uma
 * regiao com o dobro de trabalho tem de ocupar o dobro de area. Escalar cada
 * regiao para caber faria uma regiao com 2 hexagonos parecer tao grande
 * quanto uma com 40.
 */
import type { Hexagono } from "@/types/campanha";

/** Raio (centro ate canto), em px do SVG. */
export const RAIO = 14;
const RAIZ3 = Math.sqrt(3);

export function centro(q: number, r: number, raio = RAIO): { x: number; y: number } {
  return { x: raio * RAIZ3 * (q + r / 2), y: raio * 1.5 * r };
}

/** Os 6 cantos, prontos para `points` de um <polygon>. */
export function cantos(x: number, y: number, raio = RAIO): string {
  const pontos: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angulo = (Math.PI / 180) * (60 * i - 30);
    pontos.push(`${(x + raio * Math.cos(angulo)).toFixed(2)},${(y + raio * Math.sin(angulo)).toFixed(2)}`);
  }
  return pontos.join(" ");
}

/** Caixa que contem todos os hexagonos, com folga para o traco. */
export function caixa(hexagonos: Hexagono[], raio = RAIO, folga = 3) {
  if (hexagonos.length === 0) return { x: 0, y: 0, largura: 0, altura: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const h of hexagonos) {
    const { x, y } = centro(h.q, h.r, raio);
    minX = Math.min(minX, x - (raio * RAIZ3) / 2);
    maxX = Math.max(maxX, x + (raio * RAIZ3) / 2);
    minY = Math.min(minY, y - raio);
    maxY = Math.max(maxY, y + raio);
  }
  return {
    x: minX - folga,
    y: minY - folga,
    largura: maxX - minX + 2 * folga,
    altura: maxY - minY + 2 * folga,
  };
}
