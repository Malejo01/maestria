/**
 * BJ3 · El contexto del alumno para la barra: «Mis tareas» (con grupos o sin nada) o «Mis materias»
 * (sin grupos y con materias para el examen).
 *
 * Se guarda en una cookie para que la barra lo sepa sin consultar la base en cada navegación (0 consultas).
 * La cookie sólo decide una etiqueta y un link de la barra: no da ni quita ningún permiso. Lleva el id de la
 * cuenta para que la cookie de otra persona que usó el mismo navegador no valga. Si falta o no es de esta
 * cuenta, la barra queda como siempre («Mis tareas») hasta que el servidor la reescribe.
 */
export const COOKIE_CONTEXTO_ALUMNO = 'maestria_ctx_alumno'
export const CONTEXTOS_DE_ALUMNO = ['grupos', 'materias', 'nada'] as const
export type ContextoAlumno = (typeof CONTEXTOS_DE_ALUMNO)[number]

/** Con grupos (tenga o no materias) → grupos; sin grupos y con materias → materias; sin nada → nada. */
export function contextoDelAlumno(datos: { grupos: boolean; materias: boolean }): ContextoAlumno {
  if (datos.grupos) return 'grupos'
  return datos.materias ? 'materias' : 'nada'
}

export function codificarContexto(userId: string, contexto: ContextoAlumno): string {
  return `${contexto}.${userId}`
}

/** El contexto guardado, o null si falta, está mal formado o es de otra cuenta. */
export function leerContexto(valor: string | null | undefined, userId: string | null | undefined): ContextoAlumno | null {
  if (!valor || !userId) return null
  const corte = valor.indexOf('.')
  if (corte < 0) return null
  const contexto = valor.slice(0, corte)
  if (valor.slice(corte + 1) !== userId) return null
  return (CONTEXTOS_DE_ALUMNO as readonly string[]).includes(contexto) ? (contexto as ContextoAlumno) : null
}

/** Opciones de la cookie: sólo la lee el servidor; dura un día (la sincronía de cada pestaña la reconcilia: quien sale de un grupo o entra por otra vía no queda con la barra vieja). */
export const OPCIONES_COOKIE_CONTEXTO = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 60 * 60 * 24,
  secure: process.env.NODE_ENV === 'production',
}
