import { ANGULOS, anguloDeLaUrl, type Angulo } from '@/lib/profes'
import { dividir, type DocenteConHitos, type GastoCargado } from '@/lib/embudo-hitos'

/**
 * BU3 · El embudo por ángulo del anuncio (a1, a2, a3 del kit): `utm_content` agrupado por prefijo.
 *
 * Los REGISTROS, ACTIVADOS y PAGOS de cada ángulo salen de `utm_content` del docente (migración 067). El GASTO no: se
 * carga por semana × canal × campaña, y solo se puede atribuir a un ángulo si la campaña lo dice en su nombre (una
 * campaña cuyo nombre lleva `a1`, `a2` o `a3` como palabra suelta: `AD-A1-FALTA`, `PROFES_A2`). Una campaña que junta
 * varios ángulos, o ninguno, o el gasto «de todo el canal», NO se reparte: se informa aparte, sin inventar proporciones.
 * Puro; lo leen la pantalla y los tests.
 */

export type ClaveDeAngulo = Angulo | 'sin-angulo'

/** El ángulo que dice el nombre de una campaña de gasto, o null si no dice ninguno o dice más de uno. */
export function anguloDeLaCampana(campana: string | null | undefined): Angulo | null {
  if (!campana) return null
  const encontrados = new Set<Angulo>()
  for (const m of campana.toLowerCase().matchAll(/(?<![\p{L}\d])a([123])(?![\p{L}\d])/gu)) encontrados.add(`a${m[1]}` as Angulo)
  return encontrados.size === 1 ? [...encontrados][0] : null
}

export interface FilaPorAngulo {
  angulo: ClaveDeAngulo
  registros: number
  activados: number
  pagos: number
  /** null = no hay gasto que se pueda atribuir a este ángulo. */
  gasto: number | null
  costoPorRegistro: number | null
  costoPorActivado: number | null
  costoPorPago: number | null
}

export interface TablaPorAngulo {
  /** a1, a2, a3 y «sin ángulo» (los que llegaron sin un `utm_content` de ángulo). */
  filas: FilaPorAngulo[]
  /** Algún docente trae un ángulo en `utm_content`. Sin eso, ni la 067 ni los anuncios aportaron nada todavía. */
  hayAngulos: boolean
  /** Gasto cargado que NO se pudo atribuir a un solo ángulo (campañas que juntan ángulos, o sin campaña). null = no hay. */
  gastoSinAtribuir: number | null
  /** Alguna campaña de gasto distingue el ángulo: si no, la pantalla lo dice. */
  algunGastoDistingue: boolean
}

export function anguloDelDocente(d: Pick<DocenteConHitos, 'utmContent'>): Angulo | null {
  return d.utmContent ? anguloDeLaUrl(new URLSearchParams({ utm_content: d.utmContent })) : null
}

const llego = (d: DocenteConHitos, hito: 'activado' | 'primer_pago') => d.hitos[hito] !== undefined && d.hitos[hito] !== null

/**
 * Una fila por ángulo. `soloMeta` no existe a propósito: el ángulo viaja en cualquier link del kit. El gasto atribuible
 * es la suma de lo cargado en campañas que nombran ese ángulo (todas las semanas: el costo es el acumulado).
 */
export function tablaPorAngulo(docentes: readonly DocenteConHitos[], gastos: readonly GastoCargado[] = []): TablaPorAngulo {
  const acumulado = new Map<ClaveDeAngulo, { registros: number; activados: number; pagos: number }>()
  const clave = (k: ClaveDeAngulo) => {
    if (!acumulado.has(k)) acumulado.set(k, { registros: 0, activados: 0, pagos: 0 })
    return acumulado.get(k)!
  }
  for (const d of docentes) {
    const c = clave(anguloDelDocente(d) ?? 'sin-angulo')
    c.registros++
    if (llego(d, 'activado')) c.activados++
    if (llego(d, 'primer_pago')) c.pagos++
  }

  const gastoPorAngulo = new Map<Angulo, number>()
  let sinAtribuir = 0
  let hayGastoSinAtribuir = false
  for (const g of gastos) {
    const a = anguloDeLaCampana(g.campana)
    if (a) gastoPorAngulo.set(a, (gastoPorAngulo.get(a) ?? 0) + g.montoArs)
    else {
      sinAtribuir += g.montoArs
      hayGastoSinAtribuir = true
    }
  }

  const fila = (angulo: ClaveDeAngulo): FilaPorAngulo => {
    const c = clave(angulo)
    const gasto = angulo === 'sin-angulo' ? null : (gastoPorAngulo.get(angulo) ?? null)
    return {
      angulo,
      registros: c.registros,
      activados: c.activados,
      pagos: c.pagos,
      gasto,
      costoPorRegistro: dividir(gasto, c.registros),
      costoPorActivado: dividir(gasto, c.activados),
      costoPorPago: dividir(gasto, c.pagos),
    }
  }

  const filas = [...ANGULOS.map(fila), fila('sin-angulo')]
  return {
    filas,
    hayAngulos: ANGULOS.some((a) => clave(a).registros > 0),
    gastoSinAtribuir: hayGastoSinAtribuir ? sinAtribuir : null,
    algunGastoDistingue: gastoPorAngulo.size > 0,
  }
}
