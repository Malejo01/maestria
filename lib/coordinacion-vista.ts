/**
 * CP2 · Lo de la coordinación que también corre en el navegador (la tabla de cursos es parte de un
 * componente cliente desde «Buscar un curso»). Sin imports de valor de `lib/instituciones`, que usa
 * `node:crypto`. `lib/instituciones` lo reexporta: se sigue importando desde ahí en el servidor.
 */
import type { CursoVisible, RangoDeConteo } from '@/lib/instituciones'

/**
 * CG3 · Pregunta 9 del corte 3: ¿la coordinación ve los temas flojos de CADA curso? Supuesto vigente: NO.
 * Con `false` ningún curso trae `temasFlojos`, la tabla no tiene la columna y la consulta de temas por curso
 * no se ejecuta; siguen los «temas que más cuestan» de toda la institución, con los cursos visibles.
 * Con `true` todo queda como en el corte 2 (BG2). Es la única llave de este supuesto.
 */
export const TEMAS_POR_CURSO_EN_LA_COORDINACION = false

/**
 * L40-d (H5) · Los totales de los cursos con link en la coordinación y el texto de privacidad que los anuncia. Apagada por
 * defecto hasta que Mauro apruebe el texto: solo el valor exacto `1` la prende.
 */
export function totalesDeLinkActivos(env: Record<string, string | undefined> = process.env): boolean {
  return env.MAESTRIA_COORDINACION_TOTALES_LINK === '1'
}

/**
 * BG4/BJ8 · De las celdas de datos (alumnos, entregas, temas flojos) de la tabla: cuántas están
 * ocultas de verdad (sin número ni rango) y cuántas se muestran en rango. Solo cuenta: no dice
 * cuáles ni por qué, para no delatar al curso chico.
 */
export function resumenDeOcultos(
  cursos: CursoVisible[],
  conTemasPorCurso: boolean = TEMAS_POR_CURSO_EN_LA_COORDINACION,
): { ocultos: number; enRango: number; total: number; masDeLaMitad: boolean } {
  const total = cursos.length * (conTemasPorCurso ? 3 : 2)
  let ocultos = 0
  let enRango = 0
  for (const c of cursos) {
    const celdas: [unknown, RangoDeConteo | undefined][] = [
      [c.alumnos, c.enRango?.alumnos],
      [c.entregas, c.enRango?.entregas],
      ...(conTemasPorCurso ? ([[c.temasFlojos, c.enRango?.temasFlojos]] as [unknown, RangoDeConteo | undefined][]) : []),
    ]
    for (const [exacto, rango] of celdas) {
      if (exacto !== null) continue
      if (rango) enRango++
      else ocultos++
    }
  }
  return { ocultos, enRango, total, masDeLaMitad: total > 0 && ocultos * 2 > total }
}
