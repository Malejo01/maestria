/**
 * COM4b · El calendario de un instituto (migración 081, C277): los turnos de mesa y de cuatrimestre, con fechas. Lo usan los pases
 * (COM4c), el «¿Cómo te fue?» del portal (COM6b) y la ventana del informe (COM7). Puro: sin base ni reloj (`hoy` llega de afuera).
 *
 * Las fechas son días calendario «AAAA-MM-DD» (hora argentina, la de quien las carga). Se comparan como texto: con ese formato el
 * orden alfabético es el cronológico.
 */

export type TipoDeTurno = 'mesa' | 'cuatrimestre'

export interface TurnoDelCalendario {
  tipo: TipoDeTurno
  nombre: string
  desde: string
  hasta: string
}

export const TIPOS_DE_TURNO: readonly TipoDeTurno[] = ['mesa', 'cuatrimestre']
export const TOPE_DE_TURNOS = 12
export const NOMBRE_MINIMO_DEL_TURNO = 2
export const NOMBRE_MAXIMO_DEL_TURNO = 60

export type MotivoDeCalendarioInvalido = 'forma' | 'nombre' | 'fecha' | 'orden' | 'tope' | 'pisa'

export type ResultadoDelCalendario =
  | { ok: true; calendario: TurnoDelCalendario[] }
  /** `indice` es la posición del turno con el problema, en la lista que llegó (ausente si es de toda la lista). */
  | { ok: false; motivo: MotivoDeCalendarioInvalido; indice?: number }

/** ¿Es un día real del calendario, escrito AAAA-MM-DD? (2027-02-30 no.) */
export function fechaDeCalendarioValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const [a, m, d] = valor.split('-').map(Number)
  if (a < 2000 || a > 2100) return false
  const f = new Date(Date.UTC(a, m - 1, d))
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d
}

/**
 * Valida lo que llega del admin. Fechas reales, `desde ≤ hasta`, nombre de 2 a 60, a lo sumo 12 turnos y ningún par del MISMO tipo
 * que se pise (una mesa y un cuatrimestre sí pueden pisarse: son de tipos distintos). Devuelve los turnos recortados, sin campos de
 * más y ordenados por fecha.
 */
export function calendarioValido(entrada: unknown): ResultadoDelCalendario {
  if (!Array.isArray(entrada)) return { ok: false, motivo: 'forma' }
  if (entrada.length > TOPE_DE_TURNOS) return { ok: false, motivo: 'tope' }
  const turnos: { turno: TurnoDelCalendario; indice: number }[] = []
  for (const [indice, crudo] of entrada.entries()) {
    if (typeof crudo !== 'object' || crudo === null || Array.isArray(crudo)) return { ok: false, motivo: 'forma', indice }
    const t = crudo as Record<string, unknown>
    if (!TIPOS_DE_TURNO.includes(t.tipo as TipoDeTurno)) return { ok: false, motivo: 'forma', indice }
    const nombre = typeof t.nombre === 'string' ? t.nombre.trim().replace(/\s+/g, ' ') : ''
    if (nombre.length < NOMBRE_MINIMO_DEL_TURNO || nombre.length > NOMBRE_MAXIMO_DEL_TURNO) return { ok: false, motivo: 'nombre', indice }
    if (!fechaDeCalendarioValida(t.desde) || !fechaDeCalendarioValida(t.hasta)) return { ok: false, motivo: 'fecha', indice }
    if (t.desde > t.hasta) return { ok: false, motivo: 'orden', indice }
    turnos.push({ turno: { tipo: t.tipo as TipoDeTurno, nombre, desde: t.desde, hasta: t.hasta }, indice })
  }
  const ordenados = [...turnos].sort((a, b) => a.turno.desde.localeCompare(b.turno.desde) || a.turno.hasta.localeCompare(b.turno.hasta))
  for (const tipo of TIPOS_DE_TURNO) {
    const delTipo = ordenados.filter((x) => x.turno.tipo === tipo)
    for (let i = 1; i < delTipo.length; i++) {
      if (delTipo[i].turno.desde <= delTipo[i - 1].turno.hasta) return { ok: false, motivo: 'pisa', indice: delTipo[i].indice }
    }
  }
  return { ok: true, calendario: ordenados.map((x) => x.turno) }
}

/**
 * Lo que la base devolvió en la columna `calendario`, tolerante: lo que no sirve se descarta. Un calendario que no pasa la validación
 * entera se lee como vacío (nunca se ofrece un pase con fechas dudosas).
 */
export function calendarioDeLaBase(valor: unknown): TurnoDelCalendario[] {
  const r = calendarioValido(valor)
  return r.ok ? r.calendario : []
}

/** El turno de ese tipo que contiene `hoy` o, si ninguno, el más cercano que viene. null si no queda ninguno. */
export function turnoVigenteOProximo(calendario: readonly TurnoDelCalendario[], tipo: TipoDeTurno, hoy: string): TurnoDelCalendario | null {
  const delTipo = calendario.filter((t) => t.tipo === tipo)
  const vigente = delTipo.find((t) => t.desde <= hoy && hoy <= t.hasta)
  if (vigente) return vigente
  const proximos = delTipo.filter((t) => t.desde > hoy).sort((a, b) => a.desde.localeCompare(b.desde))
  return proximos[0] ?? null
}

/** El turno de ese tipo que terminó más tarde antes de `hoy` (el día del `hasta` todavía no terminó). null si ninguno. */
export function ultimoTurnoTerminado(calendario: readonly TurnoDelCalendario[], tipo: TipoDeTurno, hoy: string): TurnoDelCalendario | null {
  const terminados = calendario.filter((t) => t.tipo === tipo && t.hasta < hoy).sort((a, b) => b.hasta.localeCompare(a.hasta))
  return terminados[0] ?? null
}
