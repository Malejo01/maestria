import { NextResponse } from 'next/server'
import { esIdDeTexto } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { examenParaElInforme, LARGO_MAXIMO_PROXIMOS_PASOS } from '@/lib/informe-familia'
import { mensajeDeCampo } from '@/lib/texto-de-campo'
import { examenesDelAlumno } from '@/lib/informe-examenes-server'
import { crearLinkDeInforme, informesDisponibles, linksDelAlumno } from '@/lib/informe-familia-server'
import { urlDelPedido } from '@/lib/sitio'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

function idDecodificado(valor: string): string | null {
  try {
    const decodificado = decodeURIComponent(valor)
    // LS298b: un id con NUL o de largo absurdo tampoco es de nadie.
    return esIdDeTexto(decodificado) ? decodificado : null
  } catch {
    return null
  }
}

/**
 * Ronda V · V4 — Los links del informe para la familia de un alumno.
 *   GET  → { disponible, links, examen }   (sin la 047, disponible: false; `examen`: el que va en el informe, o null)
 *   POST { proximosPasos } → { link, venceEl }   (el token se ve una sola vez)
 * Sólo de alumnos del docente.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const { userId } = await params
  try {
    if (!(await informesDisponibles())) return NextResponse.json({ disponible: false, links: [] })
    const alumno = idDecodificado(userId)
    if (alumno === null) return NextResponse.json({ disponible: true, links: [], examen: null })
    // AO7: qué examen va a ir en el informe (el mismo que arma el informe público); sin él, el diálogo lo avisa.
    const examen = await examenesDelAlumno(teacher.id, alumno)
      .then((lista) => examenParaElInforme(lista, new Date()))
      .catch((errorDelExamen) => {
        // Sin el examen el diálogo lo avisa (AO7); LS318: la falla de lectura también va a Sentry.
        captureRouteFailure(errorDelExamen, { endpoint: '/api/teacher/alumnos/[userId]/informes', operation: 'examen' })
        return null
      })
    return NextResponse.json({ disponible: true, links: await linksDelAlumno(teacher.id, alumno), examen: examen ? { fecha: examen.fecha, materia: examen.materia } : null })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/[userId]/informes', operation: 'GET' })
    return NextResponse.json({ disponible: false, links: [] })
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const { userId } = await params
  const cuerpo = (await req.json().catch(() => null)) as { proximosPasos?: unknown } | null
  try {
    // LS413: más largo que el tope se avisa; antes los próximos pasos se cortaban sin decirlo.
    const pasos = String(cuerpo?.proximosPasos ?? '').trim()
    if (pasos.length > LARGO_MAXIMO_PROXIMOS_PASOS) return NextResponse.json({ error: mensajeDeCampo('largo', LARGO_MAXIMO_PROXIMOS_PASOS) }, { status: 400 })
    if (!(await informesDisponibles())) return NextResponse.json({ error: ERRORES_API.todaviaNoDisponible }, { status: 409 })
    // LS273: un id con codificación rota no es un alumno de nadie (antes: 500).
    const alumno = idDecodificado(userId)
    if (alumno === null) return NextResponse.json({ error: 'Ese alumno no está en tus grupos.' }, { status: 404 })
    const creado = await crearLinkDeInforme(teacher.id, alumno, String(cuerpo?.proximosPasos ?? ''))
    if (!creado) return NextResponse.json({ error: 'Ese alumno no está en tus grupos.' }, { status: 404 })
    return NextResponse.json({ link: `${urlDelPedido(req)}/informe/${creado.token}`, venceEl: creado.venceEl })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/[userId]/informes', operation: 'POST' })
    return NextResponse.json({ error: 'No pudimos armar el link. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
