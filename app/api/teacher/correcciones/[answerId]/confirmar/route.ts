import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { confirmarCorreccion, correccionYaConfirmada, ensayoDelDocente } from '@/lib/correcciones-server'
import { correccionConfirmada, excedeLaDevolucion, LARGO_MAXIMO_DEVOLUCION, type Correccion } from '@/lib/ensayo'
import { mensajeDeCampo } from '@/lib/texto-de-campo'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** Lo que la docente escribió, sin depender del orden de las claves que guarde la base. */
const contenidoDe = (c: Correccion) => JSON.stringify([c.nota, c.devolucion, c.criterios.map((x) => [x.nivel, x.devolucion])])

/**
 * Ronda W · W5 — POST { criterios, nota, devolucion }: el docente confirma (o
 * cambia) la corrección. Recién ahí el alumno ve la nota y la devolución.
 */
export async function POST(req: Request, { params }: { params: Promise<{ answerId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const id = Number((await params).answerId)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: ERRORES_API.noEntendimosLaRespuesta }, { status: 400 })
  try {
    const ensayo = await ensayoDelDocente(teacher.id, id)
    if (!ensayo) {
      // EQD5.1: si ya la había confirmado ella (se guardó y la respuesta no le llegó), no es un error.
      const ya = await correccionYaConfirmada(teacher.id, id)
      if (!ya) return NextResponse.json({ error: ERRORES_API.respuestaNoEncontrada }, { status: 404 })
      const pedida = correccionConfirmada(await req.json().catch(() => null), ya.correccion.criterios)
      const igual = pedida !== null && contenidoDe(pedida) === contenidoDe(ya.correccion)
      return NextResponse.json(igual ? { ok: true, correccion: ya.correccion, nota: ya.nota } : { ok: false, yaCorregida: true, correccion: ya.correccion, nota: ya.nota })
    }
    const cuerpo = await req.json().catch(() => null)
    // LS413: una devolución más larga que el tope se avisa; antes se cortaba sin decirlo.
    if (excedeLaDevolucion(cuerpo)) return NextResponse.json({ error: mensajeDeCampo('largo', LARGO_MAXIMO_DEVOLUCION) }, { status: 400 })
    const correccion = correccionConfirmada(cuerpo, ensayo.rubrica)
    if (!correccion) return NextResponse.json({ error: ERRORES_API.noPudimosEntenderEsaCorreccionRevisala }, { status: 400 })
    const intento = await confirmarCorreccion(teacher.id, ensayo, correccion)
    // EQD5.1: con dos a la vez queda la primera. Si no es la de este pedido, se dice.
    const quedo = await correccionYaConfirmada(teacher.id, id)
    if (quedo && contenidoDe(quedo.correccion) !== contenidoDe(correccion)) {
      return NextResponse.json({ ok: false, yaCorregida: true, correccion: quedo.correccion, nota: quedo.nota })
    }
    // La nota que quedó en el intento (la que ve el alumno), para decirla en el aviso.
    return NextResponse.json({ ok: true, correccion, nota: intento?.score ?? null })
  } catch (error) {
    if (esFaltaDeMigracion(error)) {
      return NextResponse.json({ error: ERRORES_API.laCorreccionTodaviaNoEstaDisponible }, { status: 409 })
    }
    captureRouteFailure(error, { endpoint: '/api/teacher/correcciones/[answerId]/confirmar', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarLaCorreccionProba }, { status: 500 })
  }
}
