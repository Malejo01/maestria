import { getViewer } from '@/lib/auth-session'
import { after, NextResponse } from 'next/server'
import { z } from 'zod'
import { MODALIDADES } from '@/lib/modalidad'
import { guardarModalidad } from '@/lib/modalidad-server'
import { sql } from '@/lib/db'
import type { UserRole } from '@/lib/types'
import { captureRouteFailure } from '@/lib/observability'
import { correspondeLaBienvenida1 } from '@/lib/mails-bienvenida'
import { enviarEventoDeHito } from '@/lib/meta-capi-hitos'
import { enviarBienvenida1, rolYAltaDe } from '@/lib/mails-bienvenida-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { ERRORES_API } from '@/lib/textos'

export async function GET() {
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null

  if (!userId) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  try {
    // User row was upserted at sign-in time by auth.ts; just fetch it.
    const rows = await sql`
      SELECT id, email, name, role, is_onboarded, nivel, grado
      FROM users
      WHERE id = ${userId}
      LIMIT 1
    `

    if (rows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.usuarioNoEncontrado }, { status: 404 })
    }

    return NextResponse.json({
      profile: {
        id: rows[0].id,
        email: rows[0].email,
        displayName: rows[0].name ?? '',
        role: (rows[0].role ?? null) as UserRole | null,
        isOnboarded: rows[0].is_onboarded,
        nivel: rows[0].nivel ?? undefined,
        grado: rows[0].grado ?? undefined,
      },
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/user/profile', operation: 'GET' })
    return NextResponse.json(
      { error: 'No pudimos obtener el perfil. Probá de nuevo en un momento.' },
      { status: 500 }
    )
  }
}

const patchSchema = z
  .object({
    role: z.enum(['ALUMNO', 'DOCENTE']).optional(),
    nivel: z.enum(['Primario', 'Secundario', 'Superior']).optional(),
    grado: z.string().min(1).max(50).optional(),
    /** AC1: cómo da clases el docente (050). */
    modalidad: z.enum(MODALIDADES).optional(),
  })
  .refine((data) => data.role !== undefined || data.nivel !== undefined || data.grado !== undefined || data.modalidad !== undefined, {
    message: 'Falta al menos un campo (role, nivel, grado o modalidad).',
  })

export async function PATCH(req: Request) {
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null

  if (!userId) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  try {
    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    const parsed = patchSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Revisá los datos de tu perfil y probá de nuevo.', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { role, nivel, grado, modalidad } = parsed.data

    // AC1: la modalidad va aparte, con su válvula: sin la 050 no se guarda y el
    // resto del perfil sigue. Si es lo único que vino, se contesta acá.
    const modalidadGuardada = modalidad ? await guardarModalidad(userId, modalidad) : null
    if (modalidad && !role && nivel === undefined && grado === undefined) {
      return NextResponse.json({ modalidad: modalidadGuardada })
    }

    // AI2: el rol de ANTES del UPDATE, para mandar la bienvenida sólo si cambia a DOCENTE.
    const antes = role === 'DOCENTE' ? await rolYAltaDe(userId) : null

    // role is still required to complete onboarding — nivel/grado are optional
    // extras collected right after (only meaningful for ALUMNO).
    const rows = role
      ? await sql`
          UPDATE users
          SET
            role = ${role},
            is_onboarded = true,
            nivel = COALESCE(${nivel ?? null}, nivel),
            grado = COALESCE(${grado ?? null}, grado),
            updated_at = NOW()
          WHERE id = ${userId}
          RETURNING id, email, name, role, is_onboarded, nivel, grado
        `
      : await sql`
          UPDATE users
          SET
            nivel = COALESCE(${nivel ?? null}, nivel),
            grado = COALESCE(${grado ?? null}, grado),
            updated_at = NOW()
          WHERE id = ${userId}
          RETURNING id, email, name, role, is_onboarded, nivel, grado
        `

    if (rows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.usuarioNoEncontrado }, { status: 404 })
    }

    // AI2: el primer mail de bienvenida, sólo si el rol CAMBIA a DOCENTE (o la cuenta
    // es nueva, sin rol) y el alta es reciente: ni un PATCH repetido ni un docente
    // viejo lo reciben. Después de responder y sin esperar: ni demora ni rompe esta
    // respuesta (enviarBienvenida1 no lanza; la puerta no repite: clave 'unico').
    // AW3b: el docente nuevo (el rol pasa a DOCENTE ahora y el alta es reciente, igual que la bienvenida): `CompleteRegistration` a Meta, una vez
    // (event_id registro-<id>), solo si el hito «registro» ya quedó anotado. Sin variables, no hace nada.
    if (role === 'DOCENTE' && antes && correspondeLaBienvenida1({ rolPrevio: antes.rol, altaEl: antes.altaEl, ahora: new Date() })) {
      const enviar = () => enviarEventoDeHito({ userId, evento: 'CompleteRegistration', hito: 'registro', exigirFila: true })
      try {
        after(enviar)
      } catch {
        void enviar()
      }
    }

    if (role === 'DOCENTE' && antes && correspondeLaBienvenida1({ rolPrevio: antes.rol, altaEl: antes.altaEl, ahora: new Date() })) {
      try {
        after(() => enviarBienvenida1(userId))
      } catch {
        // `after` sólo existe dentro de un request de Next (en tests o scripts no): se lanza igual, sin esperar.
        void enviarBienvenida1(userId)
      }
    }

    return NextResponse.json({
      profile: {
        id: rows[0].id,
        email: rows[0].email,
        displayName: rows[0].name ?? '',
        role: rows[0].role as UserRole,
        isOnboarded: rows[0].is_onboarded,
        nivel: rows[0].nivel ?? undefined,
        grado: rows[0].grado ?? undefined,
      },
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/user/profile', operation: 'PATCH' })
    return NextResponse.json(
      { error: 'No pudimos actualizar el perfil. Probá de nuevo en un momento.' },
      { status: 500 }
    )
  }
}
