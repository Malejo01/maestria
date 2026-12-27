import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { esIdDeLaBase } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { marcarRevisadoPorDocente } from '@/lib/reportes-server'
import { ERRORES_API, REPORTES_DEL_GRUPO } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** PATCH /api/teacher/grupos/[id]/reportes/[reporteId] — EQC13.2: «Ya la revisé». El de otro grupo o docente: 404. */
export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string; reporteId: string }> }) {
  const docente = await getTeacherViewer()
  if (!docente) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  const { id, reporteId } = await params
  const grupo = Number(id)
  const reporte = Number(reporteId)
  if (!esIdDeLaBase(grupo) || !esIdDeLaBase(reporte)) return NextResponse.json({ error: ERRORES_API.noReconocemosLoQueElegisteRecarga }, { status: 400 })

  try {
    const resultado = await marcarRevisadoPorDocente(docente.id, grupo, reporte)
    if (resultado === 'no_existe') return NextResponse.json({ error: REPORTES_DEL_GRUPO.yaNoEsta }, { status: 404 })
    if (resultado === 'sin_migracion') return NextResponse.json({ error: REPORTES_DEL_GRUPO.noSePudo }, { status: 503 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reportes/[reporteId]', operation: 'PATCH' })
    return NextResponse.json({ error: REPORTES_DEL_GRUPO.noSePudo }, { status: 500 })
  }
}
