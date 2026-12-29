import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { leerAutodidacta } from '@/lib/autodidacta-server'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { crearMateriaDelPrograma, materiaDelProgramaDe } from '@/lib/materia-del-programa-server'
import { captureRouteFailure } from '@/lib/observability'
import { programaDelPortal } from '@/lib/portal-institucion-server'
import { PORTAL } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const Cuerpo = z.object({ programa: z.string().min(1).max(120) })

/**
 * BV4 · POST /api/i/<slug>/materias { programa }: arma (o devuelve) la materia personal de quien practica un programa del portal,
 * con una COPIA del temario, sin IA, sin fecha de examen y sin compartir. Idempotente (073). Responde `{ id }` y el navegador va a
 * `/autodidacta/<id>`. Todo lo que no corresponde (portal apagado, programa de otro instituto, borrador, inexistente) es el mismo
 * 404. COM4a (C276): durante el piloto (`MAESTRIA_PILOTO_GRATIS_HASTA`; sin la variable, el piloto sigue) una cuenta con esta materia del instituto tampoco tiene límite ni pase; terminado el piloto, rigen las reglas de siempre (lo gratis y el pase).
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  try {
    const cuerpo = await leerCuerpoJson(req)
    if (cuerpo === null) return pedidoIlegible()
    const leido = Cuerpo.safeParse(cuerpo)
    // Un cuerpo que no es de este formato es lo mismo que un programa que no existe.
    const encontrado = leido.success ? await programaDelPortal(slug, leido.data.programa) : null
    if (!encontrado) return NextResponse.json({ error: PORTAL.errores.noEncontrado }, { status: 404 })

    const viewer = await getViewer()
    if (!viewer) return NextResponse.json({ error: PORTAL.errores.necesitaEntrar }, { status: 401 })
    // L50 (C606): una docente (o la coordinación) mira el portal; no se le crea una materia de práctica.
    if (!viewer.isGuest && viewer.role === 'DOCENTE') return NextResponse.json({ error: PORTAL.portada.asiLoVen }, { status: 403 })

    const yaTiene = await materiaDelProgramaDe(viewer.id, encontrado.programa.id)
    if (yaTiene !== null) return NextResponse.json({ id: yaTiene, creada: false })
    if (!viewer.isGuest) {
      const estado = await leerAutodidacta(viewer.id)
      if (!estado.disponible) return NextResponse.json({ error: PORTAL.errores.noSePudo }, { status: 409 })
    }
    const materia = await crearMateriaDelPrograma(viewer.id, encontrado.programa, { fechaExamen: null, compartir: false })
    if (!materia) return NextResponse.json({ error: PORTAL.errores.noEncontrado }, { status: 404 })
    if (materia.creada && !viewer.isGuest) await escribirContextoDelAlumno(viewer.id)
    return NextResponse.json({ id: materia.id, creada: materia.creada })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/i/[slug]/materias', operation: 'POST' })
    return NextResponse.json({ error: PORTAL.errores.noSePudo }, { status: 500 })
  }
}
