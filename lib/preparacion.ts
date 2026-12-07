import { AGREGAR_ALUMNO } from '@/lib/textos'

/**
 * AE1 · Qué prepara el alumno y para cuándo (migración 051).
 *
 * Antes era un texto libre (`contexto`, 025). Ahora es una lista cerrada, un
 * texto corto para «Otro» y una fecha opcional. Esta es la parte pura: la
 * forma, la validación, la etiqueta del listado y la frase de «Esta semana».
 * Las consultas están en lib/preparacion-server.ts.
 */

export const PREPARACIONES = ['mesa', 'parcial_final', 'ingreso', 'apoyo', 'otro'] as const
export type TipoDePreparacion = (typeof PREPARACIONES)[number]

export const LARGO_MAXIMO_OTRO = 60

export interface Preparacion {
  tipo: TipoDePreparacion | null
  /** Sólo con 'otro'. */
  otro: string
  /** AAAA-MM-DD, o null. */
  fecha: string | null
}

export const PREPARACION_VACIA: Preparacion = { tipo: null, otro: '', fecha: null }

const T = AGREGAR_ALUMNO.preparacion

export function esTipoDePreparacion(valor: unknown): valor is TipoDePreparacion {
  return typeof valor === 'string' && (PREPARACIONES as readonly string[]).includes(valor)
}

/** AAAA-MM-DD válida (también como día del calendario). */
export function esFechaValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const [a, m, d] = valor.split('-').map(Number)
  const fecha = new Date(Date.UTC(a, m - 1, d))
  return fecha.getUTCFullYear() === a && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d
}

/** De lo que venga (una fila, un cuerpo de pedido) a una preparación limpia. Nunca lanza. */
export function leerPreparacion(crudo: { tipo?: unknown; otro?: unknown; fecha?: unknown } | null | undefined): Preparacion {
  const tipo = esTipoDePreparacion(crudo?.tipo) ? crudo.tipo : null
  const otro = tipo === 'otro' && typeof crudo?.otro === 'string' ? crudo.otro.trim().slice(0, LARGO_MAXIMO_OTRO) : ''
  const fechaCruda =
    crudo?.fecha instanceof Date
      ? Number.isNaN(crudo.fecha.getTime())
        ? null
        : crudo.fecha.toISOString().slice(0, 10)
      : crudo?.fecha
  const fecha = esFechaValida(fechaCruda) ? fechaCruda : null
  return { tipo, otro, fecha }
}

export function tienePreparacion(p: Preparacion | null | undefined): p is Preparacion {
  return Boolean(p && (p.tipo || p.fecha))
}

/** «12/12». */
export function fechaCorta(fecha: string): string {
  const [, m, d] = fecha.split('-').map(Number)
  return `${d}/${m}`
}

/**
 * La línea debajo del nombre en Mis alumnos: «Mesa · 12/12», «Ingreso»,
 * «Apoyo durante el año». Con datos viejos (sólo `contexto`), el contexto. Sin
 * nada, null: quien llama muestra la materia, como siempre.
 */
export function etiquetaDePreparacion(p: Preparacion | null | undefined, contexto?: string | null): string | null {
  if (tienePreparacion(p)) {
    const tipo = p.tipo === 'otro' ? p.otro || T.cortas.otro : p.tipo ? T.cortas[p.tipo] : null
    const partes = [tipo, p.fecha ? fechaCorta(p.fecha) : null].filter(Boolean)
    if (partes.length > 0) return partes.join(' · ')
  }
  const viejo = contexto?.trim()
  return viejo ? viejo : null
}

/** El día de hoy en Argentina, AAAA-MM-DD. */
export function hoyArgentino(ahora: Date = new Date()): string {
  return new Date(ahora.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** Días de hoy (Argentina) a la fecha. Negativo si ya pasó. */
export function diasHasta(fecha: string, ahora: Date = new Date()): number {
  const aUtc = (dia: string) => {
    const [a, m, d] = dia.split('-').map(Number)
    return Date.UTC(a, m - 1, d)
  }
  return Math.round((aUtc(fecha) - aUtc(hoyArgentino(ahora))) / 86_400_000)
}

export const DIAS_MAXIMOS_ADELANTE = 730
export const DIAS_MAXIMOS_ATRAS = 365

/**
 * AE4 · Una fecha de examen que tiene sentido: no más de 2 años adelante ni de
 * 1 año atrás (hora argentina, como `diasHasta`). Una fecha mal escrita
 * (01/01/2099, 01/01/2020) no se guarda. La fecha en sí tiene que ser válida.
 */
export function esFechaDeExamenRazonable(fecha: string, ahora: Date = new Date()): boolean {
  if (!esFechaValida(fecha)) return false
  const dias = diasHasta(fecha, ahora)
  return dias <= DIAS_MAXIMOS_ADELANTE && dias >= -DIAS_MAXIMOS_ATRAS
}

export const DIAS_A_LA_VISTA = 14

/**
 * AE4 · La frase de «Esta semana»: «A Juan le quedan 9 días para la mesa de
 * Física». Sólo con fecha en los próximos 14 días (hoy incluido); si no, null.
 */
export function fraseDeExamenCercano(
  { nombre, materia, preparacion, etiqueta }: { nombre: string; materia: string; preparacion: Preparacion | null | undefined; /** Cómo nombrarlo (AY5: «Ana P.» si hay dos Ana); sin esto, su primer nombre. */ etiqueta?: string },
  ahora: Date = new Date(),
): string | null {
  if (!preparacion?.fecha) return null
  const dias = diasHasta(preparacion.fecha, ahora)
  if (dias < 0 || dias > DIAS_A_LA_VISTA) return null
  const primerNombre = etiqueta ?? (nombre.trim().split(/\s+/)[0] || nombre)
  const examen = `${preparacion.tipo ? T.enFrase[preparacion.tipo] : T.examenGenerico} de ${materia}`
  if (dias === 0) return T.frases.hoy(primerNombre, examen)
  if (dias === 1) return T.frases.manana(primerNombre, examen)
  return T.frases.quedan(primerNombre, dias, examen)
}

/**
 * AE4 · Orden «Examen más cercano»: primero los que tienen fecha por venir (la
 * más próxima arriba), después los demás en el orden que traían.
 */
export function ordenarPorExamen<F extends { fechaExamen: string | null }>(filas: F[], ahora: Date = new Date()): F[] {
  const hoy = hoyArgentino(ahora)
  const conFecha = (f: F) => (f.fechaExamen && f.fechaExamen >= hoy ? f.fechaExamen : null)
  return filas
    .map((fila, i) => ({ fila, i }))
    .sort((a, b) => {
      const fa = conFecha(a.fila)
      const fb = conFecha(b.fila)
      if (fa && fb) return fa < fb ? -1 : fa > fb ? 1 : a.i - b.i
      if (fa) return -1
      if (fb) return 1
      return a.i - b.i
    })
    .map(({ fila }) => fila)
}
