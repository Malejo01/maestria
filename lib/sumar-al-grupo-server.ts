import { sql } from '@/lib/db'
import type { Viewer } from '@/lib/auth-session'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { registrarOrigen } from '@/lib/origen-server'
import { captureGuestJoinCapReached, captureRouteFailure } from '@/lib/observability'
import {
  GUEST_CAP_REACHED_MESSAGE,
  classroomDailyNewGuestLimit,
  countNewGuestsInClassroom,
  crearInvitadoEnGrupo,
} from '@/lib/classroom-guest-cap'
import { newGuestId } from '@/lib/guest-session'
import { pendientesSinRomper } from '@/lib/vista-del-grupo-server'
import { esPantallaDeQuienPide } from '@/lib/duenio-del-pedido-server'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import { motivoSinLugarEnElGrupo } from '@/lib/planes-server'
import { MENSAJE_CURSO_COMPLETO, MENSAJE_GRUPO_SIN_LUGAR, alumnosMaximosPorCurso } from '@/lib/planes'
import { lugaresDelDocente } from '@/lib/alumnos-docente-server'
import { leerModalidad } from '@/lib/modalidad-server'
import {
  invitacionPorNombre,
  usarInvitacion,
  type InvitacionPendiente,
} from '@/lib/invitacion-al-entrar-server'
import { hayInvitadoConEseNombre } from '@/lib/links-personales-server'
import { soloEntraPorElInstituto } from '@/lib/grupo-del-curso-server'
import { CURSO_DEL_INSTITUTO, CURSO_POR_LINK, ERRORES_API, NOMBRE_REPETIDO, MURO_PARTICULAR } from '@/lib/textos'

/**
 * L68-2 · La única forma de sumar a alguien a un grupo: grupo propio o cerrado, curso del instituto, nombre que esperaba,
 * cupo del plan, nombre repetido y tope de invitados. La usa `POST /api/classrooms/join`; el launch de LTI tiene que usar la misma.
 * No pone cookies: un invitado nuevo vuelve en `invitadoNuevo` y la sesión la firma quien llama.
 */
export interface GrupoParaSumarse {
  id: number
  name: string
  status: string
  teacher_id: string
  subject_name: string
}

export interface PedidoParaSumarse {
  /** Ya limpio (`nombreDePersonaLimpio`); '' si no escribió ninguno. */
  nombre: string
  /** El nombre que esperaba y que eligió, o null. */
  invitacionId: number | null
  /** EQC6.7: de quién era la pantalla que lo pidió. */
  duenio?: unknown
  otraPersona?: unknown
  eligioDocente?: unknown
}

export interface ResultadoDeSumarse {
  estado: number
  cuerpo: Record<string, unknown>
  invitadoNuevo?: string
}

/** EQB28.2 · «Completo» solo si el curso llegó al tope; si no, es que hoy no recibe por link (el gratis ya usa otro). */
/** L63 (§35) · Con una docente particular el muro no habla de «grupo». Sin saber la modalidad, el de siempre. */
async function mensajeSinLugar(teacherId: string): Promise<string> {
  return (await leerModalidad(teacherId)) === 'particular' ? MURO_PARTICULAR.sinLugar : MENSAJE_GRUPO_SIN_LUGAR
}

async function mensajeDeCurso(teacherId: string, classroomId: number): Promise<string> {
  try {
    const { porGrupo } = await lugaresDelDocente(teacherId)
    return (porGrupo.get(classroomId) ?? 0) < alumnosMaximosPorCurso() ? CURSO_POR_LINK.alumnoSinLink : MENSAJE_CURSO_COMPLETO
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'mensajeDeCurso' })
    return MENSAJE_CURSO_COMPLETO
  }
}

/** `quien` se pregunta recién con el grupo abierto. Las fallas de la base suben: las atrapa quien llama. */
export async function sumarAlGrupo(classroom: GrupoParaSumarse, quien: () => Promise<Viewer | null>, pedido: PedidoParaSumarse): Promise<ResultadoDeSumarse> {
  const requestedName = pedido.nombre
  const invitacionPedida = pedido.invitacionId
  if (classroom.status === 'closed') {
    return { estado: 403, cuerpo: { error: ERRORES_API.eseGrupoEstaCerradoPorEl } }
  }

  const viewer = await quien()

  // EQC6.7: «Sumarme a otro grupo» desde una lista que quedó de otra persona no suma ni renombra a quien está ahora.
  // La primera entrada (link o código) no manda `duenio`.
  if (viewer && !(await esPantallaDeQuienPide(pedido.duenio, viewer.id))) {
    return { estado: 409, cuerpo: { error: ERRORES_API.entroOtraPersona, codigo: CODIGO_DE_OTRA_CUENTA } }
  }

  // EQD8.2 · La docente no se suma a su propio grupo (quien es docente y cursa con otra, sí).
  if (viewer && viewer.id === String(classroom.teacher_id)) {
    return { estado: 403, cuerpo: { error: ERRORES_API.eseGrupoEsTuyo, grupoPropio: true } }
  }

  // L59 (K9): al grupo de un curso del instituto no se entra con el código suelto, tampoco eligiendo un nombre que espera.
  if (await soloEntraPorElInstituto(Number(classroom.id), viewer?.id ?? null)) {
    return { estado: 403, cuerpo: { error: CURSO_DEL_INSTITUTO.soloPorElInstituto, soloPorElInstituto: true } }
  }

  // K5: ¿entra como un alumno que el docente ya había sumado por nombre? Lo
  // eligió en "¿Sos alguno de estos?", o escribió exactamente ese nombre.
  const pendientes = await pendientesSinRomper(Number(classroom.id))
  let invitacion: InvitacionPendiente | null = null
  if (invitacionPedida !== null) {
    invitacion = pendientes.find((i) => i.id === invitacionPedida) ?? null
    if (!invitacion) {
      return { estado: 409, cuerpo: { error: ERRORES_API.eseNombreYaNoEstaEsperando, invitacionUsada: true } }
    }
  } else {
    invitacion = invitacionPorNombre(pendientes, requestedName || (viewer?.displayName ?? ''))
  }
  const nombreDeInvitacion = invitacion?.nombre ?? ''

  // Already identified (Google account or an existing guest cookie).
  if (viewer) {
    const displayName = nombreDeInvitacion || requestedName || viewer.displayName || 'Alumno/a'

    // Cupo del plan del docente (lib/planes.ts): sólo frena a quien ocuparía
    // un lugar nuevo.
    const sinLugar = await motivoSinLugarEnElGrupo({
      teacherId: String(classroom.teacher_id),
      classroomId: Number(classroom.id),
      userId: viewer.id,
      nombre: displayName,
    })
    if (sinLugar) {
      // B1 / EQB28.2: el curso llegó a 35, o el gratis ya usa su curso en otro (mensajeDeCurso).
      const error = sinLugar === 'curso_completo' ? await mensajeDeCurso(String(classroom.teacher_id), Number(classroom.id)) : await mensajeSinLugar(String(classroom.teacher_id))
      return { estado: 402, cuerpo: { error, grupoSinLugar: true } }
    }

    // EQC1.7: quien ya estaba y vuelve sin escribir un nombre conserva el que tiene (el que anotó o corrigió su docente).
    const sinNombreNuevo = !nombreDeInvitacion && !requestedName
    await sql`
      INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, joined_at, updated_at)
      VALUES (${classroom.id}, ${viewer.id}, ${displayName}, ${!viewer.isGuest}, 'active', NOW(), NOW())
      ON CONFLICT (classroom_id, user_id) DO UPDATE
        SET status = 'active',
            display_name = CASE WHEN ${sinNombreNuevo}::boolean AND classroom_members.status = 'active'
                                THEN classroom_members.display_name ELSE EXCLUDED.display_name END,
            is_verified = EXCLUDED.is_verified,
            updated_at = NOW()
    `
    marcarHitoDespues(String(classroom.teacher_id), 'primer_alumno', { deGrupo: Number(classroom.id) })

    // A guest who re-joins under a new name should be renamed everywhere,
    // otherwise the teacher sees two different labels for the same person.
    if (viewer.isGuest && (nombreDeInvitacion || requestedName)) {
      await sql`UPDATE users SET name = ${nombreDeInvitacion || requestedName}, updated_at = NOW() WHERE id = ${viewer.id}`
    }

    if (invitacion) await usarInvitacionSinRomper(Number(classroom.id), invitacion.id, viewer.id)
    // BJ3: ya tiene grupo: la barra del alumno vuelve a «Mis tareas».
    if (!viewer.isGuest) await escribirContextoDelAlumno(viewer.id)
    if (!viewer.isGuest && pedido.eligioDocente !== true) await quedaComoAlumnoSinRomper(viewer.id)

    return {
      estado: 200,
      cuerpo: {
        classroomId: classroom.id,
        classroomName: classroom.name,
        subjectName: classroom.subject_name,
        isGuest: viewer.isGuest,
      },
    }
  }

  // Brand-new guest: the name is the only identity we'll have.
  const nombreDelInvitado = nombreDeInvitacion || requestedName
  if (!nombreDelInvitado) {
    return { estado: 400, cuerpo: { error: ERRORES_API.escribiTuNombreYApellidoPara, needsName: true } }
  }

  // BS0b2: si ya hay un invitado con ese nombre en el grupo, antes de crear a otro se le pregunta «¿Ya entraste antes?» (casi
  // siempre es la misma persona desde otro navegador). «Soy otra persona» vuelve con `otraPersona: true` y entra como siempre; la
  // docente ve el aviso «entró de nuevo» y decide. Sin la migración 075 no se pregunta nada (como hoy).
  if (!invitacion && pedido.otraPersona !== true && (await hayNombreRepetidoSinRomper(Number(classroom.id), nombreDelInvitado))) {
    return { estado: 409, cuerpo: { error: NOMBRE_REPETIDO.alumno.titulo, nombreRepetido: true } }
  }

  // Recién acá, en el único camino que crea un invitado: el que vuelve con
  // su cookie o entra con Google ya salió arriba y nunca choca con el tope.
  // El rechazo no se disfraza: el alumno ve por qué y cómo entrar igual
  // (con Google, que en esta pantalla está al lado), el docente lo ve en su
  // panel y a nosotros nos llega a Sentry.
  const sinLugarInvitado = await motivoSinLugarEnElGrupo({
    teacherId: String(classroom.teacher_id),
    classroomId: Number(classroom.id),
    userId: null,
    nombre: nombreDelInvitado,
  })
  if (sinLugarInvitado) {
    const error = sinLugarInvitado === 'curso_completo' ? await mensajeDeCurso(String(classroom.teacher_id), Number(classroom.id)) : await mensajeSinLugar(String(classroom.teacher_id))
    return { estado: 402, cuerpo: { error, grupoSinLugar: true } }
  }

  const limit = classroomDailyNewGuestLimit()
  const newGuests = await countNewGuestsInClassroom(classroom.id)
  if (newGuests >= limit) {
    captureGuestJoinCapReached({ classroomId: classroom.id, newGuests, limit })
    return { estado: 429, cuerpo: { error: GUEST_CAP_REACHED_MESSAGE, guestCapReached: true } }
  }

  const guestId = newGuestId()

  // LS327b: el conteo y el alta van juntos, bajo un candado por grupo: dos entradas a la vez no pasan de `limit`.
  const creado = await crearInvitadoEnGrupo({ classroomId: Number(classroom.id), guestId, nombre: nombreDelInvitado, limite: limit })
  if (!creado) {
    // El conteo real no se conoce (lo contó el alta atómica): se avisa que fue por carrera, sin inventar uno.
    captureGuestJoinCapReached({ classroomId: classroom.id, limit, porCarrera: true })
    return { estado: 429, cuerpo: { error: GUEST_CAP_REACHED_MESSAGE, guestCapReached: true } }
  }
  // V1: el canal del link de su primera visita, si vino de uno.
  await registrarOrigen(guestId)
  marcarHitoDespues(String(classroom.teacher_id), 'primer_alumno', { deGrupo: Number(classroom.id) }) // AW1

  if (invitacion) await usarInvitacionSinRomper(Number(classroom.id), invitacion.id, guestId)

  return {
    estado: 200,
    cuerpo: {
      classroomId: classroom.id,
      classroomName: classroom.name,
      subjectName: classroom.subject_name,
      isGuest: true,
      createdGuest: true,
    },
    invitadoNuevo: guestId,
  }
}

/** La pregunta es una ayuda: si la base falla, se entra como siempre (la docente igual ve el aviso después). */
async function hayNombreRepetidoSinRomper(classroomId: number, nombre: string): Promise<boolean> {
  try {
    return await hayInvitadoConEseNombre(classroomId, nombre)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'nombre-repetido' })
    return false
  }
}

/**
 * EQC1.7 · Quien llegó por el link de su profe es alumno: si la cuenta todavía no eligió, queda así y la bienvenida no se lo pregunta.
 * La condición va en el UPDATE: a quien ya tiene un rol (un docente que abre el link) no se le toca.
 */
async function quedaComoAlumnoSinRomper(userId: string): Promise<void> {
  try {
    await sql`
      UPDATE users SET role = 'ALUMNO', is_onboarded = TRUE, updated_at = NOW()
      WHERE id = ${userId} AND is_onboarded IS NOT TRUE AND (role IS NULL OR role = 'ALUMNO')
    `
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'rol-de-alumno' })
  }
}

async function usarInvitacionSinRomper(classroomId: number, invitacionId: number, userId: string): Promise<void> {
  try {
    await usarInvitacion({ classroomId, invitacionId, userId })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'usar-invitacion' })
  }
}
