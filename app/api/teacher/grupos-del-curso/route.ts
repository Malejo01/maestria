import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { gruposDelCursoDeLaDocente } from '@/lib/grupo-del-curso-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** L59 (K9) · GET /api/teacher/grupos-del-curso — los códigos, grupos y materias suyos de un curso del instituto. */
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenVerGrupos }, { status: 403 })
  return NextResponse.json(await gruposDelCursoDeLaDocente(teacher.id))
}
