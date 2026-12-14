import { perfilDeArea, type AreaId, type Caracter } from './areas'
import { CONFIANZA_BAJA } from './inferir-area'
import { AREA_DE_LA_MATERIA as T } from './textos'

/**
 * Ronda T · A3 — Lo que el docente ve del área (puro). Nunca bloquea nada: es
 * un renglón informativo con "Cambiar".
 */

/** "análisis de casos", "ejercicios y problemas": lo que va después de "Ejercicios:". */
export function queSonLasPracticas(area: AreaId | null | undefined): string {
  const etiqueta = perfilDeArea(area).modos.practico.etiqueta
  const corte = etiqueta.indexOf(':')
  return corte >= 0 ? etiqueta.slice(corte + 1).trim() : etiqueta
}

/**
 * LS6 · Lo que van a pedir las preguntas de práctica, dicho para la docente y
 * en infinitivo (sigue a «van a»). Sólo es de interfaz: NO viene de
 * `modos.practico.etiqueta` de areas.ts ni va al prompt de la IA.
 */
export const ACCION_DE_LAS_PRACTICAS: Record<AreaId, string> = {
  matematica: 'ser problemas para resolver',
  estadistica: 'pedir calcular e interpretar datos',
  fisica: 'ser problemas con magnitudes y unidades',
  quimica: 'pedir hacer cálculos y usar fórmulas',
  biologia: 'plantear casos y experimentos para analizar',
  informatica: 'pedir leer código y predecir qué hace',
  contabilidad: 'pedir hacer asientos y cálculos',
  economia: 'plantear casos, gráficos y cálculos simples',
  administracion: 'plantear casos de empresas para analizar',
  salud: 'plantear casos clínicos y de cuidado para analizar',
  psicologia: 'plantear casos para analizar',
  sociales: 'plantear casos para analizar',
  educacion: 'plantear situaciones de aula para analizar',
  derecho: 'plantear casos para resolver',
  lengua: 'pedir leer un texto y usar la lengua',
  artes: 'pedir analizar decisiones de diseño o de una obra',
  otra: 'pedir aplicar lo aprendido a situaciones concretas',
}

/** El renglón de la materia, sin jerga. Con confianza baja, "Nos parece que…". */
export function renglonDeArea(area: AreaId | null | undefined, confianza: number | null | undefined, origen?: string | null): string {
  const perfil = perfilDeArea(area)
  const queMateria = perfil.id === 'otra' ? T.esUnaMateriaDeOtroTipo : T.esUnaMateriaDe(perfil.nombre)
  const accion = ACCION_DE_LAS_PRACTICAS[perfil.id]
  const dudosa = origen !== 'manual' && typeof confianza === 'number' && confianza < CONFIANZA_BAJA
  return dudosa ? T.nosParece(queMateria, accion) : T.renglon(queMateria, accion)
}

/**
 * A4 · Lo que dicen las tarjetas de modo del selector, según el área. En
 * Antropología: "Ejercicios: análisis de casos", no "ejercicios y cuentas".
 */
export function tarjetaDeModo(area: AreaId, modo: 'teorico' | 'practico' | 'mixto'): { titulo: string; detalle: string } {
  const etiqueta = perfilDeArea(area).modos[modo].etiqueta
  const detalle =
    modo === 'teorico' ? T.modoTeorico : modo === 'practico' ? T.modoPractico(queSonLasPracticas(area)) : T.modoMixto
  return { titulo: etiqueta, detalle }
}

/** LS12 · «basico» → «Básica», «Intermedio» → «Intermedia»; lo que no reconoce, lo deja como está. */
export function etiquetaDeComplejidad(valor: string | null | undefined): string {
  const limpio = (valor ?? '').trim()
  if (!limpio) return ''
  const raiz = limpio.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[oa]$/, '')
  const mapa: Record<string, string> = T.complejidad
  return mapa[raiz] ?? limpio
}

/** "Con cálculos" / "Conceptual" / "Mixta". */
export function etiquetaDeCaracter(caracter: Caracter): string {
  return T.caracter[caracter]
}
