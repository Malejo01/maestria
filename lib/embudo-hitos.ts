import { lunesDe } from '@/lib/aviso-semanal'
import { CANALES, esCampana, esCanal, type Canal } from '@/lib/origen'
import { HITOS, type Hito } from '@/lib/hitos'

/**
 * Tanda AW · AW2 — Las cohortes del embudo: por semana de registro (lunes, hora
 * de Argentina) × canal (y campaña, cuando hay), cuántos docentes llegaron a
 * cada hito de `hitos_docente`, la conversión entre hitos consecutivos y, con
 * el gasto de la semana, el costo por registro, por docente activado y por pago.
 * Puro; la lectura de la base está en lib/embudo-hitos-server.ts.
 *
 * Sólo cuentan docentes (la fila `registro` también existe para alumnos): quien
 * arma la lista (`docentesConHitos`) ya excluye admins, invitados y ejemplos.
 */

export type CanalDeCohorte = Canal | 'sin-dato'

export interface DocenteConHitos {
  id: string
  registro: string | Date
  canal: string | null
  /** El anuncio (`AD-…`), si vino de uno. */
  campana: string | null
  /** Cuándo llegó a cada hito. `registro` cuenta siempre (es el docente mismo). */
  hitos: Partial<Record<Hito, string | Date | null>>
}

export interface GastoCargado {
  /** El lunes de la semana (AAAA-MM-DD). */
  semana: string
  canal: string
  /** `''` = todo el canal. */
  campana: string
  montoArs: number
}

/** Una fila de «lo cargado»: el gasto más quién y cuándo lo cargó. */
export interface GastoListado extends GastoCargado {
  cargadoPor: string | null
  /** ISO. */
  cargadoEl: string
}

export interface Conversion {
  de: Hito
  a: Hito
  /** 0 a 1; null si nadie llegó al hito anterior. */
  valor: number | null
}

export interface FilaDeCohorte {
  semana: string
  canal: CanalDeCohorte
  /** null = el total del canal esa semana. */
  campana: string | null
  conteos: Record<Hito, number>
  conversiones: Conversion[]
  /** null = no se cargó gasto. */
  gasto: number | null
  costoPorRegistro: number | null
  costoPorActivado: number | null
  costoPorPago: number | null
}

/** El lunes (Argentina) de la semana de un registro. */
export function semanaDeRegistro(registro: string | Date): string {
  return lunesDe(new Date(registro))
}

/** Cualquier fecha que cargue el admin se lleva al lunes de esa semana. */
export function semanaDelGasto(fecha: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null
  const d = new Date(`${fecha}T12:00:00-03:00`)
  return Number.isFinite(d.getTime()) ? lunesDe(d) : null
}

/** Largo máximo de la campaña del gasto (el mismo en el formulario y en la API). */
export const CAMPANA_MAX = 60

/** La campaña del gasto: mayúsculas, letras, números y `-_.`, hasta 60; vacía = todo el canal. null si es inválida. */
export function normalizarCampanaDelGasto(valor: unknown): string | null {
  if (valor === undefined || valor === null) return ''
  if (typeof valor !== 'string') return null
  const limpio = valor.trim().toUpperCase()
  if (limpio === '') return ''
  return /^[A-Z0-9][A-Z0-9_.-]{0,59}$/.test(limpio) ? limpio : null
}

/** Una división que no revienta: null si el divisor es 0 o falta algo. */
export function dividir(numerador: number | null, divisor: number): number | null {
  if (numerador === null || !Number.isFinite(numerador) || !Number.isFinite(divisor) || divisor <= 0) return null
  return numerador / divisor
}

const sinConteos = (): Record<Hito, number> => Object.fromEntries(HITOS.map((h) => [h, 0])) as Record<Hito, number>

/** Conversión entre cada par de hitos consecutivos. */
export function conversionesDe(conteos: Record<Hito, number>): Conversion[] {
  return HITOS.slice(1).map((a, i) => ({ de: HITOS[i], a, valor: dividir(conteos[a], conteos[HITOS[i]]) }))
}

export const canalDeCohorte = (canal: string | null | undefined): CanalDeCohorte => (esCanal(canal) ? canal : 'sin-dato')

const ORDEN_DE_CANALES: readonly CanalDeCohorte[] = [...CANALES, 'sin-dato']

function alcanza(d: DocenteConHitos, hito: Hito): boolean {
  if (hito === 'registro') return true
  const v = d.hitos[hito]
  return v !== undefined && v !== null
}

/**
 * Una fila por semana × canal (el total, con todo el gasto de ese canal esa
 * semana) y, debajo, una por campaña cuando hay docentes de un anuncio
 * (con el gasto cargado para esa campaña). Las semanas con gasto y sin
 * registros también aparecen (para ver lo gastado sin resultado).
 */
export function cohortesPorSemanaYCanal(docentes: readonly DocenteConHitos[], gastos: readonly GastoCargado[] = []): FilaDeCohorte[] {
  const claves = new Map<string, { semana: string; canal: CanalDeCohorte; campana: string | null; conteos: Record<Hito, number> }>()
  const celda = (semana: string, canal: CanalDeCohorte, campana: string | null) => {
    const clave = `${semana}|${canal}|${campana ?? ''}`
    if (!claves.has(clave)) claves.set(clave, { semana, canal, campana, conteos: sinConteos() })
    return claves.get(clave)!
  }

  for (const d of docentes) {
    const semana = semanaDeRegistro(d.registro)
    const canal = canalDeCohorte(d.canal)
    const campana = d.campana && esCampana(d.campana) ? d.campana.toUpperCase() : null
    const celdas = [celda(semana, canal, null)]
    if (campana) celdas.push(celda(semana, canal, campana))
    for (const c of celdas) for (const h of HITOS) if (alcanza(d, h)) c.conteos[h]++
  }
  // Gasto sin registros esa semana: igual se muestra, para ver lo gastado (la fila del canal y la de su campaña).
  for (const g of gastos) {
    const canal = canalDeCohorte(g.canal)
    celda(g.semana, canal, null)
    if (g.campana !== '') celda(g.semana, canal, g.campana)
  }

  // REGLA: la fila del canal suma TODO su gasto de la semana (el sin campaña más el de cada campaña, que se cargan
  // por separado y no se superponen); la fila de una campaña, sólo el de esa campaña.
  const gastoDe = (semana: string, canal: CanalDeCohorte, campana: string | null): number | null => {
    const propios = gastos.filter((g) => g.semana === semana && canalDeCohorte(g.canal) === canal && (campana === null || g.campana === campana))
    return propios.length === 0 ? null : propios.reduce((s, g) => s + g.montoArs, 0)
  }

  const filas = [...claves.values()].map((c): FilaDeCohorte => {
    const gasto = gastoDe(c.semana, c.canal, c.campana)
    return {
      semana: c.semana,
      canal: c.canal,
      campana: c.campana,
      conteos: c.conteos,
      conversiones: conversionesDe(c.conteos),
      gasto,
      costoPorRegistro: dividir(gasto, c.conteos.registro),
      costoPorActivado: dividir(gasto, c.conteos.activado),
      costoPorPago: dividir(gasto, c.conteos.primer_pago),
    }
  })

  return filas.sort(
    (a, b) =>
      b.semana.localeCompare(a.semana) ||
      ORDEN_DE_CANALES.indexOf(a.canal) - ORDEN_DE_CANALES.indexOf(b.canal) ||
      (a.campana ?? '').localeCompare(b.campana ?? ''),
  )
}

/**
 * El monto que escribe el admin: «1500», «1.500», «1.500,50», «1500,5», «$ 1,500.50» no (la coma es el decimal).
 * Con coma: los puntos son miles. Sin coma: puntos de a tres cifras son miles («1.500»); si no, es decimal («15.5»).
 * null si no es un número de cero para arriba.
 */
export function parsearMonto(texto: string): number | null {
  const limpio = texto.replace(/[\s$]/g, '')
  if (!/^\d[\d.,]*$/.test(limpio)) return null
  let normal: string
  if (limpio.includes(',')) {
    if (limpio.split(',').length > 2) return null
    normal = limpio.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) {
    normal = limpio.replace(/\./g, '')
  } else {
    normal = limpio
  }
  const n = Number(normal)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** «$ 1.234,50» o «—». */
export function formatearPesos(valor: number | null): string {
  if (valor === null || !Number.isFinite(valor)) return '—'
  return `$ ${valor.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}

/** «40 %» o «—». */
export function formatearConversion(valor: number | null): string {
  return valor === null ? '—' : `${Math.round(valor * 100)} %`
}

/** Cuántas semanas hacia atrás muestra la lista de lo cargado. */
export const SEMANAS_DE_LA_LISTA = 12

/** El lunes más viejo que entra en la lista, dado el lunes de hoy («AAAA-MM-DD»). */
export function primeraSemanaDeLaLista(lunesDeHoy: string): string {
  const d = new Date(`${lunesDeHoy}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 7 * (SEMANAS_DE_LA_LISTA - 1))
  return d.toISOString().slice(0, 10)
}

/** «lun 7/12» para un lunes «2026-12-07». Vacío si no es una fecha. */
export function semanaCorta(lunes: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(lunes)
  return m ? `lun ${Number(m[2])}/${Number(m[1])}` : ''
}
