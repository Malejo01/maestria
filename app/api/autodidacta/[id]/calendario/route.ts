import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { idDeLaBaseDeRuta } from '@/lib/id-valido'
import { leerMateriaPersonal } from '@/lib/autodidacta-server'
import { diasHastaElExamen } from '@/lib/autodidacta'
import { armarCalendario } from '@/lib/calendario-del-examen'
import { urlDelPedido } from '@/lib/sitio'
import { captureRouteFailure } from '@/lib/observability'
import { AUTODIDACTA, ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * CG1 · GET: el `.ics` del examen y del recordatorio diario de «Practicar {materia}». No guarda nada.
 * Solo la dueña, con cuenta: el proxy deja pasar `/api/autodidacta` a los invitados, así que acá un invitado es 401.
 * Ajena, archivada, sin fecha (la del portal no la tiene) o con el examen ya pasado: 404.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const id = idDeLaBaseDeRuta((await params).id)
  if (!id) return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
  try {
    const ahora = new Date()
    const materia = await leerMateriaPersonal(viewer.id, id, ahora)
    if (!materia || !materia.fechaExamen || diasHastaElExamen(ahora, materia.fechaExamen) < 0) {
      return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    }
    const ics = armarCalendario({ materiaId: materia.id, materia: materia.nombre, fechaExamen: materia.fechaExamen, origen: urlDelPedido(req), hoy: ahora })
    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="${AUTODIDACTA.calendario.archivo(materia.id)}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/calendario', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCargarLosDatos }, { status: 500 })
  }
}
