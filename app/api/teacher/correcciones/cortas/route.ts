import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { esPuntajeParcial } from '@/lib/answer-grading'
import { getTeacherViewer } from '@/lib/auth-session'
import { cortaDeLaDocente, cortasParaRevisar, esDeAlguienQueYaNoEsta, revisarCorta } from '@/lib/cortas-revisadas-server'
import { CODIGO_ALUMNO_QUITADO, esValoracion, LARGO_NOTA, limpiarNota } from '@/lib/cortas-revisadas'
import { mensajeDeCampo } from '@/lib/texto-de-campo'
import { captureRouteFailure } from '@/lib/observability'
import { leerModalidad } from '@/lib/modalidad-server'
import { CORTA_DE_QUIEN_SE_FUE, ERRORES_API, vocabularioDe } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BO3 · GET: las respuestas cortas de las tareas de la docente que corrigió la IA (o que quedaron sin corregir),
 * primero las que esperan y después las ya revisadas.
 */
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  try {
    return NextResponse.json({ cortas: await cortasParaRevisar(teacher.id) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/correcciones/cortas', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerLasRespuestasPara }, { status: 500 })
  }
}

/**
 * BO3 · POST { respuestaId, valoracion: 'bien' | 'mal' | 'parcial', nota?, puntaje? }: la docente cambia (o confirma) la corrección
 * de una respuesta corta y el intento se recalcula. Repetirlo con lo mismo no cambia nada; con otra valoración, la reemplaza.
 * Solo si la respuesta es de un grupo de la docente (si no, 404). EQB40.2: la de quien ya no está en el grupo también es
 * 404, con `codigo: 'alumno_quitado'`. EQE2.1: con «parcial», `puntaje` es 0.25, 0.5 (si falta) o 0.75; 1 deja entera una «Parcial» de antes (en cualquier otra vale la mitad).
 */
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { respuestaId?: unknown; valoracion?: unknown; nota?: unknown; puntaje?: unknown } | null
  const id = Number(cuerpo?.respuestaId)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: ERRORES_API.noEntendimosLaRespuesta }, { status: 400 })
  if (!esValoracion(cuerpo?.valoracion)) return NextResponse.json({ error: ERRORES_API.noPudimosEntenderEsaValoracionProba }, { status: 400 })
  if (cuerpo.valoracion === 'parcial' && cuerpo.puntaje !== undefined && cuerpo.puntaje !== 1 && !esPuntajeParcial(cuerpo.puntaje))
    return NextResponse.json({ error: ERRORES_API.noPudimosEntenderEsaValoracionProba }, { status: 400 })
  // LS413: una nota más larga que el tope se avisa; antes se cortaba sin decirlo.
  if (typeof cuerpo?.nota === 'string' && cuerpo.nota.trim().length > LARGO_NOTA) return NextResponse.json({ error: mensajeDeCampo('largo', LARGO_NOTA) }, { status: 400 })
  try {
    const corta = await cortaDeLaDocente(teacher.id, id)
    if (!corta) {
      if (!(await esDeAlguienQueYaNoEsta(teacher.id, id))) return NextResponse.json({ error: ERRORES_API.respuestaNoEncontrada }, { status: 404 })
      // EQB40.2: con su código, para que la pantalla lo diga y saque la tarjeta.
      const modalidad = await leerModalidad(teacher.id)
      const error = modalidad === 'particular' ? CORTA_DE_QUIEN_SE_FUE.particular : CORTA_DE_QUIEN_SE_FUE.grupo(vocabularioDe(modalidad))
      return NextResponse.json({ error, codigo: CODIGO_ALUMNO_QUITADO }, { status: 404 })
    }
    const puntaje = cuerpo.valoracion === 'parcial' && (cuerpo.puntaje === 1 || esPuntajeParcial(cuerpo.puntaje)) ? cuerpo.puntaje : undefined
    const resultado = await revisarCorta(teacher.id, corta, cuerpo.valoracion, limpiarNota(cuerpo.nota), undefined, puntaje)
    return NextResponse.json({ ok: true, valoracion: cuerpo.valoracion, ...resultado })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/correcciones/cortas', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarLaRevisionProba }, { status: 500 })
  }
}
