import { esIdDeLaBase } from '@/lib/id-valido'
import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getViewer } from '@/lib/auth-session'
import { isValidJoinCode, normalizeJoinCode } from '@/lib/classrooms'
import { captureRouteFailure } from '@/lib/observability'
import {
  GUEST_COOKIE_NAME,
  guestCookieOptions,
  signGuestToken,
} from '@/lib/guest-session'
import { vistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { nombreDePersonaLimpio } from '@/lib/texto-de-campo'
import { sumarAlGrupo, type GrupoParaSumarse } from '@/lib/sumar-al-grupo-server'
import { ERRORES_API } from '@/lib/textos'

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
      { error: resultado.error, ...(resultado.eraParte ? { eraParte: true } : {}) },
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
      return NextResponse.json({ error: ERRORES_API.noPudimosLeerElPedido }, { status: 400 })
    }
    const code = normalizeJoinCode(body?.code ?? '')
    // LS404: el nombre se guarda sin caracteres de control (y lo que no es texto cuenta como vacío), con el mismo tope de 80 de la pantalla.
    const requestedName = nombreDePersonaLimpio(body?.displayName, 80)
    const invitacionPedida = esIdDeLaBase(body?.invitacionId) ? Number(body.invitacionId) : null

    if (!isValidJoinCode(code)) {
      return NextResponse.json({ error: ERRORES_API.elCodigoTiene6Caracteres }, { status: 400 })
    }

    const classroomRows = await sql`
      SELECT c.id, c.name, c.status, c.teacher_program_id, c.teacher_id, p.subject_name
      FROM classrooms c
      JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.join_code = ${code}
      LIMIT 1
    `

    if (classroomRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.noEncontramosNingunGrupoConEse }, { status: 404 })
    }

    const classroom = classroomRows[0] as GrupoParaSumarse
    const { estado, cuerpo, invitadoNuevo } = await sumarAlGrupo(classroom, () => getViewer(), {
      nombre: requestedName,
      invitacionId: invitacionPedida,
      duenio: body.duenio,
      otraPersona: body.otraPersona,
      eligioDocente: body.eligioDocente,
    })
    const response = NextResponse.json(cuerpo, { status: estado })
    if (invitadoNuevo) response.cookies.set(GUEST_COOKIE_NAME, await signGuestToken(invitadoNuevo), guestCookieOptions())
    return response
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'POST' })
    // Sin `details`: este endpoint es anónimo y el mensaje de la base no es para quien llama (va a Sentry arriba).
    return NextResponse.json({ error: ERRORES_API.noPudimosEntrarAlGrupoProba }, { status: 500 })
  }
}
