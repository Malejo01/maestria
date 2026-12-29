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
export const CONTEXTOS_DE_ALUMNO = ['grupos', 'grupos-materias', 'materias', 'nada'] as const
export type ContextoAlumno = (typeof CONTEXTOS_DE_ALUMNO)[number]

/** Con grupos → grupos, o grupos-materias si además tiene materias propias (C687); sin grupos y con materias → materias; sin nada → nada. */
export function contextoDelAlumno(datos: { grupos: boolean; materias: boolean }): ContextoAlumno {
  if (datos.grupos) return datos.materias ? 'grupos-materias' : 'grupos'
  return datos.materias ? 'materias' : 'nada'
}

/** L58 (C687) · ¿Tiene materias de «Me preparo solo»? */
export const tieneMateriasPropias = (contexto: ContextoAlumno | null | undefined): boolean => contexto === 'materias' || contexto === 'grupos-materias'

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

/**
 * BK7 · ¿`/aulas` lleva a «Mis materias»? Solo a quien tiene cuenta, no tiene ningún grupo y sí materias para el examen.
 * Con `?codigo` (el enlace «Tengo un código de mi profe») no redirige: ahí se escribe el código.
 */
export function aulasLlevaAMisMaterias(datos: { cuenta: boolean; cantidadDeGrupos: number; tieneMaterias: boolean; codigo?: string | string[] | null; salidaSinVer?: boolean }): boolean {
  // EQC15.3: quien ya no está en el grupo lee primero el aviso, que tiene el enlace a «Mis materias».
  if (!datos.cuenta || datos.cantidadDeGrupos > 0 || !datos.tieneMaterias || datos.salidaSinVer) return false
  return !datos.codigo
}

/** EQC15.3 · Guarda el id de quien ya vio «Ya no estás en el grupo de tu profe». La escribe el navegador y la lee `/aulas`; se borra al volver a tener un grupo. */
export const COOKIE_SALIDA_VISTA = 'maestria_salio_visto'

/** BK7 · A dónde lleva «Tengo un código de mi profe»: a la pantalla que tiene el campo del código, sin que la redirección lo impida. */
export const ENLACE_PARA_ESCRIBIR_EL_CODIGO = '/aulas?codigo=1#join-code'
