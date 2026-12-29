import { errorParaLog } from '@/lib/log-seguro'
import { fechaDeAviso, novedadesParaAvisar } from '@/lib/novedades'
import { leerNovedades } from '@/lib/novedades-server'
import { repasoParaAvisar, repasoPorMateriaParaAvisar } from '@/lib/repaso-server'
import { captureRouteFailure } from '@/lib/observability'
import { materiasDelViewerEnElPortal, portalDisponible } from '@/lib/portal-institucion-server'
import { sql } from '@/lib/db'
import { esDiagnostico } from '@/lib/fue-diagnostico-sql'
import { armarAvisosDelAlumno, HORAS_VENCE_PRONTO, VENTANA_DIAS, type FilaDeAvisoAlumno } from '@/lib/avisos-alumno'
import { leerLectura, marcarTodoLeido } from '@/lib/avisos/lectura-server'
import type { RespuestaDeAvisos } from '@/lib/avisos/tipos'
import { estadoDeReporte } from '@/lib/reportes'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { assignmentState, canStartAssignment } from '@/lib/classrooms'
import { conIntentosDeMas, tareasConOtroIntento } from '@/lib/intentos-de-mas-server'
import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { cursosActivos } from '@/lib/cursos-institucion'
import { tieneLa077 } from '@/lib/valvulas-institucion'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * P3 · Los avisos del alumno (con cuenta o invitado), de lo que ya está en la
 * base. TODAS las consultas filtran por el id del viewer (nunca por algo que
 * mande el cliente): las tareas, sólo de grupos donde es miembro activo y
 * visibles para él (las individuales de otro no); los reportes, sólo los
 * suyos; los temas, sólo los suyos.
 *
 * Cada fuente se resuelve por su lado y con su válvula: sin la 028 todo es del
 * grupo; sin la 029/030 no hay reportes resueltos; sin la 031 no hay temas
 * superados. Ninguna tumba la campanita.
 */
const iso = (v: string | Date | null | undefined) => (v ? new Date(v).toISOString() : null)
const faltaAlgo = (e: unknown) => esFaltaDeMigracion(e)

async function conValvula<T>(consulta: () => Promise<T[]>): Promise<T[]> {
  try {
    return await consulta()
  } catch (error) {
    if (faltaAlgo(error)) return []
    throw error
  }
}

interface FilaDeAsignacion {
  id: number
  grupo: string
  tarea: string
  ingreso: string | Date | null
  tipo: string | null
  diagnostico_id: string | null
  teacher_quiz_id: number
  creada: string | Date
  opens_at: string | Date | null
  due_at: string | Date | null
  max_attempts?: number | null
  /** EQE6.2 (090): sin la migración vienen en NULL. */
  cambio?: string | null
  cambio_el?: string | Date | null
  /** EQE6.1 (089): cuándo su docente le dio otro intento (lo pone `conIntentosDeMas`). */
  otro_intento_el?: string | Date | null
  intentos: number
  solo_user_id: string | null
  solo_invitacion_id: string | null
}

async function tareas(userId: string, ahora: Date): Promise<FilaDeAvisoAlumno[]> {
  // EQE6.1: una tarea vieja con un intento recién dado también entra.
  const conOtroIntento = await tareasConOtroIntento(userId, VENTANA_DIAS)
  const filas = (await sql`
    SELECT a.id, c.name AS grupo, q.title AS tarea, a.teacher_quiz_id, a.created_at AS creada, m.joined_at AS ingreso, a.opens_at, a.due_at, a.max_attempts,
      to_jsonb(a) ->> 'cambio' AS cambio,
      to_jsonb(a) ->> 'cambio_el' AS cambio_el,
      to_jsonb(q) ->> 'tipo' AS tipo,
      to_jsonb(q) ->> 'diagnostico_id' AS diagnostico_id,
      to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
      to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
      (SELECT COUNT(*) FROM quiz_attempts t WHERE t.assignment_id = a.id AND t.user_id = ${userId})::int AS intentos
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id AND c.status = 'open'
    JOIN classroom_assignments a ON a.classroom_id = c.id
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE m.user_id = ${userId}
      AND m.status = 'active'
      AND (a.opens_at IS NULL OR a.opens_at <= NOW())
      AND (
        GREATEST(a.created_at, COALESCE(a.opens_at, a.created_at)) > NOW() - make_interval(days => ${VENTANA_DIAS})
        OR a.due_at BETWEEN NOW() AND NOW() + make_interval(hours => ${HORAS_VENCE_PRONTO})
        OR (to_jsonb(a) ->> 'cambio_el')::timestamptz > NOW() - make_interval(days => ${VENTANA_DIAS})
        OR a.id = ANY(${conOtroIntento}::int[])
      )
  `) as FilaDeAsignacion[]

  // AD3a: las tareas para varios traen su lista; el que no está en ella no recibe el aviso.
  const visibles = (await conIntentosDeMas(await conDestinatarios(filas as unknown as Record<string, unknown>[]), userId) as unknown as FilaDeAsignacion[]).filter((f) => visibleParaAlumno(destinatarioDeFila(f as unknown as Record<string, unknown>), userId))
  const salida: FilaDeAvisoAlumno[] = []
  const diagnosticos = new Map<number, FilaDeAsignacion[]>()

  // EQE6.1/6.2 · Solo se avisa lo que todavía puede hacer, y nada de antes de entrar al grupo.
  const puedeHacerla = (f: FilaDeAsignacion) =>
    canStartAssignment(assignmentState({ opensAt: iso(f.opens_at), dueAt: iso(f.due_at), maxAttempts: f.max_attempts == null ? null : Number(f.max_attempts) }, Number(f.intentos), ahora))
  const reciente = (el: string | null, f: FilaDeAsignacion) => el !== null && new Date(el).getTime() > ahora.getTime() - VENTANA_DIAS * 86_400_000 && !(iso(f.ingreso) && iso(f.ingreso)! > el)
  const cambios = new Map<string, Extract<FilaDeAvisoAlumno, { tipo: 'tareaCambio' }>>()

  for (const f of visibles) {
    const cambioEl = iso(f.cambio_el)
    if ((f.cambio === 'fecha' || f.cambio === 'reabierta') && reciente(cambioEl, f) && puedeHacerla(f)) {
      const diagnosticoId = f.tipo === 'diagnostico' && f.diagnostico_id ? Number(f.diagnostico_id) : undefined
      const clave = diagnosticoId ? `d${diagnosticoId}` : `a${f.id}`
      const ya = cambios.get(clave)
      if (!ya || cambioEl! > ya.cambioEl) {
        cambios.set(clave, { tipo: 'tareaCambio', asignacionId: Number(f.id), ...(diagnosticoId ? { diagnosticoId } : {}), grupo: f.grupo, tarea: f.tarea, cambio: f.cambio, cambioEl: cambioEl!, venceEl: iso(f.due_at), ingresoEl: iso(f.ingreso) })
      }
    }
    const dadoEl = iso(f.otro_intento_el)
    if (reciente(dadoEl, f) && puedeHacerla(f)) {
      salida.push({ tipo: 'otroIntento', asignacionId: Number(f.id), grupo: f.grupo, tarea: f.tarea, dadoEl: dadoEl!, hasta: iso(f.due_at), ingresoEl: iso(f.ingreso) })
    }
    const creada = iso(f.creada)!
    const disponibleDesde = iso(f.opens_at) && iso(f.opens_at)! > creada ? iso(f.opens_at)! : creada
    if (f.tipo === 'diagnostico' && f.diagnostico_id) {
      const id = Number(f.diagnostico_id)
      diagnosticos.set(id, [...(diagnosticos.get(id) ?? []), f])
      continue
    }
    salida.push({ tipo: 'tareaNueva', asignacionId: Number(f.id), grupo: f.grupo, tarea: f.tarea, disponibleDesde, venceEl: iso(f.due_at), ingresoEl: iso(f.ingreso) })
    if (f.due_at && Number(f.intentos) === 0) {
      salida.push({ tipo: 'vencePronto', asignacionId: Number(f.id), grupo: f.grupo, tarea: f.tarea, venceEl: iso(f.due_at)!, creadaEl: creada, ingresoEl: iso(f.ingreso) })
    }
  }

  salida.push(...cambios.values())

  for (const [diagnosticoId, partes] of diagnosticos) {
    const ordenadas = [...partes].sort((a, b) => Number(a.teacher_quiz_id) - Number(b.teacher_quiz_id))
    salida.push({
      tipo: 'diagnosticoNuevo',
      diagnosticoId,
      primeraAsignacionId: Number(ordenadas[0].id),
      grupo: ordenadas[0].grupo,
      cuestionarios: ordenadas.length,
      creadoEl: ordenadas.map((p) => iso(p.creada)!).sort()[0],
      // Cerrado solo si cerraron todas sus partes.
      venceEl: ordenadas.every((p) => p.due_at) ? ordenadas.map((p) => iso(p.due_at)!).sort().at(-1) : null,
      // Las partes de un diagnóstico son todas del mismo grupo (y del mismo alumno): el ingreso es el mismo en cada fila.
      ingresoEl: iso(ordenadas[0].ingreso),
    })
  }
  // "Tarea nueva" sólo dentro de la ventana; lo que entró por vencer pronto ya está arriba.
  const corte = ahora.getTime() - VENTANA_DIAS * 86_400_000
  return salida.filter((f) =>
    f.tipo === 'tareaNueva' ? new Date(f.disponibleDesde).getTime() > corte : f.tipo === 'diagnosticoNuevo' ? new Date(f.creadoEl).getTime() > corte : true,
  )
}

interface FilaDeCorreccion {
  intento_id: number
  tarea: string
  grupo: string
  ingreso: string | Date | null
  ensayo_el: string | Date | null
  corta_el: string | null
  /** EQD7.1: la nota del intento y cuántas respuestas faltan corregir. */
  score?: string | number | null
  sin_calificar?: string | number | null
}

/**
 * EQD2.1 · Los intentos del viewer con algo que corrigió la docente en los últimos días: las respuestas largas confirmadas
 * (`correcciones_ensayo.confirmada_el`) y las cortas revisadas (`corregidaPorDocente.el` en la respuesta). Las dos fechas las
 * escribe solo la docente. Nunca un diagnóstico. Sin filtrar por membresía: quien salió del grupo sigue viendo el intento en Mi
 * progreso. Sin la 048 (no hay ensayos para confirmar) se miran solo las cortas.
 */
async function correcciones(userId: string, ahora: Date): Promise<FilaDeAvisoAlumno[]> {
  const corte = ahora.getTime() - VENTANA_DIAS * 86_400_000
  // Como texto: la escribe siempre `toISOString()`, y una fecha rota no tira la consulta. Filtrar acá evita que el tope de filas
  // deje afuera una corrección de hoy por otras viejas.
  const desde = new Date(corte).toISOString()
  let filas: FilaDeCorreccion[]
  try {
    filas = (await sql`
      SELECT att.id AS intento_id, q.title AS tarea, c.name AS grupo, m.joined_at AS ingreso,
        ce.confirmada_el AS ensayo_el, ans.answer_payload -> 'corregidaPorDocente' ->> 'el' AS corta_el,
        att.score, to_jsonb(att) ->> 'ungraded_answers' AS sin_calificar
      FROM quiz_attempts att
      JOIN quiz_answers ans ON ans.quiz_attempt_id = att.id
      JOIN classrooms c ON c.id = att.classroom_id
      JOIN classroom_assignments a ON a.id = att.assignment_id
      JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      LEFT JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id
      LEFT JOIN correcciones_ensayo ce ON ce.quiz_answer_id = ans.id
      WHERE att.user_id = ${userId}
        AND NOT ${esDiagnostico('att', 'q')}
        AND (ce.confirmada_el > NOW() - make_interval(days => ${VENTANA_DIAS}) OR ans.answer_payload -> 'corregidaPorDocente' ->> 'el' > ${desde})
      ORDER BY att.id DESC
      LIMIT 200
    `) as FilaDeCorreccion[]
  } catch (error) {
    if (!faltaAlgo(error)) throw error
    filas = (await sql`
      SELECT att.id AS intento_id, q.title AS tarea, c.name AS grupo, m.joined_at AS ingreso,
        NULL AS ensayo_el, ans.answer_payload -> 'corregidaPorDocente' ->> 'el' AS corta_el,
        att.score, to_jsonb(att) ->> 'ungraded_answers' AS sin_calificar
      FROM quiz_attempts att
      JOIN quiz_answers ans ON ans.quiz_attempt_id = att.id
      JOIN classrooms c ON c.id = att.classroom_id
      JOIN classroom_assignments a ON a.id = att.assignment_id
      JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      LEFT JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id
      WHERE att.user_id = ${userId}
        AND NOT ${esDiagnostico('att', 'q')}
        AND ans.answer_payload -> 'corregidaPorDocente' ->> 'el' > ${desde}
      ORDER BY att.id DESC
      LIMIT 200
    `) as FilaDeCorreccion[]
  }

  const porIntento = new Map<number, Extract<FilaDeAvisoAlumno, { tipo: 'tareaCorregida' }>>()
  for (const f of filas) {
    for (const cuando of [f.ensayo_el, f.corta_el]) {
      const ms = cuando ? new Date(cuando).getTime() : Number.NaN
      if (!(ms > corte)) continue
      const id = Number(f.intento_id)
      const corregidaEl = new Date(ms).toISOString()
      const ya = porIntento.get(id)
      if (!ya || corregidaEl > ya.corregidaEl) porIntento.set(id, { tipo: 'tareaCorregida', intentoId: id, grupo: f.grupo, tarea: f.tarea, corregidaEl, ingresoEl: iso(f.ingreso), ...(f.score != null && Number(f.sin_calificar ?? Number.NaN) === 0 ? { nota: Number(f.score) } : {}) })
    }
  }
  return [...porIntento.values()]
}

async function reportesResueltos(userId: string): Promise<FilaDeAvisoAlumno[]> {
  const filas = (await sql`
    SELECT id, status, respondido_por, respuesta, resuelto_el
    FROM feedback_reports
    WHERE user_id = ${userId}
      AND resuelto_el > NOW() - make_interval(days => ${VENTANA_DIAS})
  `) as { id: number; status: string; respondido_por: string | null; respuesta: string | null; resuelto_el: string | Date }[]
  return filas.map((f) => ({
    tipo: 'reporteResuelto' as const,
    reporteId: Number(f.id),
    // EQC13.2: sin estar resuelto, solo lo revisó su docente.
    ...(estadoDeReporte(f.status) === 'resuelto'
      ? { respondidoPor: f.respondido_por, conMensaje: Boolean(f.respuesta?.trim()) }
      : { respondidoPor: null, conMensaje: false, soloRevisado: true }),
    resueltoEl: iso(f.resuelto_el)!,
  }))
}

async function temasSuperados(userId: string): Promise<FilaDeAvisoAlumno[]> {
  const filas = (await sql`
    SELECT id, topic_name, resolved_by, resolved_at
    FROM student_misconceptions
    WHERE user_id = ${userId}
      AND resolved = TRUE
      AND resolved_at > NOW() - make_interval(days => ${VENTANA_DIAS})
  `) as { id: number; topic_name: string; resolved_by: string | null; resolved_at: string | Date }[]
  return filas.map((f) => ({
    tipo: 'temaSuperado' as const,
    misconceptionId: Number(f.id),
    tema: f.topic_name,
    porDocente: Boolean(f.resolved_by) && f.resolved_by !== 'auto',
    superadoEl: iso(f.resolved_at)!,
  }))
}

async function novedadesDelAlumno(ahora: Date): Promise<FilaDeAvisoAlumno[]> {
  return novedadesParaAvisar(await leerNovedades(), 'alumno', ahora).map((n) => ({
    tipo: 'novedad' as const,
    slug: n.slug,
    titulo: n.titulo,
    resumen: n.resumen,
    fecha: fechaDeAviso(n),
  }))
}

async function repaso(userId: string, ahora: Date): Promise<FilaDeAvisoAlumno[]> {
  // El repaso es un empujón: si falla, la campanita sigue sin él.
  try {
    const { cuantas, practicoEnLaSemana } = await repasoParaAvisar(userId, ahora)
    return [{ tipo: 'repaso', cuantas, practicoEnLaSemana }]
  } catch (error) {
    console.error('[avisos] repaso:', errorParaLog(error))
    return []
  }
}

/** Cuántas materias empezadas muestra la portada del instituto (components/portal/portada.tsx). */
const MATERIAS_EN_LA_PORTADA = 3

/**
 * EQD2.5 · «Repasar hoy» de la invitada con una materia del portal. El instituto sale de SUS materias en la base, y el número es el
 * que va a ver en esa portada. Sin materias del portal (un invitado de un grupo) o con el portal apagado, nada. Si falla, la
 * campanita sigue sin él.
 */
async function repasoDelPortal(userId: string, ahora: Date): Promise<FilaDeAvisoAlumno[]> {
  try {
    if (!(await portalDisponible())) return []
    const institutos = (await sql`
      SELECT i.id, i.slug
      FROM teacher_programs t
      JOIN programas_compartidos p ON p.id = t.programa_compartido_id
      JOIN instituciones i ON i.id = p.institucion_id
      WHERE t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active' AND i.portal_activo = TRUE AND i.slug IS NOT NULL
      ORDER BY t.updated_at DESC NULLS LAST, t.id DESC
      LIMIT 3
    `) as { id: number; slug: string }[]
    if (institutos.length === 0) return []
    const portadas: { slug: string; nombres: string[] }[] = []
    for (const instituto of new Map(institutos.map((i) => [Number(i.id), i])).values()) {
      const materias = (await materiasDelViewerEnElPortal(userId, Number(instituto.id))).slice(0, MATERIAS_EN_LA_PORTADA)
      portadas.push({ slug: instituto.slug, nombres: [...new Set(materias.map((m) => m.nombre))] })
    }
    const { cuantas: porMateria, practicoEnLaSemana } = await repasoPorMateriaParaAvisar(userId, portadas.flatMap((p) => p.nombres), ahora)
    if (!practicoEnLaSemana) return []
    for (const { slug, nombres } of portadas) {
      const cuantas = nombres.reduce((suma, nombre) => suma + (porMateria.get(nombre) ?? 0), 0)
      if (cuantas > 0) return [{ tipo: 'repaso', cuantas, practicoEnLaSemana, portada: `/i/${slug}` }]
    }
    return []
  } catch (error) {
    if (!faltaAlgo(error)) {
      console.error('[avisos] repaso del portal:', errorParaLog(error))
      captureRouteFailure(error, { endpoint: '/api/avisos', operation: 'repaso-portal' })
    }
    return []
  }
}

/**
 * BY4 · Las materias personales activas (no archivadas) con fecha de examen, SOLO las de este viewer. Sin la 040
 * (columnas `personal` y `fecha_examen`) la válvula devuelve [] y la campanita sigue sin este tipo. Se piden las que
 * rinden entre ayer y dentro de 7 días: lo demás no tiene hito.
 */
export async function examenesCercanos(userId: string): Promise<FilaDeAvisoAlumno[]> {
  const filas = (await sql`
    SELECT id, subject_name, fecha_examen
    FROM teacher_programs
    WHERE user_id = ${userId}
      AND personal = TRUE
      AND status = 'active'
      AND fecha_examen IS NOT NULL
      AND fecha_examen BETWEEN (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date - 1 AND (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date + 7
  `) as { id: number; subject_name: string; fecha_examen: string | Date | null }[]
  return filas.flatMap((f) => {
    const fechaExamen = fechaDeColumna(f.fecha_examen)
    return fechaExamen ? [{ tipo: 'examenCerca' as const, materiaId: Number(f.id), materia: String(f.subject_name), fechaExamen }] : []
  })
}

/**
 * DB2 · Las sugerencias de la docente de los cursos de ESTA alumna (solo sus materias personales activas, en un curso abierto con
 * docente). No lee nada de otras alumnas ni de `compartir_con_profe`: la alumna ve la sugerencia compartiendo o no. Sin la variable de
 * cursos o sin la 077, no consulta. Si falla, la campanita sigue sin este tipo.
 */
export async function sugerenciasParaLaAlumna(userId: string): Promise<FilaDeAvisoAlumno[]> {
  if (!cursosActivos() || !(await tieneLa077())) return []
  try {
    const filas = (await sql`
      SELECT c.id AS curso_id, t.id AS materia_id, t.subject_name, t.units, c.sugerencia, c.sugerida_el,
        COALESCE(NULLIF(TRIM(d.name), ''), 'Docente') AS docente
      FROM teacher_programs t
      JOIN cursos_institucion c ON c.id = t.curso_id
      LEFT JOIN users d ON d.id = c.docente_id
      WHERE t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active'
        AND c.cerrado_el IS NULL AND c.docente_id IS NOT NULL AND c.sugerencia IS NOT NULL AND c.sugerida_el IS NOT NULL
      ORDER BY c.sugerida_el DESC
      LIMIT 10
    `) as { curso_id: number; materia_id: number; subject_name: string; units: unknown; sugerencia: unknown; sugerida_el: string | Date | null; docente: string }[]
    return filas.map((f) => ({
      tipo: 'sugerenciaDelCurso' as const,
      cursoId: Number(f.curso_id),
      materiaId: Number(f.materia_id),
      materia: String(f.subject_name ?? ''),
      docente: String(f.docente),
      sugerencia: f.sugerencia,
      sugeridaEl: iso(f.sugerida_el),
      unidades: f.units,
    }))
  } catch (error) {
    if (!faltaAlgo(error)) console.error('[avisos] sugerencias del curso:', errorParaLog(error))
    return []
  }
}

/** LS45 · Cuándo se creó la cuenta (o la sesión de invitado). Si no se puede leer, no se descuenta nada. */
async function creacionDeLaCuenta(userId: string): Promise<string | null> {
  try {
    const filas = (await sql`SELECT created_at FROM users WHERE id = ${userId}`) as { created_at: string | Date | null }[]
    return iso(filas[0]?.created_at)
  } catch (error) {
    if (faltaAlgo(error)) return null
    throw error
  }
}

export async function avisosDelAlumno(userId: string, { esInvitado }: { esInvitado: boolean }, ahora = new Date()): Promise<RespuestaDeAvisos> {
  const [lectura, cuentaDesde, ...fuentes] = await Promise.all([
    leerLectura(userId, { esDocente: false }),
    creacionDeLaCuenta(userId),
    conValvula(() => tareas(userId, ahora)),
    // EQD2.1: lo que le corrigió su docente.
    correcciones(userId, ahora).catch((error) => {
      // Si falla, la campanita sigue sin este tipo.
      if (!faltaAlgo(error)) {
        console.error('[avisos] correcciones:', errorParaLog(error))
        captureRouteFailure(error, { endpoint: 'lib/avisos-alumno-server', operation: 'correcciones' })
      }
      return []
    }),
    conValvula(() => reportesResueltos(userId)),
    conValvula(() => temasSuperados(userId)),
    // X2: el repaso del día (el invitado, solo con una materia del portal: EQD2.5).
    esInvitado ? repasoDelPortal(userId, ahora) : conValvula(() => repaso(userId, ahora)),
    // BY4: la cuenta regresiva del examen (el invitado no tiene materias personales; sin la 040, ninguna).
    esInvitado ? Promise.resolve([]) : conValvula(() => examenesCercanos(userId)),
    // DB2: la sugerencia de la docente del curso (solo cuentas; sin la 077, ninguna; si falla, la campanita sigue).
    esInvitado ? Promise.resolve([]) : sugerenciasParaLaAlumna(userId),
    // Y3: las novedades de MaestrIA (de content/novedades; si no se pueden leer, ninguna).
    novedadesDelAlumno(ahora),
  ])
  return {
    avisos: armarAvisosDelAlumno(fuentes.flat(), lectura, ahora, { esInvitado, cuentaDesde }),
    vistoEl: lectura.vistoEl,
    puedeMarcar: lectura.puedeMarcar,
  }
}

export async function marcarAvisosDelAlumnoLeidos(userId: string): Promise<void> {
  await marcarTodoLeido(userId, { esDocente: false })
}
