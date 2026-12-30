/**
 * L62-4 · El resumen de los lunes (N4, N5, N10 de publicidad-enero-2027.md): la parte que se decide sin base. La usa
 * scripts/qa/resumen-del-lunes.ts. Nada de acá recibe ni devuelve nombres o emails.
 */
import { lunesDe } from '@/lib/aviso-semanal'
import { diaArgentino } from '@/lib/autodidacta'
import { ANGULOS, anguloDeLaUrl, type Angulo } from '@/lib/profes'

/** N5: el ángulo que pase de esto por docente registrado se pausa. */
export const TOPE_POR_DOCENTE = 3000

export type GastoPorAngulo = Partial<Record<Angulo, number>>

/** `a1=1000,a2=2.500` (pesos enteros; el punto es de miles). Cualquier otra cosa es un error: un gasto mal leído decide mal. */
export function leerGasto(texto: string | null | undefined): GastoPorAngulo {
  const gasto: GastoPorAngulo = {}
  if (!texto) return gasto
  for (const par of texto.split(',')) {
    const m = /^(a[123])=(\d+|\d{1,3}(?:\.\d{3})+)$/.exec(par.trim())
    if (!m || gasto[m[1] as Angulo] !== undefined) throw new Error(`--gasto no se entiende en «${par}». Va así: --gasto a1=1000,a2=2.500,a3=0`)
    gasto[m[1] as Angulo] = Number(m[2].replaceAll('.', ''))
  }
  return gasto
}

const UN_DIA = 86_400_000
const restarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) - n * UN_DIA).toISOString().slice(0, 10)

/** La semana que se mira: la pasada completa (lunes a domingo, hora de Argentina), o `--desde` y `--hasta`. */
export function ventanaDelResumen(ahora: Date, desde?: string | null, hasta?: string | null): { desde: string; hasta: string } {
  const lunes = lunesDe(ahora)
  const v = { desde: desde ?? restarDias(lunes, 7), hasta: hasta ?? restarDias(lunes, 1) }
  for (const d of [v.desde, v.hasta]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`))) throw new Error(`Fecha mal escrita: «${d}» (va AAAA-MM-DD).`)
  }
  if (v.desde > v.hasta) throw new Error('--desde es posterior a --hasta.')
  return v
}

export type AccionDelAngulo = 'mas-plata' | 'pausar' | 'sigue' | 'sin-gasto'
export interface FilaDeAngulo {
  angulo: Angulo
  gasto: number | null
  docentes: number
  costo: number | null
  accion: AccionDelAngulo
}

/** Los que se registraron entre `desde` y `hasta`, por día de Argentina (el domingo termina a las 24 de acá). */
export function registradosEnLaVentana<D extends { registro: string | Date }>(docentes: readonly D[], { desde, hasta }: { desde: string; hasta: string }): D[] {
  return docentes.filter((d) => {
    const dia = diaArgentino(new Date(d.registro))
    return dia >= desde && dia <= hasta
  })
}

type ConUtm = { utmContent?: string | null }
const anguloDe = (utm: string | null | undefined) => (utm ? anguloDeLaUrl(new URLSearchParams({ utm_content: utm })) : null)

/**
 * N5: costo por docente registrado de cada ángulo. Se pausa el que pasa del tope (sin docentes, si ya gastó más que el tope);
 * el más barato de los que no se pausan recibe más plata. Claude lo propone y Mauro lo cambia en Meta.
 */
export function costoPorAngulo(gasto: GastoPorAngulo, docentes: readonly ConUtm[]): FilaDeAngulo[] {
  const filas: FilaDeAngulo[] = []
  for (const angulo of ANGULOS) {
    const n = docentes.filter((d) => anguloDe(d.utmContent) === angulo).length
    const g = gasto[angulo] ?? null
    if (g === null && n === 0) continue
    const costo = g !== null && n > 0 ? Math.round(g / n) : null
    const pausar = g !== null && (n > 0 ? g / n > TOPE_POR_DOCENTE : g > TOPE_POR_DOCENTE)
    filas.push({ angulo, gasto: g, docentes: n, costo, accion: g === null ? 'sin-gasto' : pausar ? 'pausar' : 'sigue' })
  }
  // Con un gasto sin cargar no hay contra qué comparar: nadie recibe más (lo dice `faltaElGasto`).
  const candidatas = faltaElGasto(gasto) ? [] : filas.filter((f) => f.accion === 'sigue' && f.costo !== null && f.gasto! > 0)
  if (candidatas.length > 0) candidatas.reduce((mejor, f) => (f.costo! < mejor.costo! ? f : mejor)).accion = 'mas-plata'
  return filas
}

/** Borrador L63 · La línea que explica por qué nadie recibe más plata. null con los tres gastos cargados. */
export function faltaElGasto(gasto: GastoPorAngulo): string | null {
  const faltan = ANGULOS.filter((a) => gasto[a] === undefined)
  if (faltan.length === 0) return null
  const nombres = faltan.length === 1 ? faltan[0] : `${faltan.slice(0, -1).join(', ')} y ${faltan.at(-1)}`
  return `Falta cargar el gasto de ${nombres}: sin eso no se puede decir a cuál subirle.`
}

/** L65-5 (N10): lo que gastó y no trajo a nadie se mira aunque no llegue al tope. No cambia la regla de N5. */
export function paraMirar(filas: readonly FilaDeAngulo[]): string[] {
  return filas.filter((f) => f.gasto !== null && f.gasto > 0 && f.docentes === 0).map((f) => `Mirar ${f.angulo}: gastó $${f.gasto} y no trajo ningún registro.`)
}

export function registrosPorUtm(docentes: readonly ConUtm[]): { utm_content: string; docentes: number }[] {
  const cuenta = new Map<string, number>()
  for (const d of docentes) {
    const clave = d.utmContent || '(sin utm_content)'
    cuenta.set(clave, (cuenta.get(clave) ?? 0) + 1)
  }
  return [...cuenta].map(([utm_content, n]) => ({ utm_content, docentes: n })).sort((a, b) => b.docentes - a.docentes || a.utm_content.localeCompare(b.utm_content))
}

export function pagosPorDiaYPlan(pagos: readonly { dia: string; plan: string; monto: number }[]) {
  const filas = new Map<string, { dia: string; plan: string; pagos: number; monto: number }>()
  for (const p of pagos) {
    const clave = `${p.dia}|${p.plan}`
    const fila = filas.get(clave) ?? { dia: p.dia, plan: p.plan, pagos: 0, monto: 0 }
    filas.set(clave, fila)
    fila.pagos++
    fila.monto += p.monto
  }
  return {
    filas: [...filas.values()].sort((a, b) => a.dia.localeCompare(b.dia) || a.plan.localeCompare(b.plan)),
    pagos: pagos.length,
    monto: pagos.reduce((s, p) => s + p.monto, 0),
  }
}

/** N4: la semana que decide y lo que se suma por día si MaestrIA ya se paga la mitad de su anuncio. */
export const SEMANA_DE_N4 = { desde: '2027-01-11', hasta: '2027-01-17' } as const
export const PRESUPUESTO_AUTODIDACTAS = 3000

export type EstadoDeN4 = 'se-suman' | 'no-llega' | 'preguntar' | 'sin-datos' | 'otra-semana'

/**
 * N4: los pagos aprobados de esa semana contra lo gastado en los tres ángulos. N4 dice «pagos de MaestrIA» sin aclarar si
 * entran los pases de alumno: si la respuesta cambia según se cuenten o no, no decide y manda preguntar.
 */
export function decisionN4({ ventana, gasto, pagos }: {
  ventana: { desde: string; hasta: string }
  gasto: GastoPorAngulo
  /** Aprobados, ya sin canjes en $0 ni cuentas de admin; `null` si no hay tabla de pagos. */
  pagos: readonly { plan: string; monto: number }[] | null
}): { estado: EstadoDeN4; linea: string } {
  if (ventana.desde !== SEMANA_DE_N4.desde || ventana.hasta !== SEMANA_DE_N4.hasta) {
    return { estado: 'otra-semana', linea: `N4 se decide con la semana del 11/1 al 17/1: --desde=${SEMANA_DE_N4.desde} --hasta=${SEMANA_DE_N4.hasta}.` }
  }
  const gastado = ANGULOS.reduce((s, a) => s + (gasto[a] ?? 0), 0)
  if (ANGULOS.some((a) => gasto[a] === undefined) || gastado === 0) {
    return { estado: 'sin-datos', linea: 'N4: sin decidir. Falta el gasto de la semana de los tres ángulos (--gasto a1=…,a2=…,a3=…).' }
  }
  if (pagos === null) return { estado: 'sin-datos', linea: 'N4: sin decidir. No hay pagos desde la app (migración 039).' }
  const total = pagos.reduce((s, p) => s + p.monto, 0)
  const deDocentes = pagos.filter((p) => p.plan !== 'pase_alumno').reduce((s, p) => s + p.monto, 0)
  const cabecera = `N4: pagos $${total} (de docentes $${deDocentes}), gasto de MaestrIA $${gastado}, ${Math.floor((total / gastado) * 100)} %.`
  if (deDocentes * 2 >= gastado) {
    return { estado: 'se-suman', linea: `${cabecera} Llega a la mitad: se suman $${PRESUPUESTO_AUTODIDACTAS} por día para autodidactas (antes, K1–K4 y /alumnos publicados).` }
  }
  if (total * 2 >= gastado) return { estado: 'preguntar', linea: `${cabecera} Llega a la mitad solo contando los pases de alumno: preguntarle a Mauro.` }
  return { estado: 'no-llega', linea: `${cabecera} No llega a la mitad: no se suman. Si quedó muy por debajo, preguntarle a Mauro.` }
}
