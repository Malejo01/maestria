import type { ResultadoDeTema } from '@/lib/diagnostico-resultados'

/**
 * AD1: el reporte de un diagnóstico de grupo, alumno por alumno. Función pura:
 * recibe quiénes están en el grupo y lo que resultó en cada tema, y devuelve
 * quién lo rindió (completo o a medias), con su acierto por tema, y quién no.
 *
 * Los invitados (sin cuenta) cuentan igual que los de cuenta: son miembros del
 * grupo y sus intentos están a su nombre. `invitado` sólo sirve para mostrarlo.
 *
 * Es la base de «nivelar» y «mandar la práctica» (AD2/AD3): ahí se necesita
 * saber, por alumno, qué temas falló.
 */

export interface AlumnoDelGrupo {
  userId: string
  nombre: string
  invitado: boolean
}

/** Un tema que el diagnóstico pregunta (de cualquiera de sus cuestionarios). */
export interface TemaDelDiagnostico {
  temaId: string
  nombre: string
  unidadId: string | null
}

/**
 * - `completo`: tiene resultado en todos los temas del diagnóstico.
 * - `a_medias`: en algunos (rindió un cuestionario de varios).
 * - `no_rindio`: en ninguno.
 */
export type EstadoDeAlumno = 'completo' | 'a_medias' | 'no_rindio'

export interface TemaDeAlumno extends TemaDelDiagnostico {
  /** null: ese tema era de un cuestionario que todavía no rindió. */
  resultado: ResultadoDeTema | null
}

export interface ResultadoDeAlumno extends AlumnoDelGrupo {
  estado: EstadoDeAlumno
  temas: TemaDeAlumno[]
  /** Preguntas acertadas y preguntas con resultado, sumadas de todos sus temas. */
  bien: number
  total: number
  /** Temas que falló (los que `nivelar` y `práctica` van a querer). */
  fallados: string[]
}

export interface ReportePorAlumno {
  /** Los que rindieron (completo o a medias) y después los que no, cada tramo por nombre. */
  alumnos: ResultadoDeAlumno[]
  rindieron: number
  noRindieron: number
}

const porNombre = (a: { nombre: string }, b: { nombre: string }) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })

/**
 * @param alumnos los miembros activos del grupo (sin el docente).
 * @param temasDelDiagnostico los temas de todos los cuestionarios, en orden. Sin
 *   repetir (si se repite un `temaId`, vale el primero).
 * @param resultadosPorUsuario lo que resultó en cada tema, por `userId`. Un
 *   alumno que no aparece, o aparece sin resultados, no lo rindió.
 */
export function resultadosPorAlumno(
  alumnos: readonly AlumnoDelGrupo[],
  temasDelDiagnostico: readonly TemaDelDiagnostico[],
  resultadosPorUsuario: ReadonlyMap<string, readonly ResultadoDeTema[]>,
): ReportePorAlumno {
  const columnas: TemaDelDiagnostico[] = []
  const vistos = new Set<string>()
  for (const tema of temasDelDiagnostico) {
    if (vistos.has(tema.temaId)) continue
    vistos.add(tema.temaId)
    columnas.push(tema)
  }

  const filas: ResultadoDeAlumno[] = alumnos.map((alumno) => {
    const propios = resultadosPorUsuario.get(alumno.userId) ?? []
    const temas: TemaDeAlumno[] = columnas.map((columna) => ({
      ...columna,
      resultado: propios.find((r) => r.temaId === columna.temaId) ?? null,
    }))
    const conResultado = temas.filter((t) => t.resultado !== null)
    const estado: EstadoDeAlumno =
      conResultado.length === 0 ? 'no_rindio' : conResultado.length === temas.length ? 'completo' : 'a_medias'
    return {
      ...alumno,
      estado,
      temas,
      bien: conResultado.reduce((suma, t) => suma + (t.resultado?.bien ?? 0), 0),
      total: conResultado.reduce((suma, t) => suma + (t.resultado?.total ?? 0), 0),
      fallados: temas.filter((t) => t.resultado?.estado === 'fallo').map((t) => t.temaId),
    }
  })

  const rindieron = filas.filter((f) => f.estado !== 'no_rindio').sort(porNombre)
  const noRindieron = filas.filter((f) => f.estado === 'no_rindio').sort(porNombre)
  return { alumnos: [...rindieron, ...noRindieron], rindieron: rindieron.length, noRindieron: noRindieron.length }
}

/** «7 de 9», o null si no hay nada que mostrar. */
export function aciertoDeAlumno(alumno: Pick<ResultadoDeAlumno, 'bien' | 'total'>): string | null {
  return alumno.total > 0 ? `${alumno.bien} de ${alumno.total}` : null
}

// ─── ¿Diagnóstico o práctica? ────────────────────────────────────────────────

/**
 * «Armar diagnóstico o práctica» arma lo mismo (un diagnóstico con tipo
 * `diagnostico`); lo que cambia es el título. Sin título propio, el cuestionario
 * se llama «Diagnóstico · …» o «Diagnóstico integral · …»; con uno, es una
 * práctica. Se distingue por el título, que es lo único que queda guardado.
 */
export function tipoDeDiagnostico(
  titulos: readonly string[],
  /** AQ5 · `teacher_quizzes.variante` de cada cuestionario (migración 062); null o ausente = la regla del título. */
  variantes: readonly (string | null | undefined)[] = [],
): 'diagnostico' | 'practica' {
  const guardada = variantes.find((v) => v === 'diagnostico' || v === 'practica')
  if (guardada === 'diagnostico' || guardada === 'practica') return guardada
  return tipoPorTitulo(titulos)
}

/** La regla de siempre, por el título: la válvula cuando la columna no está o viene vacía. */
export function tipoPorTitulo(titulos: readonly string[]): 'diagnostico' | 'practica' {
  const primero = titulos[0]?.trim() ?? ''
  return primero === '' || /^diagn[oó]stico/i.test(primero) ? 'diagnostico' : 'practica'
}

// ─── Entregar un diagnóstico que se cerró mientras se rendía ────────────────

/** Cuánto después de cerrado se acepta la entrega de quien ya lo estaba rindiendo. */
export const MARGEN_DE_ENTREGA_MS = 2 * 60 * 60 * 1000

/**
 * Un diagnóstico que se cerró (a mano o por la fecha límite) hace menos del
 * margen todavía acepta la entrega de quien ya lo estaba rindiendo: así no se
 * pierde lo que respondió. EMPEZARLO sigue bloqueado (eso lo decide
 * `canStartAssignment`, que no cambia). Sólo vale para un diagnóstico: quien
 * llama comprueba el tipo. Sin intentos que le queden (`maxAttempts` null = sin tope) tampoco. Con cualquier estado que no sea `vencida` (cerrada
 * el aula, sin intentos, programada) no hay margen.
 */
export function puedeEntregarDiagnostico(
  estado: string,
  venceEl: Date | string | null,
  ahora: Date,
  intentosUsados: number,
  maxAttempts: number | null,
): boolean {
  if (estado !== 'vencida' || !venceEl) return false
  // `vencida` le gana a `sin_intentos` en assignmentState: quien ya entregó su intento no entrega de nuevo.
  if (maxAttempts !== null && intentosUsados >= maxAttempts) return false
  const pasado = ahora.getTime() - new Date(venceEl).getTime()
  return pasado >= 0 && pasado <= MARGEN_DE_ENTREGA_MS
}

// ─── Estado del diagnóstico: por aprobar, abierto, cerrado ───────────────────

export type EstadoDeCuestionario = 'por_aprobar' | 'abierto' | 'cerrado'
export type EstadoDeDiagnostico = 'por_aprobar' | 'abierto' | 'cerrado'

/**
 * Un cuestionario del diagnóstico: sin asignación (todavía no lo aprobó) está
 * por aprobar; con la fecha límite vencida (la puso «Cerrar diagnóstico» o la
 * puso el docente) está cerrado; si no, abierto.
 */
export function estadoDeCuestionario(
  cuestionario: { asignado: boolean; venceEl: Date | string | null },
  ahora: Date,
): EstadoDeCuestionario {
  if (!cuestionario.asignado) return 'por_aprobar'
  if (cuestionario.venceEl && ahora > new Date(cuestionario.venceEl)) return 'cerrado'
  return 'abierto'
}

/**
 * El diagnóstico entero: hay algo abierto, está abierto; si no hay nada abierto
 * pero sí algo cerrado, cerrado; si todo está por aprobar (o no hay nada), por
 * aprobar. Los cuestionarios que siguen sin aprobar no impiden que el resto
 * cuente como cerrado.
 */
export function estadoDeDiagnostico(estados: readonly EstadoDeCuestionario[]): EstadoDeDiagnostico {
  if (estados.includes('abierto')) return 'abierto'
  if (estados.includes('cerrado')) return 'cerrado'
  return 'por_aprobar'
}
