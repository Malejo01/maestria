import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { crearInvitaciones, leerGrupoParaImportar } from '@/lib/importar-alumnos-server'
import { TOPE_POR_PEDIDO, normalizarNombreImportado, planearImportacion } from '@/lib/importar-alumnos'
import { lugaresParaImportar } from '@/lib/planes-server'
import { IMPORTAR_ALUMNOS as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const idDe = async (params: Promise<{ id: string }>) => {
  const id = Number((await params).id)
  return Number.isInteger(id) && id > 0 ? id : null
}

/**
 * GET /api/teacher/grupos/[id]/importar
 *
 * AP1: lo que la vista previa necesita de ese grupo: los nombres que ya están
 * (alumnos e invitaciones), cuántos lugares quedan (`libres`, null = sin tope)
 * y el cuerpo del muro/límite para mostrar si la lista no entra.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Solo docentes' }, { status: 403 })
  const grupoId = await idDe(params)
  if (!grupoId) return NextResponse.json({ error: T.errores.grupo }, { status: 400 })

  try {
    const grupo = await leerGrupoParaImportar(teacher.id, grupoId)
    if (!grupo) return NextResponse.json({ error: T.errores.noEsTuyo }, { status: 404 })
    const { libres, limite } = await lugaresParaImportar(teacher.id, teacher.email)
    return NextResponse.json({ grupo: { id: grupo.id, nombre: grupo.nombre }, existentes: grupo.existentes, libres, limite })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/importar', operation: 'GET' })
    return NextResponse.json({ error: T.errores.leer, details: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}

const cuerpoSchema = z.object({ nombres: z.array(z.string()).min(1) })

/**
 * POST /api/teacher/grupos/[id]/importar   { nombres: string[] }
 *
 * AP1: crea las invitaciones del grupo de una vez (una sola sentencia). El
 * servidor decide otra vez, sin confiar en la vista previa: repetidos, los que
 * ya están, y el cupo (los que no entran no se crean). Hasta 200 por pedido.
 * Responde cuántos se crearon y cuáles se saltearon, con el motivo. Si no entra
 * ninguno por el cupo, 402 con el cuerpo que la UI sabe leer.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Solo docentes' }, { status: 403 })
  const grupoId = await idDe(params)
  if (!grupoId) return NextResponse.json({ error: T.errores.grupo }, { status: 400 })

  const cuerpo = cuerpoSchema.safeParse(await req.json().catch(() => null))
  if (!cuerpo.success) return NextResponse.json({ error: T.errores.vacio }, { status: 400 })
  const nombres = cuerpo.data.nombres.map(normalizarNombreImportado).filter(Boolean)
  if (nombres.length === 0) return NextResponse.json({ error: T.errores.vacio }, { status: 400 })
  if (nombres.length > TOPE_POR_PEDIDO) return NextResponse.json({ error: T.errores.tope(TOPE_POR_PEDIDO) }, { status: 400 })

  try {
    const grupo = await leerGrupoParaImportar(teacher.id, grupoId)
    if (!grupo) return NextResponse.json({ error: T.errores.noEsTuyo }, { status: 404 })

    const { libres, limite } = await lugaresParaImportar(teacher.id, teacher.email)
    const plan = planearImportacion(nombres, grupo.existentes, libres)
    if (plan.crear.length === 0 && plan.saltados.some((s) => s.motivo === 'sin_cupo') && limite) {
      return NextResponse.json({ ...limite, saltados: plan.saltados }, { status: 402 })
    }

    const creados = await crearInvitaciones(grupo.id, plan.crear)
    return NextResponse.json({ creados, saltados: plan.saltados, limite: plan.saltados.some((s) => s.motivo === 'sin_cupo') ? limite : null })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/importar', operation: 'POST' })
    return NextResponse.json({ error: T.errores.crear, details: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}
