import { registrarOrigen } from '@/lib/origen-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getViewer } from '@/lib/auth-session'
import { isValidJoinCode, normalizeJoinCode } from '@/lib/classrooms'
import { captureGuestJoinCapReached, captureRouteFailure } from '@/lib/observability'
import {
  GUEST_CAP_REACHED_MESSAGE,
  classroomDailyNewGuestLimit,
  countNewGuestsInClassroom,
  crearInvitadoEnGrupo,
} from '@/lib/classroom-guest-cap'
import {
  GUEST_COOKIE_NAME,
  guestCookieOptions,
  newGuestId,
  signGuestToken,
} from '@/lib/guest-session'
import { pendientesSinRomper, vistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import { motivoSinLugarEnElGrupo } from '@/lib/planes-server'
import { MENSAJE_CURSO_COMPLETO, MENSAJE_GRUPO_SIN_LUGAR } from '@/lib/planes'
import { nombreDePersonaLimpio } from '@/lib/texto-de-campo'
import {
  invitacionPorNombre,
  usarInvitacion,
  type InvitacionPendiente,
} from '@/lib/invitacion-al-entrar-server'

export const dynamic = 'force-dynamic'

/**
 * GET /api/classrooms/join?code=ABC234
 *
 * Read-only preview so the join page can say "Matemática · 3er Año, de Prof.
 * X" before asking the student for anything. Deliberately anonymous: knowing
 * the code is what grants the preview.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const resultado = await vistaDelGrupo(searchParams.get('code') ?? '')
  if (!resultado.ok) {
    return NextResponse.json(
      { error: resultado.error },
      { status: resultado.status },
    )
  }
  return NextResponse.json(resultado.vista)
}

/**
 * POST /api/classrooms/join — { code, displayName? }
 *
 * Three entry paths converge here:
 *  - a signed-in student: name comes from their Google account, is_verified
 *  - an existing guest (cookie present): reuses their guest row
 *  - a brand-new guest: needs displayName, gets a guest row + signed cookie
 *
 * Re-joining is idempotent, and re-joining an aula you were removed from
 * reinstates the same membership row instead of creating a second one.
 */
export async function POST(req: Request) {
  try {
    // LS272: lo llama cualquiera, sin sesión: un cuerpo ilegible es un pedido mal hecho, no una falla nuestra.
    const body = await req.json().catch(() => null)
    if (body === null || typeof body !== 'object') {
      return NextResponse.json({ error: 'No pudimos leer el pedido.' }, { status: 400 })
    }
    const code = normalizeJoinCode(body?.code ?? '')
    // LS404: el nombre se guarda sin caracteres de control (y lo que no es texto cuenta como vacío), con el mismo tope de 80 de la pantalla.
    const requestedName = nombreDePersonaLimpio(body?.displayName, 80)
    const invitacionPedida = esIdDeLaBase(body?.invitacionId) ? Number(body.invitacionId) : null

    if (!isValidJoinCode(code)) {
      return NextResponse.json({ error: 'El código tiene 6 caracteres.' }, { status: 400 })
    }

    const classroomRows = await sql`
      SELECT c.id, c.name, c.status, c.teacher_program_id, c.teacher_id, p.subject_name
      FROM classrooms c
      JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.join_code = ${code}
      LIMIT 1
    `

    if (classroomRows.length === 0) {
      return NextResponse.json({ error: 'No encontramos ningún grupo con ese código.' }, { status: 404 })
    }

    const classroom = classroomRows[0]
    if (classroom.status === 'closed') {
      return NextResponse.json({ error: 'Ese grupo está cerrado por el docente.' }, { status: 403 })
    }

    const viewer = await getViewer()

    // K5: ¿entra como un alumno que el docente ya había sumado por nombre? Lo
    // eligió en "¿Sos alguno de estos?", o escribió exactamente ese nombre.
    const pendientes = await pendientesSinRomper(Number(classroom.id))
    let invitacion: InvitacionPendiente | null = null
    if (invitacionPedida !== null) {
      invitacion = pendientes.find((i) => i.id === invitacionPedida) ?? null
      if (!invitacion) {
        return NextResponse.json(
          { error: 'Ese nombre ya no está esperando en el grupo. Entrá con el tuyo.', invitacionUsada: true },
          { status: 409 },
        )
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
        // B1: el curso del Aula (o del gratis) llegó a 35: "Este curso está completo".
        const error = sinLugar === 'curso_completo' ? MENSAJE_CURSO_COMPLETO : MENSAJE_GRUPO_SIN_LUGAR
        return NextResponse.json({ error, grupoSinLugar: true }, { status: 402 })
      }

      await sql`
        INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, joined_at, updated_at)
        VALUES (${classroom.id}, ${viewer.id}, ${displayName}, ${!viewer.isGuest}, 'active', NOW(), NOW())
        ON CONFLICT (classroom_id, user_id) DO UPDATE
          SET status = 'active',
              display_name = EXCLUDED.display_name,
              is_verified = EXCLUDED.is_verified,
              updated_at = NOW()
      `
      // AW1: el propio docente (probando su grupo) no es un alumno.
      if (viewer.id !== String(classroom.teacher_id)) marcarHitoDespues(String(classroom.teacher_id), 'primer_alumno', { deGrupo: Number(classroom.id) })

      // A guest who re-joins under a new name should be renamed everywhere,
      // otherwise the teacher sees two different labels for the same person.
      if (viewer.isGuest && (nombreDeInvitacion || requestedName)) {
        await sql`UPDATE users SET name = ${nombreDeInvitacion || requestedName}, updated_at = NOW() WHERE id = ${viewer.id}`
      }

      if (invitacion) await usarInvitacionSinRomper(Number(classroom.id), invitacion.id, viewer.id)
      // BJ3: ya tiene grupo: la barra del alumno vuelve a «Mis tareas».
      if (!viewer.isGuest) await escribirContextoDelAlumno(viewer.id)

      return NextResponse.json({
        classroomId: classroom.id,
        classroomName: classroom.name,
        subjectName: classroom.subject_name,
        isGuest: viewer.isGuest,
      })
    }

    // Brand-new guest: the name is the only identity we'll have.
    const nombreDelInvitado = nombreDeInvitacion || requestedName
    if (!nombreDelInvitado) {
      return NextResponse.json(
        { error: 'Escribí tu nombre y apellido para entrar al grupo.', needsName: true },
        { status: 400 }
      )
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
      const error = sinLugarInvitado === 'curso_completo' ? MENSAJE_CURSO_COMPLETO : MENSAJE_GRUPO_SIN_LUGAR
      return NextResponse.json({ error, grupoSinLugar: true }, { status: 402 })
    }

    const limit = classroomDailyNewGuestLimit()
    const newGuests = await countNewGuestsInClassroom(classroom.id)
    if (newGuests >= limit) {
      captureGuestJoinCapReached({ classroomId: classroom.id, newGuests, limit })
      return NextResponse.json({ error: GUEST_CAP_REACHED_MESSAGE, guestCapReached: true }, { status: 429 })
    }

    const guestId = newGuestId()

    // LS327b: el conteo y el alta van juntos, bajo un candado por grupo: dos entradas a la vez no pasan de `limit`.
    const creado = await crearInvitadoEnGrupo({ classroomId: Number(classroom.id), guestId, nombre: nombreDelInvitado, limite: limit })
    if (!creado) {
      // El conteo real no se conoce (lo contó el alta atómica): se avisa que fue por carrera, sin inventar uno.
      captureGuestJoinCapReached({ classroomId: classroom.id, limit, porCarrera: true })
      return NextResponse.json({ error: GUEST_CAP_REACHED_MESSAGE, guestCapReached: true }, { status: 429 })
    }
    // V1: el canal del link de su primera visita, si vino de uno.
    await registrarOrigen(guestId)
    marcarHitoDespues(String(classroom.teacher_id), 'primer_alumno', { deGrupo: Number(classroom.id) }) // AW1

    if (invitacion) await usarInvitacionSinRomper(Number(classroom.id), invitacion.id, guestId)

    const response = NextResponse.json({
      classroomId: classroom.id,
      classroomName: classroom.name,
      subjectName: classroom.subject_name,
      isGuest: true,
      createdGuest: true,
    })

    response.cookies.set(GUEST_COOKIE_NAME, await signGuestToken(guestId), guestCookieOptions())
    return response
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'POST' })
    // Sin `details`: este endpoint es anónimo y el mensaje de la base no es para quien llama (va a Sentry arriba).
    return NextResponse.json({ error: 'No pudimos entrar al grupo. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

async function usarInvitacionSinRomper(classroomId: number, invitacionId: number, userId: string): Promise<void> {
  try {
    await usarInvitacion({ classroomId, invitacionId, userId })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'usar-invitacion' })
  }
}
