/**
 * Tanda AI · AI3 — «Tu alumno practicó». Puro: qué alumno cuenta, qué tema le
 * cuesta, cómo se junta lo del día. Los datos los trae lib/mail-practico-server.ts.
 */
import { temaParaFrase } from '@/lib/esta-semana'

/** Nombres que no sirven para decir «Juan practicó»: invitados sin nombre real. */
const NOMBRES_GENERICOS = /^(invitad[oa]|guest|alumn[oa]|anonim[oa]|usuari[oa]|estudiante|sin nombre)(\s+\d*)?$/i

export function esNombreUtil(nombre: string | null | undefined): boolean {
  const n = (nombre ?? '').trim()
  if (n.length < 2 || !/\p{L}{2}/u.test(n)) return false
  if (n.includes('@')) return false
  return !NOMBRES_GENERICOS.test(n)
}

export const primerNombreDe = (nombre: string): string => nombre.trim().split(/\s+/)[0] || nombre.trim()

export interface RespuestaDelIntento {
  tema: string | null
  /** null: la espera el docente (sin corregir). */
  correcta: boolean | null
}

/**
 * El tema donde menos acertó en este intento (el de menor proporción, y a igual
 * proporción el de más errores). Sin errores o sin temas medidos: null, y el mail
 * no dice «le cuesta».
 */
export function temaQueMasLeCuesta(respuestas: readonly RespuestaDelIntento[]): string | null {
  const porTema = new Map<string, { bien: number; total: number }>()
  for (const r of respuestas) {
    const tema = r.tema?.trim()
    if (!tema || r.correcta === null) continue
    const t = porTema.get(tema) ?? { bien: 0, total: 0 }
    t.total++
    if (r.correcta) t.bien++
    porTema.set(tema, t)
  }
  const flojos = [...porTema.entries()]
    .filter(([, t]) => t.bien < t.total)
    .sort(([na, a], [nb, b]) => a.bien / a.total - b.bien / b.total || b.total - b.bien - (a.total - a.bien) || na.localeCompare(nb, 'es'))
  return flojos.length > 0 ? temaParaFrase(flojos[0][0]) : null
}

/** Sobre qué practicó: el primer tema del intento, o la materia. */
export function temaDelIntento(temas: readonly string[], materia: string | null | undefined): string {
  const t = temas.map((x) => x.trim()).find(Boolean) ?? materia?.trim() ?? ''
  return t ? temaParaFrase(t) : 'en MaestrIA'
}

export interface PrimerIntento {
  alumnoId: string
  nombre: string
  /** ISO de cuando terminó su primer intento con este docente. */
  cuando: string
}

/** Un día de Argentina (AAAA-MM-DD) para una fecha. */
export function diaArgentinoDe(fecha: Date | string): string {
  return new Date(new Date(fecha).getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** El día siguiente a AAAA-MM-DD. */
export function diaSiguiente(dia: string): string {
  return new Date(new Date(`${dia}T00:00:00Z`).getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/**
 * Los primeros intentos del día `dia` que quedaron sin su propio mail: los que
 * terminaron DESPUÉS de que salió el mail `practico|<dia>` (los anteriores lo
 * dispararon o no cumplían). Sin mail ese día (`mailCreadoEl` null) no hay
 * pendientes: todos pudieron mandar en vivo y no cumplían. Cuentan sólo los
 * alumnos con nombre útil.
 */
export function pendientesDelDia(primeros: readonly PrimerIntento[], dia: string, mailCreadoEl: string | Date | null): PrimerIntento[] {
  if (!mailCreadoEl) return []
  const corte = new Date(mailCreadoEl).getTime()
  return primeros
    .filter((p) => diaArgentinoDe(p.cuando) === dia && esNombreUtil(p.nombre) && new Date(p.cuando).getTime() > corte)
    .sort((a, b) => a.cuando.localeCompare(b.cuando) || a.alumnoId.localeCompare(b.alumnoId))
}

export const clavePractico = (dia: string) => `practico|${dia}`

/** El día anterior a AAAA-MM-DD. */
export function diaAnterior(dia: string): string {
  return new Date(new Date(`${dia}T00:00:00Z`).getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}
