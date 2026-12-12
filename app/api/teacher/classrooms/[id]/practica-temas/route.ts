import { NextResponse } from 'next/server'
import { leerCuerpoJson } from '@/lib/cuerpo-json'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { fijarTemasAbiertos, temasDeLaPracticaDelGrupo } from '@/lib/practica-temas-server'
import { PRACTICA_TEMAS } from '@/lib/textos'

export const dynamic = 'force-dynamic'

// LS298c: un id que no entra en un int4 no puede existir; se corta acá en vez de dar 500 desde la base.
function idDe(raw: string): number | null {
  const n = Number(raw)
  return esIdDeLaBase(n) ? n : null
}

/**
 * GET — AK1: el temario del grupo y los temas abiertos a la práctica.
 * `disponible: false` sin la migración 056: la interfaz no muestra la opción
 * y la práctica sigue sobre todo el temario (la válvula).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })
  const classroomId = idDe((await params).id)
  if (!classroomId) return NextResponse.json({ error: 'No reconocemos ese grupo. Elegí otro y probá de nuevo.' }, { status: 400 })

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 })
    const temas = await temasDeLaPracticaDelGrupo(classroomId)
    if (!temas) return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 })
    return NextResponse.json(temas)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/practica-temas', operation: 'GET' })
    // Ante la duda, la opción no aparece y la práctica sigue como estaba.
    return NextResponse.json({ disponible: false, unidades: [], abiertos: null })
  }
}

/** PATCH { temas: string[] | null } — fija los temas abiertos de un grupo propio (null = todo el temario). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })
  const classroomId = idDe((await params).id)
  if (!classroomId) return NextResponse.json({ error: 'No reconocemos ese grupo. Elegí otro y probá de nuevo.' }, { status: 400 })

  // LS365: `leerCuerpoJson` también descarta un texto o un número suelto (`'temas' in 123` lanzaba y daba 500).
  const cuerpo = (await leerCuerpoJson(req)) as { temas?: unknown } | null
  if (!cuerpo || !('temas' in cuerpo)) return NextResponse.json({ error: 'Faltan los temas' }, { status: 400 })

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 })
    const resultado = await fijarTemasAbiertos(classroomId, teacher.id, cuerpo.temas)
    if (resultado.ok) return NextResponse.json({ abiertos: resultado.abiertos })
    if (resultado.motivo === 'sin_migracion') return NextResponse.json({ error: 'Esta opción todavía no está disponible' }, { status: 409 })
    if (resultado.motivo === 'no_es_suyo') return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 })
    if (resultado.motivo === 'vacio') return NextResponse.json({ error: PRACTICA_TEMAS.docente.sinElegir }, { status: 400 })
    return NextResponse.json({ error: 'Esos temas no son del temario de este grupo' }, { status: 400 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/practica-temas', operation: 'PATCH' })
    return NextResponse.json({ error: PRACTICA_TEMAS.docente.errorAlGuardar }, { status: 500 })
  }
}
