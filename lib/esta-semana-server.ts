import { temasDe } from '@/lib/temas-seleccionados'
import { esDiagnostico } from '@/lib/fue-diagnostico-sql'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { notaDeProporciones } from '@/lib/dos-poblaciones'
import { cantidadDeDestinatarios, destinatarioDeFila, esDelGrupo, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { destinoDeVerQuien } from '@/lib/revision-del-alumno'
import { contarTareasPorAlumno, entregasPorTarea, vencidasSinEntregar, type EntregasDeUnaTarea, type TareaVencida, type TareasDeUnAlumno } from '@/lib/tareas-por-alumno'
import { avisoDeProgramaPendiente } from '@/lib/materia-pendiente'
import { sinFrasesRepetidas } from '@/lib/esta-semana'
import { etiquetarNombres } from '@/lib/nombres-cortos'
import { DIAS_A_LA_VISTA, diasHasta, fraseDeExamenCercano, type Preparacion } from '@/lib/preparacion'
import { AGREGAR_ALUMNO } from '@/lib/textos'
import { materiaDelTemaFlojo } from '@/lib/alumnos-docente'
import { invitadosSinEntrarPorGrupo, leerMiembros, leerMisAlumnos } from '@/lib/alumnos-docente-server'
import { contarParaCorregir } from '@/lib/correcciones-server'
import { contarCortasParaRevisar } from '@/lib/cortas-revisadas-server'
import { leerRindiendoAhora } from '@/lib/rindiendo-ahora-server'
import type { RindiendoAhora } from '@/lib/rindiendo-ahora'
import { leerModalidad } from '@/lib/modalidad-server'
import { armarNotasBajas, type TareaConNotaBaja } from '@/lib/notas-bajas'
import { masErradasDeLaTarea } from '@/lib/preguntas-de-la-tarea-server'
import { MINIMO_DE_ALUMNOS } from '@/lib/preguntas-de-la-tarea'
import type { TareaQueCerro } from '@/lib/inicio-docente'
import { seMuestraComoParticular, type Modalidad } from '@/lib/modalidad'
import type { PerfilDeInicio } from '@/lib/perfil-de-inicio'
import {
  armarCursoDeLaSemana,
  DIAS_DE_LA_SEMANA,
  esSoloParticular,
  resumenDeLaSemana,
  type AlumnoDeLaSemana,
  type CursoDeLaSemana,
  type ResumenDeLaSemana,
} from '@/lib/esta-semana'

/** La última tarea mandada, para volver a armar su mensaje (lib/compartir-tarea.ts) si nadie practicó. */
export interface TareaParaReenviar {
  materia: string
  temas: string[]
  codigo: string
  /** L59 (K9) · Para el link de la tarea en un grupo de un curso del instituto. */
  asignacionId?: number
  hasta: string | null
  /** EQB20.4 · Desde cuándo la ven (ISO); el mensaje sólo lo dice si todavía no llegó. */
  desde?: string | null
  alumnos: { nombre: string }[]
}

export interface EstaSemana {
  resumen: ResumenDeLaSemana
  ultimaTarea: TareaParaReenviar | null
  /** L62 · Con una tarea mandada y sin que haya entrado nadie: el código del grupo de la última, para copiar el link. Ausente: no va. */
  linkSinEntradas?: string
  /** AT2: una fila por curso (grupo con alumnos que entraron con el código): quién entregó la última tarea del grupo entero. Ausente: un servidor viejo. */
  cursos?: CursoDeLaSemana[]
  /** AE3: la primera materia sin programa de un alumno del listado, para ofrecer subirlo en vez de «Ir a mis tareas». */
  programaPendiente: { materiaId: number; nombre: string } | null
  /** AE4: los exámenes de los próximos 14 días, el más cercano primero («A Juan le quedan 9 días para la mesa de Física»). */
  /** AY1: TODOS los exámenes de los próximos 14 días (sin el recorte de `examenes`), por clave estable del alumno: lo usa el resumen del lunes. */
  examenesDeLaSemana?: { alumnoClave: string; dias: number }[]
  /** LS5: alumnos rindiendo ahora en cualquier grupo, para «Hoy». Ausente o null: nadie (o un servidor viejo). */
  rindiendoAhora?: RindiendoAhora | null
  /** CE5 · Adónde lleva «Ver quién entregó»: la tarea (si fue una sola) o solo el grupo (tareas distintas). Ausente o null: sin dato. */
  ultimaEntrega?: { grupoId: number; tareaId: number | null } | null
  /** EQB4.1 · De cada tarea a la vista esta semana con entregas: «23 de 24 entregaron». Ausente: un servidor viejo (Hoy cuenta alumnos, como antes). */
  entregasPorTarea?: EntregasDeUnaTarea[]
  /** L14-d · Tareas entregadas en los últimos 7 días con el mejor intento en nota baja (3 como mucho). Ausente: un servidor viejo. */
  notasBajas?: TareaConNotaBaja[]
  /** EQC8.2 · Las que vencieron en los últimos 7 días sin que las entregaran todos. Ausente: ninguna. */
  vencidas?: TareaVencida[]
  /** C502 · De lo que cerró en los últimos 7 días, a lo sumo una por grupo, las que tienen preguntas erradas por la mitad o más. Ausente: ninguna. */
  cerradas?: TareaQueCerro[]
  /** BM2a: respuestas largas que esperan la corrección del docente (el alumno no ve su nota hasta entonces). Ausente o 0: nada. */
  paraCorregir?: number
  /** BO3 · Respuestas cortas que esperan la revisión de la docente. */
  cortasParaRevisar?: number
  examenes: { clave: string; frase: string; dias: number; /** El primer nombre del alumno (para el nombre accesible del botón). */ nombre?: string }[]
}

/**
 * La frase de un examen cuya materia no se sabe (la ficha no la dice y el alumno
 * tiene varios grupos): «A Juan le quedan 9 días para el examen». Mismo rango
 * que `fraseDeExamenCercano`: hoy incluido, hasta 14 días.
 */
function fraseSinMateria(nombre: string, preparacion: Preparacion, ahora: Date, etiqueta?: string): string | null {
  if (!preparacion.fecha) return null
  const dias = diasHasta(preparacion.fecha, ahora)
  if (dias < 0 || dias > DIAS_A_LA_VISTA) return null
  const T = AGREGAR_ALUMNO.preparacion
  const primerNombre = etiqueta ?? (nombre.trim().split(/\s+/)[0] || nombre)
  const examen = preparacion.tipo ? T.enFrase[preparacion.tipo] : T.examenGenerico
  if (dias === 0) return T.frases.hoy(primerNombre, examen)
  if (dias === 1) return T.frases.manana(primerNombre, examen)
  return T.frases.quedan(primerNombre, dias, examen)
}

/** Cuántos exámenes cercanos se muestran: más que eso es una lista, no un aviso. */
export const MAXIMO_DE_EXAMENES = 3

type Fila = Record<string, unknown>

/** LS318: un conteo que falla deja «Hoy» en 0; se avisa a Sentry salvo que falte una tabla o columna (migración sin correr). */
function avisarYDar0(error: unknown, operation: string): number {
  if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/esta-semana-server', operation })
  return 0
}

/** CE5 · Las tareas entregadas en los últimos 7 días por alumnos activos (sin diagnósticos ni el grupo de ejemplo) y a dónde lleva «Ver quién». */
async function leerUltimaEntrega(teacherId: string): Promise<{ grupoId: number; tareaId: number | null } | null> {
  const filas = (await sql`
    SELECT DISTINCT att.classroom_id, att.assignment_id
    FROM quiz_attempts att
    JOIN classrooms c ON c.id = att.classroom_id
    JOIN classroom_members m ON m.classroom_id = att.classroom_id AND m.user_id = att.user_id AND m.status = 'active'
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
    WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND att.user_id <> ${teacherId}
      AND NOT ${esDiagnostico('att', 'tq')}
      AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
      AND att.completed_at >= NOW() - make_interval(days => ${DIAS_DE_LA_SEMANA})
  `) as Fila[]
  return destinoDeVerQuien(filas.map((f) => ({ grupoId: Number(f.classroom_id), tareaId: Number(f.assignment_id) })))
}

/**
 * L14-d · Todos los intentos (de cualquier fecha) de quien entregó la tarea en los últimos 7 días, en una sola consulta.
 * El mejor intento y el umbral se miran después (lib/notas-bajas.ts): filtrar acá por fecha o por nota perdería el mejor.
 */
async function leerNotasBajas(teacherId: string): Promise<TareaConNotaBaja[]> {
  const filas = (await sql`
    SELECT att.assignment_id, att.classroom_id, att.user_id, att.score, att.correct_answers, att.total_questions,
           att.ungraded_answers, att.completed_at, tq.title, m.display_name
    FROM quiz_attempts att
    JOIN classrooms c ON c.id = att.classroom_id
    JOIN classroom_members m ON m.classroom_id = att.classroom_id AND m.user_id = att.user_id AND m.status = 'active'
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
    WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND att.user_id <> ${teacherId}
      AND NOT ${esDiagnostico('att', 'tq')}
      AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
      AND EXISTS (
        SELECT 1 FROM quiz_attempts r
        WHERE r.assignment_id = att.assignment_id AND r.user_id = att.user_id
          AND r.completed_at >= NOW() - make_interval(days => ${DIAS_DE_LA_SEMANA})
      )
  `) as Fila[]
  return armarNotasBajas(
    filas.map((f) => ({
      asignacionId: Number(f.assignment_id),
      grupoId: Number(f.classroom_id),
      tarea: String(f.title ?? ''),
      alumnoId: String(f.user_id),
      alumno: String(f.display_name ?? ''),
      nota: f.score === null || f.score === undefined ? null : Number(f.score),
      correctas: Number(f.correct_answers ?? 0),
      total: Number(f.total_questions ?? 0),
      sinCorregir: Number(f.ungraded_answers ?? 0),
      entregada: new Date(f.completed_at as string).toISOString(),
    })),
    new Date(),
  )
}

/**
 * AB5 · Los datos de «Esta semana». Los alumnos y su tema más flojo salen del
 * mismo listado que Mis alumnos (`leerMisAlumnos`, que arma la ficha de cada
 * uno); lo de los últimos 7 días, de `quiz_attempts` en sus grupos abiertos.
 * Los alumnos ficticios de la materia de ejemplo (V2) no cuentan, ni los intentos de un diagnóstico (AG: no es práctica). Sólo lee.
 */
export async function leerEstaSemana(teacherId: string, inicio: PerfilDeInicio | null = null, { conCerradas = false }: { conCerradas?: boolean } = {}): Promise<EstaSemana> {
  // LS314 (P6): los miembros se leen una vez y también los usa leerMisAlumnos.
  const miembrosLeidos = leerMiembros(teacherId)
  // EQB39.1 · Las invitaciones sin usar, leídas una sola vez (y sólo si alguien las pide): las usan los cursos y «N de M».
  let invitadosPedidos: Promise<InvitadosPorGrupo> | null = null
  const leerInvitados = () =>
    (invitadosPedidos ??= miembrosLeidos
      .then((todos) => invitadosSinEntrarPorGrupo(teacherId, { miembros: todos.filter((m) => !m.ejemplo) }))
      .catch((error) => {
        captureRouteFailure(error, { endpoint: 'lib/esta-semana-server', operation: 'cursos-invitados' })
        return new Map() as InvitadosPorGrupo
      }))
  const [listado, miembros, modalidad, semana, tareasDeLaSemana, ultima, asignadasPorAlumno, rindiendoAhora, ultimaEntrega, notasBajas] = await Promise.all([
    leerMisAlumnos(teacherId, new Date(), { miembros: miembrosLeidos }),
    miembrosLeidos,
    leerModalidad(teacherId),
    sql`
      SELECT att.user_id,
             COUNT(*)::int AS intentos,
             -- AK3: la práctica (sin tarea) y las tareas, cada una por su lado. Nunca juntas.
             COALESCE(SUM(att.total_questions) FILTER (WHERE att.assignment_id IS NULL), 0)::int AS ejercicios,
             COALESCE(SUM(att.correct_answers) FILTER (WHERE att.assignment_id IS NULL), 0)::int AS correctas,
             COALESCE(SUM(att.total_questions - COALESCE(att.ungraded_answers, 0)) FILTER (WHERE att.assignment_id IS NULL), 0)::int AS calificadas
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
      LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId}
        AND c.status = 'open'
        AND att.user_id <> ${teacherId}
        AND NOT ${esDiagnostico('att', 'tq')}
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
        AND att.completed_at >= NOW() - make_interval(days => ${DIAS_DE_LA_SEMANA})
      GROUP BY att.user_id
    ` as unknown as Promise<Fila[]>,
    // AK3: las tareas de la semana por alumno y tarea (sin diagnósticos): de cada una cuenta el mejor intento.
    sql`
      SELECT att.user_id, att.assignment_id,
             -- EQE2.1: la nota guardada (de 0 a 1), no los aciertos; sin nada calificado no cuenta.
             MAX(att.score / 10.0) FILTER (WHERE att.total_questions > COALESCE(att.ungraded_answers, 0)) AS mejor
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      JOIN classroom_assignments asg ON asg.id = att.assignment_id
      JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND att.user_id <> ${teacherId}
        AND NOT ${esDiagnostico('att', 'tq')}
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
        AND att.completed_at >= NOW() - make_interval(days => ${DIAS_DE_LA_SEMANA})
      GROUP BY att.user_id, att.assignment_id
    ` as unknown as Promise<Fila[]>,
    sql`
      SELECT a.id AS tarea_id, q.subject_name, q.selected_topics, c.id AS grupo_id, c.join_code, a.due_at, a.opens_at,
             to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
      FROM classroom_assignments a
      JOIN classrooms c ON c.id = a.classroom_id
      JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
        -- EQB20.4: una tarea cerrada (la regla de estaCerrada, lib/classrooms.ts) no se recuerda; una programada sí.
        AND (a.due_at IS NULL OR a.due_at > NOW())
        -- EQB21.1: un diagnóstico no es «una tarea de…» (sin la migración no hay tipo: cuenta como tarea).
        AND COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') <> 'diagnostico'
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 1
    ` as unknown as Promise<Fila[]>,
    // AQ2 · CE1: de las tareas a la vista esta semana (ya abiertas, y sin plazo o vencidas hace menos de 7 días), cuántas le tocaban a cada alumno
    // (del grupo, o a él entre los destinatarios) y cuántas entregó. Si la lectura falla, la línea vuelve a ser la de antes (sólo la nota).
    leerTareasPorAlumno(teacherId, leerInvitados).catch((error) => {
      if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/esta-semana-server', operation: 'asignadas_por_alumno' }) // LS318
      return null
    }),
    // LS5: en paralelo con las demás; si falla, null (la función ya lo atrapa).
    leerRindiendoAhora(teacherId),
    leerUltimaEntrega(teacherId).catch((error) => {
      if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/esta-semana-server', operation: 'ultima_entrega' })
      return null
    }),
    leerNotasBajas(teacherId).catch((error) => {
      if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/esta-semana-server', operation: 'notas_bajas' })
      return []
    }),
  ])

  const deEjemplo = new Set(miembros.filter((m) => m.ejemplo).map((m) => m.userId))
  // La nota: el promedio del mejor intento de cada tarea (lib/dos-poblaciones.ts).
  const mejoresPorAlumno = new Map<string, number[]>()
  for (const f of tareasDeLaSemana) {
    if (f.mejor === null || f.mejor === undefined) continue
    mejoresPorAlumno.set(String(f.user_id), [...(mejoresPorAlumno.get(String(f.user_id)) ?? []), Number(f.mejor)])
  }
  const notaDeTareas = new Map([...mejoresPorAlumno].map(([userId, mejores]) => [userId, notaDeProporciones(mejores)]))
  const porAlumno = new Map(semana.map((f) => [String(f.user_id), f]))
  const tareasPorAlumno = asignadasPorAlumno?.porAlumno ?? new Map<string, TareasDeUnAlumno>()
  const alumnos: AlumnoDeLaSemana[] = listado.alumnos
    .filter((fila) => !fila.userId || !deEjemplo.has(fila.userId))
    .map((fila) => {
      const s = fila.userId ? porAlumno.get(fila.userId) : undefined
      return {
        nombre: fila.nombre,
        alumnoClave: fila.clave,
        intentos: Number(s?.intentos ?? 0),
        ejercicios: Number(s?.ejercicios ?? 0),
        correctas: Number(s?.correctas ?? 0),
        calificadas: Number(s?.calificadas ?? 0),
        notaDeTareas: fila.userId ? notaDeTareas.get(fila.userId) ?? null : null,
        temaMasFlojo: fila.temaMasFlojo,
        temaMasFlojoMateria: fila.temaMasFlojoMateria,
        materiaParaArmar: fila.temaMasFlojo ? materiaDelTemaFlojo(fila) : null,
        todaviaNoEntro: Boolean(fila.pendiente),
        invitacionId: fila.pendiente?.invitacionId ?? null,
        // EQB27.3 / EQD5.1: para quien trabaja sólo con cursos, a quien sumó con su nombre no es «particular».
        soloParticular: esSoloParticular(fila, modalidad, inicio),
        tareasAsignadas: fila.userId ? tareasPorAlumno.get(fila.userId)?.asignadas ?? 0 : 0,
        tareasEntregadas: fila.userId ? tareasPorAlumno.get(fila.userId)?.entregadas ?? 0 : 0,
      }
    })
  const resumen = resumenDeLaSemana(alumnos)

  // LS314 (P6): la cola (nombres de la última tarea, los dos conteos y los cursos) no depende entre sí: corre junta.
  // Cada paso hace lo mismo que antes (los conteos siguen valiendo 0 si fallan; los nombres y los cursos, igual).
  const fila = ultima[0]
  const leerUltimaTarea = async (): Promise<TareaParaReenviar | null> => {
    if (!fila || !resumen.nadie) return null
    const nombres = (await sql`
      SELECT m.user_id, m.display_name FROM classroom_members m
      WHERE m.classroom_id = ${fila.grupo_id as number} AND m.status = 'active' AND m.user_id <> ${teacherId}
    `) as Fila[]
    // AD3a · EQB21.1b: si la tarea es para uno o varios alumnos, se la vuelve a mandar sólo a ellos.
    const [tarea] = await conDestinatarios([{ id: fila.tarea_id, solo_user_id: fila.solo_user_id, solo_invitacion_id: fila.solo_invitacion_id }])
    const destinatario = destinatarioDeFila(tarea)
    const visibles = nombres.filter((n) => visibleParaAlumno(destinatario, String(n.user_id)))
    // EQB21.1c: si alguno de los destinatarios no está entre ellos (invitación sin usar), no se nombra a nadie.
    const todos = visibles.length === cantidadDeDestinatarios(destinatario, nombres.map((n) => String(n.user_id)))
    return {
      materia: String(fila.subject_name),
      temas: temasDe(fila.selected_topics),
      codigo: String(fila.join_code),
      asignacionId: Number(fila.tarea_id),
      hasta: fila.due_at ? new Date(fila.due_at as string).toISOString() : null,
      // EQB20.4 · Una programada se sigue ofreciendo (su link ya sirve para entrar): el mensaje dice desde cuándo la ven.
      desde: fila.opens_at ? new Date(fila.opens_at as string).toISOString() : null,
      alumnos: todos ? visibles.map((n) => ({ nombre: String(n.display_name ?? '') })) : [],
    }
  }

  // AE3: la materia sin programa de algún alumno (sin contar los de ejemplo).
  const sinPrograma = new Set(listado.materias.filter((m) => m.pendiente).map((m) => m.id))
  let programaPendiente: EstaSemana['programaPendiente'] = null
  for (const alumno of listado.alumnos) {
    if (alumno.userId && deEjemplo.has(alumno.userId)) continue
    const aviso = avisoDeProgramaPendiente(alumno.materias.map((m) => ({ id: m.id, nombre: m.nombre, pendiente: sinPrograma.has(m.id) })))
    const materia = aviso && alumno.materias.find((m) => m.id === aviso.materiaId)
    if (aviso && materia) {
      programaPendiente = { materiaId: materia.id, nombre: materia.nombre }
      break
    }
  }

  // AE4: los exámenes de los próximos 14 días. Un alumno con examen en dos grupos
  // (dos materias) cuenta dos veces, cada uno con la materia de su grupo.
  const ahora = new Date()
  const conExamen = listado.alumnos.filter((alumno) => (!alumno.userId || !deEjemplo.has(alumno.userId)) && (alumno.examenes ?? []).length > 0)
  // AY5 · Como en la campanita: dos alumnos con el mismo nombre de pila se distinguen («Ana P.»).
  const etiquetaDe = new Map(etiquetarNombres(conExamen.map((a) => ({ nombre: a.nombre, clave: a.clave })), { juntar: false }).map((x, i) => [conExamen[i].clave, x.etiqueta]))
  const todosLosExamenes = conExamen
    .flatMap((alumno) =>
      (alumno.examenes ?? []).map((examen) => ({
        // Alumno, grupo (materia) y fecha: la frase sola puede repetirse.
        clave: `${alumno.clave}-${examen.materiaId}-${examen.preparacion.fecha ?? ''}`,
        frase: examen.materia
          ? fraseDeExamenCercano({ nombre: alumno.nombre, materia: examen.materia, preparacion: examen.preparacion, etiqueta: etiquetaDe.get(alumno.clave) }, ahora)
          : fraseSinMateria(alumno.nombre, examen.preparacion, ahora, etiquetaDe.get(alumno.clave)),
        dias: examen.preparacion.fecha ? diasHasta(examen.preparacion.fecha, ahora) : Number.POSITIVE_INFINITY,
        nombre: etiquetaDe.get(alumno.clave) ?? (alumno.nombre.trim().split(/\s+/)[0] || alumno.nombre),
        alumnoClave: alumno.clave,
      })),
    )
    .filter((e): e is typeof e & { frase: string } => e.frase !== null)
    .sort((a, b) => a.dias - b.dias)
  const examenes = sinFrasesRepetidas(todosLosExamenes).slice(0, MAXIMO_DE_EXAMENES)

  const [ultimaTarea, paraCorregir, cortasParaRevisar, cursos, cerradas, linkSinEntradas] = await Promise.all([
    leerUltimaTarea(),
    // BM2a: lo que lee «Corregir respuestas». Si falla, «Hoy» queda como antes (LS318: y se avisa, salvo que falte una migración).
    contarParaCorregir(teacherId).catch((error) => avisarYDar0(error, 'contarParaCorregir')),
    // BO3: lo mismo para las cortas que revisa la docente.
    contarCortasParaRevisar(teacherId).catch((error) => avisarYDar0(error, 'contarCortasParaRevisar')),
    leerCursos(teacherId, listado.alumnos.filter((a) => !a.userId || !deEjemplo.has(a.userId)), miembros.filter((m) => !m.ejemplo), leerInvitados, modalidad, inicio),
    // Optativas: cuestan varias lecturas y solo «Para hoy» las muestra (el mail de los lunes no).
    leerCerradasConTope(teacherId, conCerradas ? asignadasPorAlumno?.aMirar ?? [] : [], modalidad),
    miembros.some((m) => !m.ejemplo) ? null : leerLinkSinEntradas(teacherId),
  ])

  return {
    resumen,
    ultimaTarea,
    ...(linkSinEntradas ? { linkSinEntradas } : {}),
    rindiendoAhora,
    ultimaEntrega,
    notasBajas,
    entregasPorTarea: asignadasPorAlumno?.porTarea,
    ...(asignadasPorAlumno?.vencidas.length ? { vencidas: asignadasPorAlumno.vencidas } : {}),
    ...(cerradas.length ? { cerradas } : {}),
    paraCorregir,
    cortasParaRevisar,
    programaPendiente,
    examenes,
    examenesDeLaSemana: todosLosExamenes.filter((e) => Number.isFinite(e.dias)).map((e) => ({ alumnoClave: e.alumnoClave, dias: e.dias })),
    cursos,
  }
}

/** L62 · El grupo de la última tarea mandada, vencida o no (sin diagnósticos ni el ejemplo). Si falla, «Hoy» queda sin el bloque. */
async function leerLinkSinEntradas(teacherId: string): Promise<string | null> {
  try {
    const [fila] = (await sql`
      SELECT c.join_code FROM classroom_assignments a
      JOIN classrooms c ON c.id = a.classroom_id
      JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
        AND COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') <> 'diagnostico'
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 1
    `) as Fila[]
    return fila ? String(fila.join_code) : null
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/esta-semana-server', operation: 'link-sin-entradas' })
    return null
  }
}

type InvitadosPorGrupo = Map<number, { id: number; nombre: string; creadaEl?: string }[]>

/** C502 · Cada tarea a mirar cuesta las lecturas de «Las que más erraron»: una por grupo y hasta este tope de grupos. */
const MAXIMO_DE_CERRADAS = 5

type CerradaAMirar = Pick<TareaQueCerro, 'id' | 'grupoId' | 'titulo' | 'grupo' | 'venceEl'>

/** C502 · De las que cerraron (ya vienen acotadas a 7 días), la última de cada grupo entre las que hicieron los alumnos que pide la cuenta. */
function cerradasAMirar(tareas: readonly CerradaAMirar[], porTarea: readonly EntregasDeUnaTarea[]): CerradaAMirar[] {
  const conBastantes = new Set(porTarea.filter((t) => t.entregaron >= MINIMO_DE_ALUMNOS).map((t) => t.id))
  const porGrupo = new Map<number, CerradaAMirar>()
  for (const t of [...tareas].sort((a, b) => Date.parse(b.venceEl) - Date.parse(a.venceEl) || b.id - a.id)) {
    if (conBastantes.has(t.id) && !porGrupo.has(t.grupoId)) porGrupo.set(t.grupoId, t)
  }
  return [...porGrupo.values()].slice(0, MAXIMO_DE_CERRADAS)
}

/** C506 · Las cerradas son un agregado de «Para hoy»: no pueden demorar (ni dejar sin mostrar) «Esta semana». */
const TOPE_DE_CERRADAS_MS = 1500

async function leerCerradasConTope(teacherId: string, tareas: readonly CerradaAMirar[], modalidad: Modalidad | null): Promise<TareaQueCerro[]> {
  let reloj: ReturnType<typeof setTimeout> | undefined
  const tope = new Promise<TareaQueCerro[]>((resolver) => {
    reloj = setTimeout(() => {
      captureRouteFailure(new Error('Las tareas cerradas tardaron demasiado'), { endpoint: 'lib/esta-semana-server', operation: 'cerradas-tope' })
      resolver([])
    }, TOPE_DE_CERRADAS_MS)
  })
  try {
    return await Promise.race([leerCerradas(teacherId, tareas, modalidad), tope])
  } finally {
    clearTimeout(reloj)
  }
}

/** C502 · La cuenta es la de «Las que más erraron», sin cambios. Sin erradas o sin con qué armar el repaso, no sale; si una falla, las demás siguen. */
async function leerCerradas(teacherId: string, tareas: readonly CerradaAMirar[], modalidad: Modalidad | null): Promise<TareaQueCerro[]> {
  const leidas = await Promise.all(
    tareas.map(async (t): Promise<TareaQueCerro | null> => {
      try {
        const r = await masErradasDeLaTarea(teacherId, t.grupoId, t.id)
        const conClave = r?.preguntas.filter((p) => p.clave) ?? []
        if (!r?.repaso || r.porLaMitad < 1 || conClave.length === 0) return null
        return {
          ...t,
          modalidad,
          porLaMitad: r.porLaMitad,
          repaso: { materiaId: r.repaso.materiaId, claves: conClave.map((p) => p.clave as string), temas: conClave.flatMap((p) => (p.tema ? [p.tema] : [])) },
        }
      } catch (error) {
        if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/esta-semana-server', operation: 'cerradas' })
        return null
      }
    }),
  )
  return leidas.filter((t): t is TareaQueCerro => t !== null)
}


/**
 * AT2 · Los cursos: grupos con alumnos que entraron con el código (no los que sumó el docente con su
 * invitación). EQB27.3: para quien trabaja sólo con cursos, todos sus grupos con alumnos, hayan entrado o no. De cada uno, la última tarea del grupo entero que está a la vista esta semana (ya abierta,
 * y sin plazo o vencida hace menos de 7 días; sin diagnósticos ni tareas para algunos alumnos) y quién la
 * entregó. Los invitados que no entraron cuentan como «no» (AT3). Sólo lee; si algo falla, sin cursos.
 */
async function leerCursos(
  teacherId: string,
  alumnos: Awaited<ReturnType<typeof leerMisAlumnos>>['alumnos'],
  miembros: Awaited<ReturnType<typeof leerMiembros>>,
  leerInvitados: () => Promise<InvitadosPorGrupo>,
  modalidad: Modalidad | null = null,
  inicio: PerfilDeInicio | null = null,
): Promise<CursoDeLaSemana[]> {
  try {
    const grupos = new Map<number, { nombre: string; materia: string }>()
    for (const alumno of alumnos) {
      for (const p of alumno.pertenencias ?? []) if (!seMuestraComoParticular(p, modalidad, inicio) && !grupos.has(p.grupoId)) grupos.set(p.grupoId, { nombre: p.grupo, materia: p.materia })
    }
    if (grupos.size === 0) return []
    const ids = [...grupos.keys()]

    // EQB7.1 · Los invitados que no entraron no dependen de las tareas ni de las entregas: se piden en paralelo con ellas.
    const invitadosPedidos = leerInvitados()

    const tareas = (await sql`
      SELECT a.id, a.classroom_id AS grupo_id, q.title, q.subject_name, q.selected_topics, c.join_code, a.due_at,
             to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
             to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
      FROM classroom_assignments a
      JOIN classrooms c ON c.id = a.classroom_id
      JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND a.classroom_id = ANY(${ids}::int[])
        AND COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') <> 'diagnostico'
        AND (a.opens_at IS NULL OR a.opens_at <= NOW())
        AND (a.due_at IS NULL OR a.due_at >= NOW() - make_interval(days => ${DIAS_DE_LA_SEMANA}))
      ORDER BY a.created_at DESC, a.id DESC
    `) as Fila[]
    // Sólo las del grupo entero: una para algunos alumnos no dice nada del curso.
    const delGrupo = (await conDestinatarios(tareas)).filter((t) => esDelGrupo(destinatarioDeFila(t)))
    const ultimaPorGrupo = new Map<number, Fila>()
    for (const t of delGrupo) if (!ultimaPorGrupo.has(Number(t.grupo_id))) ultimaPorGrupo.set(Number(t.grupo_id), t)

    const tareaIds = [...ultimaPorGrupo.values()].map((t) => Number(t.id))
    const entregas = tareaIds.length
      ? ((await sql`
          -- Entregó = tiene un intento de la tarea: lo mismo que submitted_count del informe del grupo.
          SELECT DISTINCT att.assignment_id, att.user_id FROM quiz_attempts att WHERE att.assignment_id = ANY(${tareaIds}::int[])
        `) as Fila[])
      : []
    const entregaronPorTarea = new Map<number, Set<string>>()
    for (const e of entregas) {
      const id = Number(e.assignment_id)
      entregaronPorTarea.set(id, (entregaronPorTarea.get(id) ?? new Set()).add(String(e.user_id)))
    }
    const invitados = await invitadosPedidos

    return ids
      .map((grupoId) => {
        const t = ultimaPorGrupo.get(grupoId)
        const datos = grupos.get(grupoId) as { nombre: string; materia: string }
        return armarCursoDeLaSemana({
          grupoId,
          nombre: datos.nombre,
          materia: datos.materia,
          tarea: t
            ? {
                id: Number(t.id),
                titulo: String(t.title),
                materia: String(t.subject_name),
                temas: temasDe(t.selected_topics),
                codigo: String(t.join_code),
                hasta: t.due_at ? new Date(t.due_at as string).toISOString() : null,
              }
            : null,
          miembros: miembros.filter((m) => m.grupoId === grupoId).map((m) => ({ userId: m.userId, nombre: m.nombre })),
          entregaron: entregaronPorTarea.get(t ? Number(t.id) : -1) ?? new Set(),
          invitados: invitados.get(grupoId) ?? [],
        })
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/esta-semana-server', operation: 'cursos' })
    return []
  }
}

/**
 * CE1 · Tareas asignadas y entregadas por alumno, de las que están a la vista esta semana. Tres lecturas sin bucle,
 * todas filtradas por la docente; el denominador sale de `contarTareasPorAlumno` (la regla de destinatarios).
 */
async function leerTareasPorAlumno(teacherId: string, leerInvitados: () => Promise<InvitadosPorGrupo>): Promise<{ porAlumno: Map<string, TareasDeUnAlumno>; porTarea: EntregasDeUnaTarea[]; vencidas: TareaVencida[]; aMirar: CerradaAMirar[] }> {
  // Sin la 053 (sin las tablas del reparto) no hay nada retirado: se lee como antes.
  const leer = async (conReparto: boolean) =>
    (conReparto
      ? await sql`
        SELECT a.id, a.classroom_id, c.name AS grupo, tq.title, a.due_at,
               (a.due_at IS NOT NULL AND a.due_at <= NOW()) AS cerrada,
               -- EQB40.2: la marca de «para varios»: sin filas no la recibe nadie, no es del grupo.
               to_jsonb(a) ->> 'para_varios' AS para_varios,
               to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
               to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
               -- EQC8.2: la práctica que la docente retiró con «Deshacer» queda cerrada, pero no venció.
               EXISTS (SELECT 1 FROM reparto_practicas p JOIN repartos_de_practica r ON r.id = p.reparto_id
                        WHERE p.assignment_id = a.id
                          -- Solo el cierre que hizo el deshacer: las demás del reparto siguen siendo tareas.
                          AND a.due_at >= r.deshecho_el AND a.due_at <= r.deshecho_el + INTERVAL '5 minutes') AS retirada
        FROM classroom_assignments a
        JOIN classrooms c ON c.id = a.classroom_id
        JOIN teacher_quizzes tq ON tq.id = a.teacher_quiz_id
        WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
          AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
          AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
          AND (a.opens_at IS NULL OR a.opens_at <= NOW())
          AND (a.due_at IS NULL OR a.due_at >= NOW() - make_interval(days => ${DIAS_DE_LA_SEMANA}))
        `
      : await sql`
        SELECT a.id, a.classroom_id, c.name AS grupo, tq.title, a.due_at,
               (a.due_at IS NOT NULL AND a.due_at <= NOW()) AS cerrada,
               -- EQB40.2: la marca de «para varios»: sin filas no la recibe nadie, no es del grupo.
               to_jsonb(a) ->> 'para_varios' AS para_varios,
               to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
               to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
        FROM classroom_assignments a
        JOIN classrooms c ON c.id = a.classroom_id
        JOIN teacher_quizzes tq ON tq.id = a.teacher_quiz_id
        WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
          AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
          AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
          AND (a.opens_at IS NULL OR a.opens_at <= NOW())
          AND (a.due_at IS NULL OR a.due_at >= NOW() - make_interval(days => ${DIAS_DE_LA_SEMANA}))
        `) as Fila[]
  const tareasCrudas = await leer(true).catch((error) => {
    if (!esFaltaDeMigracion(error)) throw error
    return leer(false)
  })
  if (tareasCrudas.length === 0) return { porAlumno: new Map(), porTarea: [], vencidas: [], aMirar: [] }
  const conLista = await conDestinatarios(tareasCrudas)
  const ids = tareasCrudas.map((t) => Number(t.id))
  const [miembros, entregas, invitados] = await Promise.all([
    sql`
      SELECT m.classroom_id, m.user_id, m.joined_at
      FROM classroom_members m
      JOIN classrooms c ON c.id = m.classroom_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND m.status = 'active'
    ` as unknown as Promise<Fila[]>,
    sql`
      SELECT DISTINCT att.assignment_id, att.user_id
      FROM quiz_attempts att
      WHERE att.assignment_id = ANY(${ids})
    ` as unknown as Promise<Fila[]>,
    leerInvitados(),
  ])
  // EQC8.2 · La docente probando su grupo no es una alumna: ni falta ni cuenta en «X de N».
  const suyos = miembros.filter((m) => String(m.user_id) !== teacherId)
  const datos = {
    miembros: suyos.map((m) => ({ classroomId: Number(m.classroom_id), userId: String(m.user_id), entro: m.joined_at ? new Date(m.joined_at as string).toISOString() : null })),
    entregas: entregas.map((e) => ({ assignmentId: Number(e.assignment_id), userId: String(e.user_id) })),
  }
  const tareas = conLista.map((t) => ({ id: Number(t.id), classroomId: Number(t.classroom_id), destinatario: destinatarioDeFila(t) }))
  const sinEntrar = [...invitados].flatMap(([classroomId, suyos]) => suyos.map((x) => ({ classroomId, id: x.id, creadaEl: x.creadaEl })))
  // EQB4.1 · Mismos datos ya leídos: de cada tarea, cuántos de cuántos entregaron.
  const porTarea = entregasPorTarea({
    tareas: conLista.map((t, i) => ({ ...tareas[i], titulo: String(t.title ?? ''), cerrada: Boolean(t.cerrada), venceEl: t.due_at })),
    ...datos,
    invitados: sinEntrar,
  })
  // C502 · Las que cerraron solas (no las retiradas con «Deshacer»), de las mismas lecturas.
  const cerradas = conLista.flatMap((t, i) =>
    t.cerrada && t.due_at && !t.retirada ? [{ id: tareas[i].id, grupoId: tareas[i].classroomId, titulo: String(t.title ?? ''), grupo: String(t.grupo ?? ''), venceEl: new Date(t.due_at as string).toISOString() }] : [],
  )
  return {
    porAlumno: contarTareasPorAlumno({ tareas, ...datos }),
    // EQC8.2 · Las mismas lecturas.
    vencidas: vencidasSinEntregar({
      tareas: conLista.flatMap((t, i) => (t.cerrada && t.due_at && !t.retirada ? [{ ...tareas[i], titulo: String(t.title ?? ''), venceEl: new Date(t.due_at as string).toISOString() }] : [])),
      ...datos,
      invitados: sinEntrar,
    }),
    porTarea,
    aMirar: cerradasAMirar(cerradas, porTarea),
  }
}
