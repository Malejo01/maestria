import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { cursosDisponibles } from '@/lib/cursos-institucion-server'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { errorParaLog } from '@/lib/log-seguro'
import { materiaDocenteDelPrograma, programaDelCursoParaArmar } from '@/lib/materia-del-programa-server'
import { captureRouteFailure } from '@/lib/observability'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'
import { upsertTeacherSubject } from '@/lib/subjects'
import { BANCO_EN_ARMAR, INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

/**
 * L11-3 · POST /api/teacher/institucion/cursos/[id]/materia → { materiaId }. Crea (o reusa) la materia de la docente copiada del
 * programa del curso, para llevarla a Armar. Sin las llaves, un curso ajeno o cerrado, o quien ya no es del instituto: 404.
 * C334: no mira el plan (tests/supuestos-institucion.test.ts, «nadie paga nada nuevo»). Copiar el programa del curso no gasta IA, se
 * deduplica por programa y solo lo hace una docente del instituto; lo que gasta en Armar pasa por los controles de `generate-quiz`.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await cursosDisponibles())) return noEncontrado()
    const teacher = await getTeacherViewer()
    if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
    const id = idPositivoDeRuta((await params).id)
    if (id === null) return noEncontrado()
    const programaId = await programaDelCursoParaArmar(teacher.id, id)
    if (programaId === null) return noEncontrado()
    const programa = await obtenerPrograma(String(programaId))
    if (!programa || programa === 'sin_migracion') return noEncontrado()
    const materia = await materiaDocenteDelPrograma(teacher.id, programa)
    if (!materia) return NextResponse.json({ error: BANCO_EN_ARMAR.curso.error }, { status: 500 })
    if (materia.creada) {
      marcarHitoDespues(teacher.id, 'primera_materia') // AW1
      try {
        await upsertTeacherSubject({ programId: materia.id, subjectName: materia.nombre, iconName: 'book-open', colorName: 'teal', nivel: programa.nivel })
      } catch (registryError) {
        console.error('No se pudo registrar la materia en el indice de materias', errorParaLog(registryError))
      }
    }
    return NextResponse.json({ materiaId: materia.id })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/cursos/[id]/materia', operation: 'POST' })
    return NextResponse.json({ error: BANCO_EN_ARMAR.curso.error }, { status: 500 })
  }
}
