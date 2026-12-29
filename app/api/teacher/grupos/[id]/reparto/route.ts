import { NextResponse } from 'next/server'
import { esIdDeLaBase, idDeLaBaseDeRuta, ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { bloqueoIndividual, resumenDelPlan } from '@/lib/planes-server'
import { diagnosticoDisponible } from '@/lib/diagnostico-server'
import {
  alumnosQueRecibenAlgo,
  cuestionariosNecesarios,
  cuestionariosQueQuedan,
  entranTodas,
  planDePractica,
  sinLosExcluidos,
} from '@/lib/reparto-practica'
import { crearReparto, proponerDelDiagnostico, tieneLa053, ultimoReparto } from '@/lib/reparto-practica-server'
import { REPARTO, ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const pedidoSchema = z.object({
  diagnosticoId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE),
  /** Los alumnos que la docente destildó. */
  excluidos: z.array(z.string().min(1)).max(500).default([]),
})

const idDelGrupo = idDeLaBaseDeRuta

/**
 * GET /api/teacher/grupos/[id]/reparto?diagnosticoId=N
 *
 * AD3: la vista previa de «Mandar la práctica que le corresponde a cada uno»:
 * por unidad, qué alumnos la reciben (los de menos del 60 % en algún tema), los
 * que no necesitan nada y los que no rindieron, cuántos cuestionarios gasta y
 * cuántos le quedan a la docente. Incluye el último reparto en pie, para
 * retomar (aprobar lo que falta o deshacer). `disponible: false` sin la 053.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const classroomId = idDelGrupo((await params).id)
  const diagnosticoId = Number(new URL(req.url).searchParams.get('diagnosticoId'))
  if (!classroomId || !esIdDeLaBase(diagnosticoId)) {
    return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  }

  try {
    if (!(await diagnosticoDisponible()) || !(await tieneLa053())) return NextResponse.json({ disponible: false })
    const datos = await proponerDelDiagnostico(teacher.id, classroomId, diagnosticoId)
    if (!datos) return NextResponse.json({ error: ERRORES_API.diagnosticoNoEsTuyo }, { status: 404 })
    // LS489: después de comprobar que el diagnóstico es suyo, las dos lecturas del plan van juntas.
    const [bloqueo, plan] = await Promise.all([bloqueoIndividual(teacher.id, teacher.email, { grupoId: classroomId }), resumenDelPlan(teacher.id, teacher.email, new Date(), { grupoId: classroomId })])
    return NextResponse.json({
      disponible: true,
      // En el Aula las tareas a un subconjunto no vienen (B1): se dice antes de armar nada.
      permitido: bloqueo === null,
      propuesta: datos.propuesta,
      necesarios: cuestionariosNecesarios(datos.propuesta),
      quedan: cuestionariosQueQuedan(plan),
      reparto: await ultimoReparto(teacher.id, classroomId, diagnosticoId),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reparto', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosArmarLaPropuestaProba },
      { status: 500 },
    )
  }
}

/**
 * POST /api/teacher/grupos/[id]/reparto — { diagnosticoId, excluidos }
 *
 * AD3: la docente confirmó la vista previa. Se vuelve a armar la propuesta acá
 * (no se confía en la del cliente), se sacan los destildados y se guarda el
 * reparto: una práctica por unidad con sus alumnos. NO genera nada todavía (la
 * generación cuesta y se pide de a una: …/[repartoId]/generar). Si no entran
 * todas las prácticas en los cuestionarios que le quedan, no guarda nada: nunca
 * se manda a medias sin avisar.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const classroomId = idDelGrupo((await params).id)
  const pedido = pedidoSchema.safeParse(await req.json().catch(() => null))
  if (!classroomId || !pedido.success) return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })

  try {
    if (!(await tieneLa053())) return NextResponse.json({ error: REPARTO.errores.sinActualizar }, { status: 409 })
    const bloqueo = await bloqueoIndividual(teacher.id, teacher.email, { grupoId: classroomId })
    if (bloqueo) return bloqueo

    const datos = await proponerDelDiagnostico(teacher.id, classroomId, pedido.data.diagnosticoId)
    if (!datos) return NextResponse.json({ error: ERRORES_API.diagnosticoNoEsTuyo }, { status: 404 })
    // Un reparto en pie por diagnóstico: un doble clic o un segundo pedido no arma otro.
    if (await ultimoReparto(teacher.id, classroomId, pedido.data.diagnosticoId)) {
      return NextResponse.json({ error: REPARTO.errores.yaHayReparto }, { status: 409 })
    }
    const propuesta = sinLosExcluidos(datos.propuesta, new Set(pedido.data.excluidos))
    // Una unidad sin temas con los que armar un cuestionario no se puede mandar.
    const practicas = propuesta.practicas.filter((p) => planDePractica(p) !== null)
    if (practicas.length === 0) return NextResponse.json({ error: REPARTO.errores.sinPracticas }, { status: 400 })

    const recortada = { ...propuesta, practicas }
    const necesarios = cuestionariosNecesarios(recortada)
    const quedan = cuestionariosQueQuedan(await resumenDelPlan(teacher.id, teacher.email, new Date(), { grupoId: classroomId }))
    if (!entranTodas(necesarios, quedan)) {
      return NextResponse.json({ error: REPARTO.errores.noEntran(necesarios, quedan ?? 0), necesarios, quedan }, { status: 409 })
    }

    const repartoId = await crearReparto({
      teacherId: teacher.id,
      classroomId,
      diagnosticoId: pedido.data.diagnosticoId,
      propuesta: recortada,
    })
    return NextResponse.json({ repartoId, practicas: practicas.length, alumnos: alumnosQueRecibenAlgo(recortada) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reparto', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosArmarElRepartoProba },
      { status: 500 },
    )
  }
}
