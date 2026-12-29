import { borradoresDe } from '@/lib/borradores-del-traspaso'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { cookies } from 'next/headers'
import { getViewer } from '@/lib/auth-session'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
import { nombresParaElTraspaso, reclamarInvitado } from '@/lib/reclamar-invitado-server'
import { algunNombreCoincide, parDelTraspaso } from '@/lib/mismo-nombre'
import { huboTraspasoReal } from '@/lib/traspaso-invitado'
import { cursosDisponibles, sumarse } from '@/lib/cursos-institucion-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { captureRouteFailure } from '@/lib/observability'
import { CURSOS_INSTITUTO as T, TRASPASO_COMPARTIDO } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

const Cuerpo = z.object({ token: z.string().min(1).max(200), traspaso: z.enum(['si', 'no']).optional() }).strict()

/**
 * BZ2 · POST /api/i/<slug>/cursos { token } — el alumno se suma al curso del link. El token va en el CUERPO (no en la URL de la API) y
 * no se loguea ni va a Sentry (`captureRouteFailure` solo recibe el endpoint). Solo CUENTAS: un invitado recibe 401 («Guardá tu progreso con
 * Google para sumarte»). Link vencido, revocado, de un curso cerrado o que no existe: el mismo 404. Sumarse apaga el consentimiento;
 * reabrir el link de un curso en el que ya está no toca nada.
 *
 * CZ1 (C203) · `traspaso?: 'si' | 'no'`. Si la cookie es de una invitada cuyo nombre no coincide con el de la cuenta y el cuerpo no
 * responde, 409 `preguntar_traspaso` ANTES de reclamar y de sumarse (no se mueve nada, la cookie queda). `'no'` suma sin reclamar y deja
 * la cookie; `'si'` es lo de CX1. Con nombres que coinciden, todo como en CX1.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: T.sumarse.invitado, codigo: 'necesita_cuenta' }, { status: 401 })
  const cuerpo = await leerCuerpoJson(req)
  if (cuerpo === null) return pedidoIlegible()
  const leido = Cuerpo.safeParse(cuerpo)
  if (!leido.success) return noEncontrado()
  const { slug } = await params
  // Fuera del `try`: si algo falla después de reclamar, los borradores viajan igual (la cookie ya no está).
  let borradores: ReturnType<typeof borradoresDe> | undefined
  try {
    // CX1 · Una alumna que practicó como invitada y entró con Google trae la cookie del invitado: lo practicado pasa a la cuenta ANTES
    // de sumarse, así «Sumarme» encuentra su materia (y no crea una vacía que después archivaría la del invitado). Si falla, no se suma.
    let traspaso = false
    let reclamado = false
    const invitadoId = await verifyGuestToken((await cookies()).get(GUEST_COOKIE_NAME)?.value)
    if (invitadoId && invitadoId !== viewer.id && leido.data.traspaso !== 'no') {
      if (leido.data.traspaso !== 'si') {
        const nombres = await nombresParaElTraspaso(invitadoId, viewer.id)
        if (nombres && !algunNombreCoincide(nombres)) {
          // `error` repite el nombre y el `codigo` lleva el par opaco (`preguntar_traspaso.<par>`) porque `pedirJson` solo deja pasar esos dos al navegador.
          const nombre = nombres.invitada?.trim() || TRASPASO_COMPARTIDO.sinNombre
          return NextResponse.json({ codigo: `preguntar_traspaso.${parDelTraspaso(invitadoId, viewer.id)}`, nombre, error: nombre }, { status: 409 })
        }
      }
      const hecho = await reclamarInvitado(viewer.id, invitadoId, viewer.displayName || null)
      traspaso = huboTraspasoReal(hecho)
      reclamado = true
      if (hecho.claimed) borradores = borradoresDe(invitadoId, viewer.id, hecho.vigente, hecho.materias)
    }
    const responder = (cuerpo: object, status = 200) => {
      const res = NextResponse.json({ ...cuerpo, ...(borradores ? { borradores } : {}) }, { status })
      if (reclamado) res.cookies.delete(GUEST_COOKIE_NAME)
      return res
    }
    // El 404 también borra la cookie si ya se reclamó: el invitado quedó reclamado y la cookie no sirve más.
    const responderVacio = () => {
      const res = borradores ? NextResponse.json({ borradores }, { status: 404 }) : noEncontrado()
      if (reclamado) res.cookies.delete(GUEST_COOKIE_NAME)
      return res
    }
    const r = await sumarse(viewer.id, slug, leido.data.token, viewer.isGuest)
    // C687: la materia nueva es propia; la cookie de la barra se pone al día (nunca rompe la respuesta).
    if (r.ok) await escribirContextoDelAlumno(viewer.id)
    if (r.ok) return responder({ ok: true, materiaId: r.materiaId, curso: r.curso, docente: r.docente, yaEstaba: r.yaEstaba, traspaso })
    if (r.motivo === 'invitado') return responder({ error: T.sumarse.invitado, codigo: 'necesita_cuenta' }, 401)
    if (r.motivo === 'propio') return responder({ error: T.sumarse.esTuCurso }, 409)
    if (r.motivo === 'tope') return responder({ error: T.sumarse.lleno }, 409)
    return responderVacio()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/i/[slug]/cursos', operation: 'POST' })
    return NextResponse.json({ error: T.sumarse.error, ...(borradores ? { borradores } : {}) }, { status: 500 })
  }
}
