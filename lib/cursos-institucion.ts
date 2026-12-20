/**
 * BZ1 · Los cursos del instituto, la parte que no toca la base (migración 076).
 * Decisión y revisión: docs/decisiones/bz0-institucional-2.md. La parte que lee y escribe es lib/cursos-institucion-server.ts.
 */
import { consentimientoVigente } from '@/lib/progreso-compartido'

/** Cuánto dura el link de un curso. 30 días, como los links personales: un link filtrado se apaga solo. */
export const DIAS_DEL_LINK_DE_CURSO = 30

/** El largo máximo del nombre de un curso (el `CHECK` de la 076 y la pantalla). */
export const LARGO_MAXIMO_NOMBRE_DE_CURSO = 80

/** Cursos abiertos que puede tener una docente a la vez. */
export const MAX_CURSOS_ABIERTOS = 20

/** Materias (alumnos) que puede tener un curso. Cuentan solo las activas. */
export const MAX_MATERIAS_POR_CURSO = 200

/** «Temas para reforzar» solo aparece si comparten al menos tantos alumnos. */
export const MIN_ALUMNOS_QUE_COMPARTEN = 5

/** Un alumno entra en el agregado de un tema solo con al menos tantas respuestas en él (`total`: cada consigna del TP vale 2). */
export const MIN_RESPUESTAS_POR_TEMA = 3

/** Hasta cuántos nombres de temas se muestran en «Temas para reforzar». */
export const MAX_TEMAS_PARA_REFORZAR = 5

/**
 * La clave del texto del consentimiento hacia la docente del curso. Se guarda en `teacher_programs.consentimiento_version` al
 * marcar; al cambiar el texto se sube la versión y se vuelve a pedir.
 */
export const CONSENTIMIENTO_CURSO_VERSION = 'curso-2026-12-v1'

/** Las dos llaves juntas: sin cualquiera de las dos, los cursos no existen (404). Solo el valor exacto `1` prende. */
/**
 * BZ5 (P2-8) · El texto del consentimiento, partido en dos párrafos en «No ve tus respuestas…» para que se lea mejor. NO cambia una palabra:
 * `a + ' ' + b` es EXACTAMENTE `texto` (por eso la versión del texto no sube). Sin esa frase, todo va en el primero.
 */
export function partirElConsentimiento(texto: string): readonly [string, string] {
  const i = texto.indexOf('No ve tus respuestas')
  if (i <= 0) return [texto, '']
  return [texto.slice(0, i).trimEnd(), texto.slice(i)]
}

export function cursosActivos(env: Record<string, string | undefined> = process.env): boolean {
  return env.MAESTRIA_INSTITUCIONES_CURSOS === '1' && env.MAESTRIA_INSTITUCIONES === '1'
}

export type TramoDeActividad = 'esta_semana' | '1_2_semanas' | 'mas_de_2' | 'sin_actividad'

const MS_POR_DIA = 86_400_000

/**
 * El tramo de la última práctica, nunca la fecha. Es el mismo corte que hace el SQL de la vista docente (`NOW()` contra
 * `MAX(creado_el)`): menos de 7 días, de 7 a menos de 14, y más.
 */
export function tramoDeActividad(ultima: Date | string | null | undefined, ahora: Date = new Date()): TramoDeActividad {
  if (ultima === null || ultima === undefined) return 'sin_actividad'
  const t = new Date(ultima).getTime()
  if (!Number.isFinite(t)) return 'sin_actividad'
  const dias = (ahora.getTime() - t) / MS_POR_DIA
  if (dias < 7) return 'esta_semana'
  if (dias < 14) return '1_2_semanas'
  return 'mas_de_2'
}

/** El vencimiento del link de un curso. */
export function venceElDelLinkDeCurso(ahora: Date, dias: number = DIAS_DEL_LINK_DE_CURSO): Date {
  return new Date(ahora.getTime() + dias * MS_POR_DIA)
}

/** ¿Se muestra «Temas para reforzar»? Solo con 5 o más que comparten. */
export function seMuestranTemasParaReforzar(quienesComparten: number): boolean {
  return quienesComparten >= MIN_ALUMNOS_QUE_COMPARTEN
}

/** ¿Este alumno entra en el agregado de un tema? Con 3 o más respuestas en él. */
export function entraEnElTema(respuestasEnElTema: number): boolean {
  return respuestasEnElTema >= MIN_RESPUESTAS_POR_TEMA
}

/** ¿Un tema tiene suficientes alumnos para mostrarse? Solo con 5 o más que entran en él. */
export function temaConSuficientesAlumnos(alumnosEnElTema: number): boolean {
  return alumnosEnElTema >= MIN_ALUMNOS_QUE_COMPARTEN
}

/**
 * BZ2 · ¿El consentimiento hacia la docente del curso vale HOY? Marcado, no retirado después y dado sobre la versión ACTUAL del texto:
 * si el texto cambió (`CONSENTIMIENTO_CURSO_VERSION`), un «sí» viejo no vale y se vuelve a pedir (la casilla aparece sin marcar).
 * Lo usan la materia del alumno y la vista de la docente (BZ3).
 */
export function consentimientoDelCursoVigente(fila: { compartir: boolean; compartidoEn: string | null; retiradoEn: string | null; version: string | null }): boolean {
  return fila.version === CONSENTIMIENTO_CURSO_VERSION && consentimientoVigente({ compartir: fila.compartir, compartidoEn: fila.compartidoEn, retiradoEn: fila.retiradoEn })
}
