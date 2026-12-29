import { esDiagnostico, fueDiagnostico } from '@/lib/fue-diagnostico-sql'
import { erradaALaVista } from '@/lib/errada-a-la-vista-sql'
import { sql } from '@/lib/db'
import { sumarDias } from '@/lib/fecha-ar'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { pendientesDeFila } from '@/lib/nota-parcial'
import { notaDeProporciones, separar, temaQueMasMejoro, type DosPoblaciones } from '@/lib/dos-poblaciones'
import { captureRouteFailure } from '@/lib/observability'
import { revocarInformesDelQuitado } from '@/lib/informe-revocar-server'
import { faltaLaColumna, olvidarLa051, preparacionDeFila, tieneLa051 } from '@/lib/preparacion-server'
import { etiquetaDePreparacion, hoyArgentino, type Preparacion } from '@/lib/preparacion'
import type { MateriaDelDocente } from '@/lib/agregar-alumno'
import type { Nivel } from '@/lib/types'
import type { AlumnoParaExamen } from '@/lib/avisos-ay'
import { pistasDelAlumno } from '@/lib/pistas-en-tareas-server'
import { leerErroresDelAlumno } from '@/lib/errores-del-alumno-server'
import { lecturaDelError } from '@/lib/lectura-docente'
import { faltaLa027, leerResumenDeFichas } from '@/lib/fichas-server'
import { conIntentosDeMas, plazosPropiosVigentes } from '@/lib/intentos-de-mas-server'
import { leerInvitaciones, leerMiembros } from '@/lib/miembros-docente-server'
import {
  armarFilas,
  armarQuitados,
  armarTemas,
  temaMasFlojoDe,
  temasDeMateria,
  conMateriaSiHaceFalta,
  hayVariasMaterias,
  intentoDesdeFila,
  temasDeIntentos,
  contarLugares,
  invitacionesSinUsar,
  lugaresPorGrupo,
  lugaresPorTipo,
  elegirSugerencia,
  resumir,
  type ActividadCruda,
  type FilaQuitado,
  type QuitadoCrudo,
  type FilaAlumno,
  type InvitacionCruda,
  type LugaresDeUnGrupo,
  type MiembroCrudo,
  type ResumenAlumnos,
  type Sugerencia,
  type TemaDeAlumno,
} from '@/lib/alumnos-docente'
import { TEMA_CON_MATERIA } from '@/lib/textos'

export { leerInvitaciones, leerMiembros }

const NIVELES: readonly string[] = ['Primario', 'Secundario', 'Superior']

/**
 * Las consultas de Mis alumnos.
 *
 * Regla de privacidad, la misma que ya tenía el seguimiento por grupo: TODO se
 * filtra por los grupos del docente (`quiz_attempts.classroom_id`). Lo que el
 * alumno practicó por su cuenta, o en el grupo de otro docente, no aparece. El
 * docente tiene acceso a su materia, no a la cuenta entera del alumno.
 *
 * Sólo cuentan los grupos abiertos: un grupo cerrado es un curso que terminó.
 */

type Fila = Record<string, unknown>

/**
 * BD11 · El nombre de un alumno para el título de la pestaña: una consulta mínima
 * con el mismo control de dueño que `leerMiembros` (grupo abierto del docente, membresía activa).
 */
export async function nombreDelAlumno(teacherId: string, userId: string): Promise<string | null> {
  const filas = (await sql`
    SELECT m.display_name
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    WHERE c.teacher_id = ${teacherId}
      AND c.status = 'open'
      AND m.status = 'active'
      AND m.user_id = ${userId}
      AND m.user_id <> ${teacherId}
    ORDER BY m.joined_at ASC, m.id ASC
    LIMIT 1
  `) as Fila[]
  return filas[0] ? String(filas[0].display_name) : null
}

/** V2: los alumnos ficticios de un grupo de ejemplo no ocupan lugar en el plan. */
const sinEjemplo = (miembros: MiembroCrudo[]) => miembros.filter((m) => !m.ejemplo)

/**
 * Las membresías quitadas (J1) de los grupos abiertos del docente. Lee
 * `removed_at` (027); sin la columna, `updated_at`, que es lo que escribe el
 * mismo UPDATE sin la 027.
 */
async function leerQuitadosCrudos(teacherId: string, grupoId: number | null = null): Promise<(QuitadoCrudo & { grupoId: number })[]> {
  let filas: Fila[]
  try {
    filas = (await sql`
      SELECT m.user_id, m.display_name, c.id AS grupo_id, p.id AS materia_id, p.subject_name,
             COALESCE(m.removed_at, m.updated_at) AS quitado_el
      FROM classroom_members m
      JOIN classrooms c ON c.id = m.classroom_id
      JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
        AND m.status = 'removed' AND m.user_id <> ${teacherId}
        AND (${grupoId}::int IS NULL OR c.id = ${grupoId})
    `) as Fila[]
  } catch (error) {
    if (!esColumnaInexistente(error)) throw error
    filas = (await sql`
      SELECT m.user_id, m.display_name, c.id AS grupo_id, p.id AS materia_id, p.subject_name,
             m.updated_at AS quitado_el
      FROM classroom_members m
      JOIN classrooms c ON c.id = m.classroom_id
      JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
        AND m.status = 'removed' AND m.user_id <> ${teacherId}
        AND (${grupoId}::int IS NULL OR c.id = ${grupoId})
    `) as Fila[]
  }

  return filas.map((fila) => ({
    userId: String(fila.user_id),
    nombre: String(fila.display_name),
    grupoId: Number(fila.grupo_id),
    materia: String(fila.subject_name),
    materiaId: Number(fila.materia_id),
    quitadoEl: new Date((fila.quitado_el as string | null) ?? 0).toISOString(),
  }))
}

/** 42703: la columna no existe (la migración todavía no corrió en esta base). */
export function esColumnaInexistente(error: unknown): boolean {
  return (error as { code?: string })?.code === '42703'
}

/** Temas por alumno, de los intentos hechos dentro de los grupos del docente. `soloDe` acota a un alumno; `entre` (CE4), a una lista de alumnos. */
export async function leerTemas(teacherId: string, soloDe: string | null = null, entre: readonly string[] | null = null): Promise<Map<string, TemaDeAlumno[]>> {
  // AU6a: el acierto de cada tema sale de las respuestas (`temasDeIntentos`), no del intento entero.
  // LS320: las respuestas viajan juntas por tema y acierto (`n` = cuántas), no una fila por pregunta: lo que se trae
  // crece con los temas de cada intento y no con sus preguntas. El resultado es el mismo (cuentan `n` veces).
  const filas = (await sql`
    SELECT att.id, att.user_id, att.assignment_id, att.topics,
           ${esDiagnostico('att', 'q')} AS es_diagnostico,
           c.teacher_program_id AS materia_id,
           p.subject_name AS materia_nombre,
           att.correct_answers, att.total_questions, att.ungraded_answers,
           to_char(att.completed_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS dia,
           (SELECT COALESCE(json_agg(json_build_object('t', g.t, 'c', g.c, 'n', g.n)), '[]'::json)
              FROM (SELECT q.topic_name AS t, q.is_correct AS c, COUNT(*) AS n
                      FROM quiz_answers q WHERE q.quiz_attempt_id = att.id AND q.answer_payload -> 'noCuenta' IS NULL
                     GROUP BY q.topic_name, q.is_correct) g) AS respuestas
    FROM quiz_attempts att
    JOIN classrooms c ON c.id = att.classroom_id
    LEFT JOIN teacher_programs p ON p.id = c.teacher_program_id
    LEFT JOIN classroom_assignments a ON a.id = att.assignment_id
    LEFT JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE c.teacher_id = ${teacherId}
      AND c.status = 'open'
      AND (${soloDe}::text IS NULL OR att.user_id = ${soloDe})
      AND (${entre ? [...entre] : null}::text[] IS NULL OR att.user_id = ANY(${entre ? [...entre] : null}::text[]))
  `) as Fila[]

  // EQC8.3: de dónde sale cada tema sólo lo muestra la ficha (un alumno).
  const porAlumno = temasDeIntentos(filas.map(intentoDesdeFila), { conFuentes: soloDe !== null })
  return new Map([...porAlumno].map(([userId, temas]) => [userId, armarTemas(temas)]))
}

/** Lo que se cuenta para el cupo, sin los grupos que no entran en el plan (L40-c: los de un curso del instituto en el piloto). */
async function lugaresCrudos(teacherId: string, sinGrupos: readonly number[]) {
  const [miembros, invitaciones, quitados] = await Promise.all([
    leerMiembros(teacherId),
    leerInvitaciones(teacherId),
    leerQuitadosCrudos(teacherId),
  ])
  const cuenta = (fila: { grupoId: number }) => !sinGrupos.includes(fila.grupoId)
  return [miembros.filter(cuenta), invitaciones.filter(cuenta), quitados.filter(cuenta)] as const
}

/** Los alumnos distintos del docente, invitados incluidos: lo que mide el cupo. */
export async function contarAlumnosDelDocente(teacherId: string, sinGrupos: readonly number[] = []): Promise<number> {
  const [miembros, invitaciones, quitados] = await lugaresCrudos(teacherId, sinGrupos)
  return contarLugares(sinEjemplo(miembros), invitaciones, quitados)
}

/** Ronda T · B1: el total de siempre y los lugares por tipo (particulares y cursos). */
export async function lugaresDelDocente(
  teacherId: string,
  sinGrupos: readonly number[] = [],
): Promise<{ total: number; porTipo: { particulares: number; cursos: number[] }; porGrupo: Map<number, number> }> {
  const [miembros, invitaciones, quitados] = await lugaresCrudos(teacherId, sinGrupos)
  const { particulares, cursos, porGrupo } = lugaresPorTipo(sinEjemplo(miembros), invitaciones, quitados)
  return { total: contarLugares(sinEjemplo(miembros), invitaciones, quitados), porTipo: { particulares, cursos }, porGrupo }
}

/** EQB28.2 · De una sola lectura: los lugares de cada grupo y los que entraron por código (lo que mira la entrada). */
export async function lugaresDeLosCursos(
  teacherId: string,
): Promise<{ porGrupo: Map<number, LugaresDeUnGrupo>; porCodigo: Map<number, number> }> {
  const [miembros, invitaciones, quitados] = await Promise.all([
    leerMiembros(teacherId),
    leerInvitaciones(teacherId),
    leerQuitadosCrudos(teacherId),
  ])
  const propios = sinEjemplo(miembros)
  return { porGrupo: lugaresPorGrupo(propios, invitaciones, quitados), porCodigo: lugaresPorTipo(propios, invitaciones, quitados).porGrupo }
}

/** AT3 · Los lugares de cada grupo del docente (los que entraron y los invitados sin entrar), con la regla del cupo. */
export async function lugaresPorGrupoDelDocente(teacherId: string): Promise<Map<number, LugaresDeUnGrupo>> {
  const [miembros, invitaciones, quitados] = await Promise.all([
    leerMiembros(teacherId),
    leerInvitaciones(teacherId),
    leerQuitadosCrudos(teacherId),
  ])
  return lugaresPorGrupo(sinEjemplo(miembros), invitaciones, quitados)
}

/**
 * AT3 · Los invitados que todavía no entraron, por grupo del docente: «invitado, todavía no entró».
 * Si quien llama ya leyó los miembros activos, los pasa y no se vuelven a leer.
 */
export async function invitadosSinEntrarPorGrupo(
  teacherId: string,
  yaLeidos?: { miembros?: MiembroCrudo[] },
): Promise<Map<number, { id: number; nombre: string; creadaEl: string }[]>> {
  const [miembros, invitaciones, quitados] = await Promise.all([
    yaLeidos?.miembros ?? leerMiembros(teacherId),
    leerInvitaciones(teacherId),
    leerQuitadosCrudos(teacherId),
  ])
  const porGrupo = new Map<number, { id: number; nombre: string; creadaEl: string }[]>()
  for (const i of invitacionesSinUsar(miembros, invitaciones, quitados)) {
    porGrupo.set(i.grupoId, [...(porGrupo.get(i.grupoId) ?? []), { id: i.id, nombre: i.nombre, creadaEl: i.creadaEl }])
  }
  return porGrupo
}

/** AY2 · Las invitaciones completas (con código del grupo y cuándo se crearon) que todavía no se usaron, de todos los grupos abiertos. */
export async function invitacionesSinUsarDelDocente(teacherId: string): Promise<InvitacionCruda[]> {
  const [miembros, invitaciones, quitados] = await Promise.all([leerMiembros(teacherId), leerInvitaciones(teacherId), leerQuitadosCrudos(teacherId)])
  return invitacionesSinUsar(sinEjemplo(miembros), invitaciones, quitados)
}

/**
 * AY3 · Los alumnos con examen de hoy a `dias` días, de las DOS fuentes de la fecha
 * (la preparación de la 051, en el miembro o la invitación, y la ficha de la 027), con el
 * tema más flojo sólo de los que sí tienen fecha. Es una lectura liviana (no arma «Mis alumnos»):
 * la usan la campanita y el mail de examen cercano. Cada fuente que falta (columna o tabla
 * inexistente) se da por vacía.
 */
/** AY3 · Hasta a cuántos alumnos se les busca el tema más flojo (los de examen más cercano): cuida la lectura de intentos. */
export const TOPE_DE_TEMAS_DE_EXAMEN = 10

export async function leerExamenesCercanos(
  teacherId: string,
  ahora: Date,
  dias = 7,
  /** Las invitaciones sin usar, si quien llama ya las leyó (no se vuelven a leer). */
  yaLeidas?: InvitacionCruda[],
): Promise<AlumnoParaExamen[]> {
  const hoy = hoyArgentino(ahora)
  const hasta = sumarDias(hoy, dias)
  const sinFuente = (error: unknown) => faltaLaColumna(error) || faltaLa027(error)
  const leer = async (consulta: () => Promise<Fila[]>): Promise<Fila[]> => {
    try {
      return await consulta()
    } catch (error) {
      if (sinFuente(error)) return []
      throw error
    }
  }

  const [miembros, invitaciones, fichas] = await Promise.all([
    leer(
      async () =>
        (await sql`
          SELECT m.user_id, m.display_name, m.fecha_examen::text AS fecha, c.teacher_program_id AS materia_id
          FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
          WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND m.status = 'active' AND m.user_id <> ${teacherId}
            AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
            AND m.fecha_examen >= ${hoy}::date AND m.fecha_examen <= ${hasta}::date
        `) as Fila[],
    ),
    leer(
      async () =>
        (await sql`
          SELECT i.id, i.nombre, i.fecha_examen::text AS fecha
          FROM classroom_invitations i JOIN classrooms c ON c.id = i.classroom_id
          WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
            AND i.fecha_examen >= ${hoy}::date AND i.fecha_examen <= ${hasta}::date
        `) as Fila[],
    ),
    leer(
      async () =>
        (await sql`
          SELECT f.user_id, f.invitation_id, f.fecha_examen::text AS fecha,
                 COALESCE(
                   (SELECT m.display_name FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
                    WHERE m.user_id = f.user_id AND c.teacher_id = f.teacher_id AND c.status = 'open' AND m.status = 'active' ORDER BY m.joined_at DESC LIMIT 1),
                   (SELECT i.nombre FROM classroom_invitations i WHERE i.id = f.invitation_id)
                 ) AS nombre,
                 -- EQC8.5: la materia de la ficha si la cursa; si no, la única que cursa (igual que el calendario).
                 (SELECT CASE
                           WHEN bool_or(c.teacher_program_id = f.materia_id) THEN f.materia_id
                           WHEN COUNT(DISTINCT c.teacher_program_id) = 1 THEN MIN(c.teacher_program_id)
                         END
                    FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
                   WHERE m.user_id = f.user_id AND c.teacher_id = f.teacher_id AND c.status = 'open' AND m.status = 'active') AS materia_id
          FROM fichas_alumno f
          WHERE f.teacher_id = ${teacherId} AND f.fecha_examen >= ${hoy}::date AND f.fecha_examen <= ${hasta}::date
        `) as Fila[],
    ),
  ])

  const porClave = new Map<string, { clave: string; nombre: string; userId: string | null; invitacionId: number | null; fechas: Set<string>; materias: Map<string, Set<number>> }>()
  const sumar = (userId: string | null, invitacionId: number | null, nombre: unknown, fecha: unknown, materia?: unknown) => {
    if (!fecha || !nombre) return
    const clave = userId ? `alumno-${userId}` : `invitacion-${invitacionId}`
    const actual = porClave.get(clave) ?? { clave, nombre: String(nombre), userId, invitacionId, fechas: new Set<string>(), materias: new Map<string, Set<number>>() }
    const dia = String(fecha).slice(0, 10)
    actual.fechas.add(dia)
    if (materia != null) actual.materias.set(dia, (actual.materias.get(dia) ?? new Set<number>()).add(Number(materia)))
    porClave.set(clave, actual)
  }
  for (const f of miembros) sumar(String(f.user_id), null, f.display_name, f.fecha, f.materia_id)
  for (const f of invitaciones) sumar(null, Number(f.id), f.nombre, f.fecha)
  for (const f of fichas) sumar(f.user_id ? String(f.user_id) : null, f.invitation_id ? Number(f.invitation_id) : null, f.nombre, f.fecha, f.materia_id)
  if (porClave.size === 0) return []

  // Las invitaciones ya usadas (entró un alumno con ese nombre) no cuentan como «sin entrar».
  const hayInvitaciones = [...porClave.values()].some((a) => !a.userId)
  const sinUsar = hayInvitaciones ? new Set((yaLeidas ?? (await invitacionesSinUsarDelDocente(teacherId))).map((i) => i.id)) : new Set<number>()
  const alumnos = [...porClave.values()].filter((a) => a.userId || (a.invitacionId !== null && sinUsar.has(a.invitacionId)))

  // El tema más flojo, sólo de los que entraron y, de ellos, de los 10 con el examen más cercano.
  const proximo = (a: { fechas: Set<string> }) => [...a.fechas].sort()[0] ?? ''
  const temas = new Map<string, string | null>()
  // EQD1.3: el nombre de cada curso, una sola vez, para que quien repite no pierda lo del curso anterior.
  const nombres = new Map(alumnos.some((a) => a.userId) ? (await leerMateriasDelDocente(teacherId)).map((m) => [m.id, m.nombre]) : [])
  await Promise.all(
    alumnos
      .filter((a) => a.userId)
      .sort((a, b) => proximo(a).localeCompare(proximo(b)))
      .slice(0, TOPE_DE_TEMAS_DE_EXAMEN)
      .map(async (a) => {
        const deAlumno = (await leerTemas(teacherId, a.userId)).get(a.userId as string) ?? []
        // EQC8.5: el tema, de la materia del examen más cercano; sin saber cuál es, ninguno.
        const materias = [...(a.materias.get(proximo(a)) ?? [])]
        temas.set(a.userId as string, temaMasFlojoDe(materias.flatMap((id) => temasDeMateria(deAlumno, id, nombres.get(id))))?.tema ?? null)
      }),
  )

  return alumnos.map((a) => ({
    clave: a.clave,
    nombre: a.nombre,
    href: a.userId ? `/teacher/alumnos/${encodeURIComponent(a.userId)}` : `/teacher/alumnos/invitacion/${a.invitacionId}`,
    fechas: [...a.fechas],
    tema: a.userId ? (temas.get(a.userId) ?? null) : null,
    pendiente: !a.userId,
  }))
}

/** AT3 · Los invitados de un grupo que todavía no entraron; lee sólo ese grupo. */
export async function invitadosSinEntrarDelGrupo(teacherId: string, grupoId: number): Promise<{ id: number; nombre: string; creadaEl?: string }[]> {
  const [miembros, invitaciones, quitados] = await Promise.all([
    leerMiembros(teacherId, grupoId),
    leerInvitaciones(teacherId, grupoId),
    leerQuitadosCrudos(teacherId, grupoId),
  ])
  return invitacionesSinUsar(miembros, invitaciones, quitados).map((i) => ({ id: i.id, nombre: i.nombre, creadaEl: i.creadaEl }))
}

/** AE4 · Un examen de un alumno: qué prepara y para cuándo, y de qué materia (la del grupo). */
export interface ExamenDeAlumno {
  preparacion: Preparacion
  materiaId: number
  materia: string
}

export interface MisAlumnos {
  /** AE4: cada fila lleva qué prepara y para cuándo (051); `contexto` ya es la etiqueta cuando hay. */
  alumnos: (FilaAlumno & { preparacion: Preparacion | null; examenes: ExamenDeAlumno[] })[]
  /** J1: los que el docente quitó, para volver a sumarlos. */
  quitados: FilaQuitado[]
  sugerencia: Sugerencia | null
  resumen: ResumenAlumnos
  /** Las materias del docente, para elegir a cuál sumar a un alumno nuevo. Nivel y año, para H6. */
  materias: { id: number; nombre: string; nivel: string | null; grado: string | null; pendiente: boolean }[]
  /** AE2: si la 051 corrió; sin ella «Otra materia» no aparece en el modal. */
  hayLa051: boolean
}

/** Las materias activas del docente, con nivel y año, para validar un alta. */
export async function leerMateriasDelDocente(teacherId: string): Promise<MateriaDelDocente[]> {
  const filas = (await sql`
    SELECT id, subject_name, nivel, grado
    FROM teacher_programs
    WHERE user_id = ${teacherId} AND status = 'active'
    ORDER BY created_at ASC, id ASC
  `) as Fila[]
  return filas.map((fila) => ({
    id: Number(fila.id),
    nombre: String(fila.subject_name),
    nivel: NIVELES.includes(fila.nivel as Nivel) ? (fila.nivel as Nivel) : null,
    grado: typeof fila.grado === 'string' ? fila.grado : null,
  }))
}

/** Es sólo una lectura de la pantalla: si falla, sin la 051 (y al log), el listado no se cae. */
async function leerHayLa051(): Promise<boolean> {
  try {
    return await tieneLa051()
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/alumnos-docente-server', operation: 'leerHayLa051' })
    return false
  }
}

/**
 * AE4 · Qué prepara cada alumno (051), por clave de fila (`alumno-<userId>` o
 * `invitacion-<id>`). Un grupo es una materia: cada preparación sabe de cuál. Un
 * alumno con preparación en dos grupos tiene dos exámenes. Sin la 051, o si la
 * columna falta, vacío: el listado queda como antes.
 */
async function leerPreparaciones(teacherId: string): Promise<Map<string, ExamenDeAlumno[]>> {
  const mapa = new Map<string, ExamenDeAlumno[]>()
  if (!(await leerHayLa051())) return mapa
  const sumar = (clave: string, fila: Fila) => {
    const preparacion = preparacionDeFila(fila)
    if (!preparacion) return
    mapa.set(clave, [
      ...(mapa.get(clave) ?? []),
      { preparacion, materiaId: Number(fila.materia_id), materia: String(fila.subject_name) },
    ])
  }
  try {
    const [miembros, invitaciones] = await Promise.all([
      sql`
        SELECT m.user_id, m.preparacion, m.preparacion_otro, m.fecha_examen, p.id AS materia_id, p.subject_name
        FROM classroom_members m
        JOIN classrooms c ON c.id = m.classroom_id
        JOIN teacher_programs p ON p.id = c.teacher_program_id
        WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND m.status = 'active'
          AND (m.preparacion IS NOT NULL OR m.fecha_examen IS NOT NULL)
        ORDER BY m.joined_at ASC, m.id ASC
      ` as unknown as Promise<Fila[]>,
      sql`
        SELECT i.id, i.preparacion, i.preparacion_otro, i.fecha_examen, p.id AS materia_id, p.subject_name
        FROM classroom_invitations i
        JOIN classrooms c ON c.id = i.classroom_id
        JOIN teacher_programs p ON p.id = c.teacher_program_id
        WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
          AND (i.preparacion IS NOT NULL OR i.fecha_examen IS NOT NULL)
      ` as unknown as Promise<Fila[]>,
    ])
    for (const fila of miembros) sumar(`alumno-${String(fila.user_id)}`, fila)
    for (const fila of invitaciones) sumar(`invitacion-${Number(fila.id)}`, fila)
  } catch (error) {
    if (!faltaLaColumna(error)) throw error
    olvidarLa051()
    mapa.clear()
  }
  return mapa
}

/**
 * La materia de cada ficha (027), para el respaldo de la fecha del examen:
 * `alumno-<userId>` o `invitacion-<id>`. Sin la 027, vacío.
 */
async function leerMateriaDeFichas(teacherId: string): Promise<Map<string, number>> {
  const mapa = new Map<string, number>()
  try {
    const filas = (await sql`
      SELECT user_id, invitation_id, materia_id FROM fichas_alumno
      WHERE teacher_id = ${teacherId} AND materia_id IS NOT NULL
    `) as Fila[]
    for (const fila of filas) {
      const clave = fila.user_id ? `alumno-${String(fila.user_id)}` : `invitacion-${Number(fila.invitation_id)}`
      mapa.set(clave, Number(fila.materia_id))
    }
  } catch (error) {
    if (!faltaLa027(error)) throw error
  }
  return mapa
}

/** El examen más cercano (fecha de hoy en adelante); si ninguno tiene fecha por venir, el primero. */
function examenMasCercano(examenes: ExamenDeAlumno[], hoy: string): ExamenDeAlumno | null {
  const porVenir = examenes
    .filter((e) => e.preparacion.fecha !== null && e.preparacion.fecha >= hoy)
    .sort((a, b) => (a.preparacion.fecha! < b.preparacion.fecha! ? -1 : a.preparacion.fecha! > b.preparacion.fecha! ? 1 : 0))
  return porVenir[0] ?? examenes[0] ?? null
}

/**
 * LS314: si quien llama ya está leyendo los miembros activos (aunque no hayan llegado), pasa esa lectura y no se repite.
 */
export async function leerMisAlumnos(
  teacherId: string,
  ahora: Date = new Date(),
  yaLeidos?: { miembros?: Promise<MiembroCrudo[]> },
): Promise<MisAlumnos> {
  const [miembros, invitaciones, quitadosCrudos, temas, actividadFilas, mejoresTareas, semanaFilas, materiaFilas, preparaciones, materiaDeFichas] = await Promise.all([
    yaLeidos?.miembros ?? leerMiembros(teacherId),
    leerInvitaciones(teacherId),
    leerQuitadosCrudos(teacherId),
    leerTemas(teacherId),
    sql`
      SELECT att.user_id,
             MAX(att.completed_at) AS ultima_vez,
             COUNT(*)::int AS intentos,
             COUNT(*) FILTER (WHERE att.assignment_id IS NULL AND NOT ${fueDiagnostico('att')})::int AS practicas,
             -- EQB39.1: tareas distintas (como la planilla), no intentos.
             COUNT(DISTINCT att.assignment_id) FILTER (WHERE att.assignment_id IS NOT NULL AND NOT ${esDiagnostico('att', 'tq')})::int AS tareas_entregadas,
             -- AK3: la práctica (sin tarea) y las tareas (sin diagnósticos), cada una por su lado.
             COALESCE(SUM(att.correct_answers) FILTER (WHERE att.assignment_id IS NULL AND NOT ${fueDiagnostico('att')}), 0)::int AS correctas,
             COALESCE(SUM(att.total_questions - COALESCE(att.ungraded_answers, 0)) FILTER (WHERE att.assignment_id IS NULL AND NOT ${fueDiagnostico('att')}), 0)::int AS calificadas
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
      LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
      GROUP BY att.user_id
    ` as unknown as Promise<Fila[]>,
    // AK3: la mejor proporción de cada tarea (sin diagnósticos) por alumno, para la nota de tareas.
    sql`
      SELECT att.user_id, att.assignment_id,
             -- EQE2.1: la nota guardada (de 0 a 1), no los aciertos; sin nada calificado no cuenta.
             MAX(att.score / 10.0) FILTER (WHERE att.total_questions > COALESCE(att.ungraded_answers, 0)) AS mejor,
             -- EQB40.1b: para decir si la nota todavía puede cambiar (lib/nota-parcial.ts).
             COALESCE(SUM(att.ungraded_answers), 0)::int AS sin_calificar,
             MAX(att.score) FILTER (WHERE COALESCE(att.ungraded_answers, 0) = 0) AS mejor_completo,
             -- EQE2.1: lo más que puede quedar: los puntos de hoy (nota sobre lo corregido) más todo lo pendiente.
             MAX((att.score * (att.total_questions - att.ungraded_answers) + att.ungraded_answers * 10.0) / NULLIF(att.total_questions, 0)) FILTER (WHERE att.ungraded_answers > 0) AS tope_pendiente
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      JOIN classroom_assignments asg ON asg.id = att.assignment_id
      JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
        AND NOT ${esDiagnostico('att', 'tq')}
      GROUP BY att.user_id, att.assignment_id
    ` as unknown as Promise<Fila[]>,
    // EQB39.1: como el informe: tareas (no intentos), sin diagnósticos y sólo de miembros activos.
    sql`
      SELECT COUNT(DISTINCT (att.user_id, att.assignment_id))::int AS total
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      JOIN classroom_assignments asg ON asg.id = att.assignment_id
      JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId}
        AND c.status = 'open'
        AND NOT ${esDiagnostico('att', 'tq')}
        AND EXISTS (SELECT 1 FROM classroom_members m
                    WHERE m.classroom_id = c.id AND m.user_id = att.user_id AND m.status = 'active')
        AND att.user_id <> ${teacherId}
        AND att.completed_at >= NOW() - INTERVAL '7 days'
    ` as unknown as Promise<Fila[]>,
    sql`
      SELECT id, subject_name, nivel, grado,
             (CASE WHEN jsonb_typeof(units) = 'array' THEN jsonb_array_length(units) = 0 ELSE FALSE END) AS sin_programa
      FROM teacher_programs
      WHERE user_id = ${teacherId} AND status = 'active'
      ORDER BY created_at ASC, id ASC
    ` as unknown as Promise<Fila[]>,
    leerPreparaciones(teacherId),
    leerMateriaDeFichas(teacherId),
  ])

  const mejoresPorAlumno = new Map<string, number[]>()
  const porCorregirPorAlumno = new Map<string, number>()
  for (const fila of mejoresTareas) {
    const faltan = pendientesDeFila(fila)
    if (faltan > 0) porCorregirPorAlumno.set(String(fila.user_id), (porCorregirPorAlumno.get(String(fila.user_id)) ?? 0) + faltan)
    if (fila.mejor === null || fila.mejor === undefined) continue
    mejoresPorAlumno.set(String(fila.user_id), [...(mejoresPorAlumno.get(String(fila.user_id)) ?? []), Number(fila.mejor)])
  }
  const actividad: ActividadCruda[] = actividadFilas.map((fila) => ({
    userId: String(fila.user_id),
    ultimaVez: fila.ultima_vez ? new Date(fila.ultima_vez as string).toISOString() : null,
    intentos: Number(fila.intentos),
    tareasEntregadas: Number(fila.tareas_entregadas),
    correctas: Number(fila.correctas),
    calificadas: Number(fila.calificadas),
    practicas: Number(fila.practicas ?? 0),
    notaDeTareas: notaDeProporciones(mejoresPorAlumno.get(String(fila.user_id)) ?? []),
    ...(porCorregirPorAlumno.has(String(fila.user_id)) ? { porCorregir: porCorregirPorAlumno.get(String(fila.user_id)) } : {}),
  }))

  // El resumen se arma sólo con los alumnos que siguen en el listado: lo que
  // practicó el propio docente probando su grupo no cuenta.
  const enListado = new Set(miembros.map((miembro) => miembro.userId))
  const temasDeAlumnos = new Map([...temas].filter(([userId]) => enListado.has(userId)))

  const fichas = await leerResumenDeFichas(teacherId)
  const filas = armarFilas(miembros, invitaciones, actividad, temasDeAlumnos, quitadosCrudos)
  // K8: sólo de los que no tienen intentos en los grupos hace falta saber si respondieron en otro lado.
  const sinIntentosAca = filas.filter((fila) => fila.userId && fila.intentos === 0).map((fila) => fila.userId as string)
  const respondieron = await respondieronAlgunaVez(sinIntentosAca)
  const hoy = hoyArgentino(ahora)
  const alumnos = filas.map((fila) => {
    const conLaFicha = conFicha(
      { ...fila, respondioAlgunaVez: fila.intentos > 0 || (fila.userId !== null && respondieron.has(fila.userId)) },
      fichas,
    )
    // AE4: qué prepara (051) reemplaza al contexto viejo; sin eso, queda lo de siempre.
    // La fecha que manda es la de la preparación; sin ella, la de la ficha (027), con la
    // materia de la ficha si la tiene y, si no, la primera del alumno.
    const fechaDeLaFicha = conLaFicha.fechaExamen
    // El respaldo aplica a UN solo examen: el de la materia de la ficha; sin ella, el único
    // grupo del alumno; con varios grupos y sin dato, un examen sin materia (no se adivina).
    const materiaDeLaFicha = materiaDeFichas.get(fila.clave)
    const materiaDelRespaldo =
      fila.materias.find((m) => m.id === materiaDeLaFicha) ?? (fila.materias.length === 1 ? fila.materias[0] : null)
    let examenes: ExamenDeAlumno[] = preparaciones.get(fila.clave) ?? []
    if (fechaDeLaFicha) {
      const hayFecha = examenes.some((e) => e.preparacion.fecha)
      const delRespaldo = materiaDelRespaldo ? examenes.find((e) => e.materiaId === materiaDelRespaldo.id) : undefined
      if (delRespaldo && !delRespaldo.preparacion.fecha) {
        examenes = examenes.map((e) =>
          e === delRespaldo ? { ...e, preparacion: { ...e.preparacion, fecha: fechaDeLaFicha } } : e,
        )
      } else if (!delRespaldo && !hayFecha) {
        examenes = [
          ...examenes,
          {
            preparacion: { tipo: null, otro: '', fecha: fechaDeLaFicha },
            materiaId: materiaDelRespaldo?.id ?? 0,
            materia: materiaDelRespaldo?.nombre ?? '',
          },
        ]
      }
    }
    const elegido = examenMasCercano(examenes, hoy)
    const etiqueta = elegido?.preparacion.tipo ? etiquetaDePreparacion(elegido.preparacion, null) : null
    return {
      ...conLaFicha,
      contexto: etiqueta ?? conLaFicha.contexto,
      fechaExamen: elegido?.preparacion.fecha ?? fechaDeLaFicha,
      preparacion: elegido && (elegido.preparacion.tipo || elegido.preparacion.fecha) ? elegido.preparacion : null,
      examenes,
    }
  })

  return {
    alumnos,
    quitados: armarQuitados(quitadosCrudos, enListado),
    sugerencia: elegirSugerencia(alumnos, ahora),
    resumen: resumir(temasDeAlumnos, Number(semanaFilas[0]?.total ?? 0)),
    hayLa051: await leerHayLa051(),
    materias: materiaFilas.map((fila) => ({
      id: Number(fila.id),
      nombre: String(fila.subject_name),
      nivel: typeof fila.nivel === 'string' ? fila.nivel : null,
      grado: typeof fila.grado === 'string' ? fila.grado : null,
      pendiente: fila.sin_programa === true,
    })),
  }
}

export interface IntentoDeAlumno {
  id: number
  /** El título de la tarea, o null si fue práctica libre dentro del grupo. */
  tarea: string | null
  /** AS8b · La tarea guardada (`teacher_quizzes.id`) de la que salió; null en la práctica libre. */
  tareaId: number | null
  materia: string
  temas: string[]
  correctas: number
  calificadas: number
  sinCalificar: number
  /** EQE2.1: la nota guardada del intento (`score`): con puntajes parciales no sale de los aciertos. */
  nota?: number
  /** C444 · Cuántas de este intento salen en «Lo que erró» (`erradaALaVista`). */
  erradasALaVista?: number
  completadoEl: string
  /** AK3 · Con tarea (`assignment_id`): es evaluación. Sin tarea, práctica. */
  deTarea: boolean
  /** AK3 · La tarea es un diagnóstico: no es nota ni práctica. */
  diagnostico: boolean
  /** AK3 · La tarea (`assignment_id`): de cada una cuenta el mejor intento para la nota. */
  asignacionId: number | null
  /** EQD1.3: la materia del grupo donde se hizo (`materia` puede ser un nombre viejo). */
  materiaDelGrupo?: string
  /** AS3b · En cuántas preguntas de la tarea pidió pista (sin la 063 o sin pistas, null). */
  pistas?: { pidio: number; de: number } | null
}

export interface ErrorRecurrente {
  /** `student_misconceptions.id`: lo que el docente usa para marcarlo «Ya lo superó». */
  id: number
  tema: string
  /** EQC8.4 · La materia del error y el grupo de ESA materia (para «Ya lo superó»); null si no está en un grupo de ella. */
  materia: string
  grupoId: number | null
  /** BD1 · La lectura para la docente (`lecturaDelError`): habla del razonamiento, en tercera persona. */
  diagnostico: string
  detectadoEl: string
}

export interface FichaAlumno {
  userId: string
  nombre: string
  /** Texto escrito por el docente, o vacío si todavía no escribió nada. */
  contexto: string
  sinCuenta: boolean
  materias: { id: number; nombre: string }[]
  ultimaVez: string | null
  temas: TemaDeAlumno[]
  intentos: IntentoDeAlumno[]
  /** AK3 · Todo lo que hizo en estos grupos, separado en «Nota de tareas» y «Práctica». Nunca un promedio de las dos. */
  poblaciones: DosPoblaciones
  /** AK3 · El tema de la práctica en el que más mejoró, si se puede decir. */
  temaQueMejoro: string | null
  errores: ErrorRecurrente[]
  /** AQ4: un grupo del docente donde está el alumno; la ruta de «Ya lo superó» pide uno. */
  grupoParaMarcar: number | null
  /** EQC8.4 · Todos los grupos de este docente donde está. */
  grupos: number[]
  /** LS6 · La tarea más reciente que tiene sin hacer (para «Recordarle»); null si no tiene pendientes. */
  tareaPendiente?: { tarea: string; hasta: string | null; codigo: string; classroomId: number; otras?: { tarea: string; hasta: string | null }[] } | null
}

/**
 * LS6 · La tarea más reciente que el alumno tiene sin empezar, para «Recordarle».
 * Abierta ahora, sin plazo vencido, que no sea diagnóstico y de un grupo abierto de este docente.
 * A quién va la decide la misma regla que la lista del alumno (`visibleParaAlumno`, con la 052
 * detrás de `conDestinatarios`): una tarea para otros alumnos no cuenta.
 */
export async function leerTareaPendiente(teacherId: string, userId: string): Promise<FichaAlumno['tareaPendiente']> {
  // EQE6.1: también la que ya cerró pero esa persona tiene su propio plazo.
  const conPlazo = (await plazosPropiosVigentes({ userId })).map((p) => p.assignmentId)
  const leidas = (await sql`
    SELECT a.id, q.title, a.due_at, c.join_code, c.id AS classroom_id, c.teacher_program_id AS materia_id,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN classroom_assignments a ON a.classroom_id = c.id
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND m.status = 'active' AND m.user_id = ${userId}
      AND COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') <> 'diagnostico'
      AND (a.opens_at IS NULL OR a.opens_at <= NOW())
      AND (a.due_at IS NULL OR a.due_at >= NOW() OR a.id = ANY(${conPlazo}::int[]))
      AND NOT EXISTS (SELECT 1 FROM quiz_attempts att WHERE att.assignment_id = a.id AND att.user_id = m.user_id)
    ORDER BY a.created_at DESC, a.id DESC
  `) as Fila[]
  const candidatas = conPlazo.length > 0 ? await conIntentosDeMas(leidas, userId) : leidas
  const visibles = (await conDestinatarios(candidatas)).filter((fila) => visibleParaAlumno(destinatarioDeFila(fila), userId))
  const fila = visibles[0]
  if (!fila) return null
  const hasta = (f: (typeof visibles)[number]) => (f.due_at ? new Date(f.due_at as string).toISOString() : null)
  // EQC9.3 · De cada otra materia, su pendiente más reciente: el mensaje las nombra juntas.
  const materias = new Set([Number(fila.materia_id)])
  const otras: { tarea: string; hasta: string | null }[] = []
  for (const f of visibles) {
    if (materias.has(Number(f.materia_id))) continue
    materias.add(Number(f.materia_id))
    otras.push({ tarea: String(f.title), hasta: hasta(f) })
  }
  return { tarea: String(fila.title), hasta: hasta(fila), codigo: String(fila.join_code), classroomId: Number(fila.classroom_id), ...(otras.length ? { otras } : {}) }
}

/** La ficha de un alumno, o null si no es alumno de ese docente. */
export async function leerFichaAlumno(teacherId: string, userId: string): Promise<FichaAlumno | null> {
  // LS315 (P7): sólo las membresías de ese alumno, filtradas en SQL (antes se leían las de todos los alumnos del docente).
  const membresias = await leerMiembros(teacherId, null, userId)
  if (membresias.length === 0) return null

  const materias = [...new Map(membresias.map((m) => [m.materiaId, { id: m.materiaId, nombre: m.materia }])).values()]
  const nombresDeMaterias = materias.map((materia) => materia.nombre)

  // BM2e: pistas, tarea pendiente e invitaciones no dependen de las otras lecturas: salen todas juntas (antes iban en fila).
  const [temas, intentoFilas, todosLosIntentos, respuestasDePractica, errorFilas, pistasLeidas, pendienteLeida, invitaciones] = await Promise.all([
    leerTemas(teacherId, userId),
    sql`
      SELECT att.id, att.subject, att.topics, att.correct_answers, att.total_questions,
             COALESCE(att.ungraded_answers, 0) AS sin_calificar, att.completed_at,
             q.title AS tarea, a.teacher_quiz_id AS tarea_id, att.assignment_id, att.score,
             (att.assignment_id IS NOT NULL) AS de_tarea,
             ${esDiagnostico('att', 'q')} AS es_diagnostico,
             p.subject_name AS materia_del_grupo,
             (SELECT COUNT(*) FROM quiz_answers ans WHERE ans.quiz_attempt_id = att.id AND ${erradaALaVista('ans')})::int AS erradas_a_la_vista
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      LEFT JOIN teacher_programs p ON p.id = c.teacher_program_id
      LEFT JOIN classroom_assignments a ON a.id = att.assignment_id
      LEFT JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND att.user_id = ${userId}
      ORDER BY att.completed_at DESC
      LIMIT 50
    ` as unknown as Promise<Fila[]>,
    // AK3: el resumen sale de TODOS los intentos, no de los 50 que lista la planilla.
    sql`
      SELECT att.assignment_id, att.score, att.total_questions, att.correct_answers, COALESCE(att.ungraded_answers, 0) AS sin_calificar, att.completed_at,
             (att.assignment_id IS NOT NULL) AS de_tarea,
             ${esDiagnostico('att', 'q')} AS es_diagnostico
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      LEFT JOIN classroom_assignments a ON a.id = att.assignment_id
      LEFT JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND att.user_id = ${userId}
    ` as unknown as Promise<Fila[]>,
    // AK3: las respuestas de la práctica (sin tarea), para decir en qué tema mejoró.
    sql`
      SELECT ans.topic_name, ans.is_correct, att.completed_at, p.subject_name AS materia_del_grupo
      FROM quiz_answers ans
      JOIN quiz_attempts att ON att.id = ans.quiz_attempt_id
      JOIN classrooms c ON c.id = att.classroom_id
      LEFT JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND att.user_id = ${userId}
        AND att.assignment_id IS NULL AND NOT ${fueDiagnostico('att')} AND ans.is_correct IS NOT NULL AND ans.topic_name <> ''
      ORDER BY att.completed_at DESC
      LIMIT 2000
    ` as unknown as Promise<Fila[]>,
    // Sólo los de las materias de este docente, y sólo los que siguen abiertos.
    // LS279b: y sólo los que nacieron en un grupo de ESTE docente (otro con una materia del mismo nombre no se los ve).
    leerErroresDelAlumno({ userId, docenteId: teacherId, materias: nombresDeMaterias, soloAbiertos: true, conPista: false, limite: 8 }) as unknown as Promise<Fila[]>,
    // AS3b: las pistas que pidió en cada tarea. Sin la 063 (o si falla) no hay nada que mostrar.
    pistasDelAlumno(teacherId, userId).catch((error) => {
      captureRouteFailure(error, { endpoint: 'leerFichaAlumno', operation: 'pistas' })
      return [] as Awaited<ReturnType<typeof pistasDelAlumno>>
    }),
    // LS6: la tarea abierta, sin plazo vencido, que el alumno todavía no empezó. Si la lectura falla, no hay botón.
    leerTareaPendiente(teacherId, userId).catch((error) => {
      captureRouteFailure(error, { endpoint: 'leerFichaAlumno', operation: 'pendiente' })
      return null as FichaAlumno['tareaPendiente']
    }),
    leerInvitaciones(teacherId),
  ])

  const pistasPorTarea = new Map<number, number>()
  for (const t of pistasLeidas) pistasPorTarea.set(t.assignmentId, t.preguntas.length)
  const tareaPendiente = pendienteLeida

  const intentos: IntentoDeAlumno[] = intentoFilas.map((fila) => {
    const sinCalificar = Number(fila.sin_calificar)
    return {
      id: Number(fila.id),
      tarea: fila.tarea ? String(fila.tarea) : null,
      tareaId: fila.tarea_id === null || fila.tarea_id === undefined ? null : Number(fila.tarea_id),
      materia: String(fila.subject),
      temas: Array.isArray(fila.topics) ? fila.topics.map(String) : [],
      correctas: Number(fila.correct_answers),
      ...(fila.score === null || fila.score === undefined ? {} : { nota: Number(fila.score) }),
      calificadas: Number(fila.total_questions) - sinCalificar,
      sinCalificar,
      erradasALaVista: Number(fila.erradas_a_la_vista ?? 0),
      completadoEl: new Date(fila.completed_at as string).toISOString(),
      deTarea: fila.de_tarea === true,
      diagnostico: fila.es_diagnostico === true,
      asignacionId: fila.assignment_id === null || fila.assignment_id === undefined ? null : Number(fila.assignment_id),
      ...(typeof fila.materia_del_grupo === 'string' ? { materiaDelGrupo: fila.materia_del_grupo } : {}),
      pistas:
        fila.assignment_id !== null && fila.assignment_id !== undefined && pistasPorTarea.get(Number(fila.assignment_id))
          ? { pidio: Math.min(pistasPorTarea.get(Number(fila.assignment_id))!, Number(fila.total_questions)), de: Number(fila.total_questions) }
          : null,
    }
  })
  const poblaciones = separar(
    todosLosIntentos.map((fila) => ({
      deTarea: fila.de_tarea === true,
      diagnostico: fila.es_diagnostico === true,
      asignacionId: fila.assignment_id === null || fila.assignment_id === undefined ? null : Number(fila.assignment_id),
      ejercicios: Number(fila.total_questions),
      correctas: Number(fila.correct_answers),
      ...(fila.score === null || fila.score === undefined ? {} : { nota: Number(fila.score) }),
      calificadas: Number(fila.total_questions) - Number(fila.sin_calificar),
      completadoEl: new Date(fila.completed_at as string).toISOString(),
    })),
  )

  const fila = armarFilas(membresias, invitaciones, [], new Map())[0]
  const contextoEscrito = membresias.find((m) => m.contexto?.trim())?.contexto?.trim() ?? ''

  const temasDelAlumno = conMateriaSiHaceFalta(temas.get(userId) ?? [], nombresDeMaterias)
  // EQD1.3: con más de una materia, «en qué mejoró» también es de una.
  const variasMaterias = temasDelAlumno.some((t) => t.materia)
  const escritas = [...nombresDeMaterias]
  /** La misma materia escrita distinto es una: se usa la primera grafía. */
  const comoSeEscribe = (nombre: string | null): string | null => {
    if (!nombre) return null
    const ya = escritas.find((otra) => !hayVariasMaterias([otra, nombre]))
    if (!ya) escritas.push(nombre)
    return ya ?? nombre
  }

  return {
    userId,
    nombre: membresias[0].nombre,
    // La fila ya resolvió si hereda el contexto de una invitación; si lo que
    // muestra es sólo la materia (nadie escribió nada), acá va vacío.
    contexto: contextoEscrito || (fila.contexto !== nombresDeMaterias.join(' · ') ? fila.contexto : ''),
    sinCuenta: membresias[0].esInvitadoSinCuenta,
    materias,
    ultimaVez: intentos[0]?.completadoEl ?? null,
    temas: temasDelAlumno,
    intentos,
    poblaciones,
    temaQueMejoro:
      temaQueMasMejoro(
        respuestasDePractica.map((f) => ({ tema: TEMA_CON_MATERIA(String(f.topic_name), variasMaterias ? comoSeEscribe(f.materia_del_grupo as string | null) : null), correcta: f.is_correct === true, completadoEl: new Date(f.completed_at as string).toISOString() })),
      )?.tema ?? null,
    grupoParaMarcar: membresias[0]?.grupoId ?? null,
    grupos: membresias.map((m) => m.grupoId),
    tareaPendiente,
    errores: errorFilas.map((error) => ({
      id: Number(error.id),
      tema: String(error.topic_name),
      materia: String(error.subject ?? ''),
      // La misma comparación que hace la ruta que marca (sin mayúsculas ni espacios de más).
      grupoId: membresias.find((m) => m.materia.trim().toLowerCase() === String(error.subject ?? '').trim().toLowerCase())?.grupoId ?? null,
      // BD1: la pista del alumno (`tip`) no es para la docente; se lee la etiqueta de la confusión, en tercera persona.
      diagnostico: lecturaDelError({ tema: String(error.topic_name), tipo: String(error.misconception_type ?? '') }),
      detectadoEl: new Date(error.created_at as string).toISOString(),
    })),
  }
}

export const LARGO_MAXIMO_CONTEXTO = 120

/** Guarda qué prepara el alumno, en todos los grupos de ese docente donde está. Devuelve si tocó alguna fila. */
export async function guardarContexto(teacherId: string, userId: string, contexto: string): Promise<boolean> {
  const filas = (await sql`
    UPDATE classroom_members m
    SET contexto = ${contexto || null}, updated_at = NOW()
    FROM classrooms c
    WHERE c.id = m.classroom_id
      AND c.teacher_id = ${teacherId}
      AND m.user_id = ${userId}
      AND m.status = 'active'
    RETURNING m.id
  `) as Fila[]
  return filas.length > 0
}

/** Borra una invitación, sólo si es de un grupo de ese docente. */
export async function borrarInvitacion(teacherId: string, invitacionId: number): Promise<boolean> {
  const filas = (await sql`
    DELETE FROM classroom_invitations i
    USING classrooms c
    WHERE c.id = i.classroom_id AND c.teacher_id = ${teacherId} AND i.id = ${invitacionId}
    RETURNING i.id
  `) as Fila[]
  return filas.length > 0
}

// ─── Quitar y volver a sumar (J1) ─────────────────────────────────────────────

/**
 * Quita a un alumno de TODOS los grupos de ese docente. Es reversible: la fila
 * de `classroom_members` queda con `status = 'removed'` y sus intentos, errores
 * y dominio no se tocan. Si vuelve —con "Volver a sumar" o entrando otra vez
 * con el link—, vuelve con su historia.
 *
 * Sin la 027, el mismo UPDATE sin `removed_at`: queda `updated_at`, que es lo
 * que se lee en su lugar. Devuelve cuántas membresías quitó.
 */
export async function quitarAlumno(teacherId: string, userId: string): Promise<number> {
  try {
    const filas = (await sql`
      UPDATE classroom_members m
      SET status = 'removed', removed_at = NOW(), updated_at = NOW()
      FROM classrooms c
      WHERE c.id = m.classroom_id AND c.teacher_id = ${teacherId}
        AND m.user_id = ${userId} AND m.user_id <> ${teacherId} AND m.status = 'active'
      RETURNING m.id
    `) as Fila[]
    return await conInformesRevocados(teacherId, userId, filas.length)
  } catch (error) {
    if (!esColumnaInexistente(error)) throw error
    const filas = (await sql`
      UPDATE classroom_members m
      SET status = 'removed', updated_at = NOW()
      FROM classrooms c
      WHERE c.id = m.classroom_id AND c.teacher_id = ${teacherId}
        AND m.user_id = ${userId} AND m.user_id <> ${teacherId} AND m.status = 'active'
      RETURNING m.id
    `) as Fila[]
    return await conInformesRevocados(teacherId, userId, filas.length)
  }
}

/** LS328b · Si se quitó a alguien, sus links del informe para la familia se revocan. Nunca tumba el quitar. */
async function conInformesRevocados(teacherId: string, userId: string, quitadas: number): Promise<number> {
  if (quitadas > 0) await revocarInformesDelQuitado(teacherId, userId)
  return quitadas
}

/**
 * De esa lista, los que nunca respondieron nada en los grupos del docente. Se
 * vuelve a mirar acá: si entre que el docente vio la lista y confirmó alguien
 * respondió, a ese no se lo quita.
 */
export async function filtrarSinRespuestas(teacherId: string, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return []
  // K8: el mismo criterio que el listado: nunca respondió NADA en MaestrIA.
  // Antes miraba sólo los intentos dentro de los grupos (quiz_attempts.classroom_id)
  // y se llevaba a alumnos que sí habían practicado.
  // LS278: sólo cuenta quien es alumno activo de un grupo de ESTE docente; un id ajeno no entra.
  const propios = (await sql`
    SELECT DISTINCT m.user_id FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    WHERE c.teacher_id = ${teacherId} AND m.status = 'active' AND m.user_id <> ${teacherId}
      AND m.user_id = ANY(${userIds})
  `) as Fila[]
  const delDocente = new Set(propios.map((fila) => String(fila.user_id)))
  const candidatos = userIds.filter((userId) => delDocente.has(userId))
  if (candidatos.length === 0) return []
  const conIntentos = (await sql`
    SELECT DISTINCT att.user_id FROM quiz_attempts att WHERE att.user_id = ANY(${candidatos})
  `) as Fila[]
  const respondieron = new Set(conIntentos.map((fila) => String(fila.user_id)))
  return candidatos.filter((userId) => !respondieron.has(userId))
}

/** K8: de estos alumnos, los que respondieron algo en MaestrIA alguna vez (en cualquier grupo o por su cuenta). */
async function respondieronAlgunaVez(userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set()
  const filas = (await sql`
    SELECT DISTINCT user_id FROM quiz_attempts WHERE user_id = ANY(${userIds})
  `) as Fila[]
  return new Set(filas.map((fila) => String(fila.user_id)))
}

/**
 * Vuelve a sumar a un alumno quitado: sus membresías quitadas en los grupos
 * abiertos del docente pasan a `active`. El cupo del plan lo mira quien llama:
 * vuelve a ocupar un lugar. Devuelve cuántas reactivó.
 */
export async function volverASumarAlumno(teacherId: string, userId: string): Promise<number> {
  try {
    const filas = (await sql`
      UPDATE classroom_members m
      SET status = 'active', removed_at = NULL, updated_at = NOW()
      FROM classrooms c
      WHERE c.id = m.classroom_id AND c.teacher_id = ${teacherId} AND c.status = 'open'
        AND m.user_id = ${userId} AND m.status = 'removed'
      RETURNING m.id
    `) as Fila[]
    return filas.length
  } catch (error) {
    if (!esColumnaInexistente(error)) throw error
    const filas = (await sql`
      UPDATE classroom_members m
      SET status = 'active', updated_at = NOW()
      FROM classrooms c
      WHERE c.id = m.classroom_id AND c.teacher_id = ${teacherId} AND c.status = 'open'
        AND m.user_id = ${userId} AND m.status = 'removed'
      RETURNING m.id
    `) as Fila[]
    return filas.length
  }
}

/**
 * J2: la fila toma de la ficha la fecha del examen y, si el docente escribió
 * observaciones, las usa como línea de "qué prepara" (es donde quedó el
 * `contexto` viejo). La ficha propia del alumno gana a la de su invitación.
 */
function conFicha(
  fila: FilaAlumno,
  fichas: Awaited<ReturnType<typeof leerResumenDeFichas>>,
): FilaAlumno {
  const ficha =
    (fila.userId ? fichas.porAlumno.get(fila.userId) : undefined) ??
    (fila.invitacionId !== null ? fichas.porInvitacion.get(fila.invitacionId) : undefined)
  if (!ficha) return fila
  const primeraLinea = ficha.observaciones.split(/\r?\n/)[0]?.trim()
  return { ...fila, fechaExamen: ficha.fechaExamen, contexto: primeraLinea || fila.contexto }
}
