import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { leerCuerpoJson } from '@/lib/cuerpo-json'
import { calendarioValido } from '@/lib/instituciones-calendario'
import { guardarCalendario } from '@/lib/instituciones-calendario-server'
import { captureRouteFailure } from '@/lib/observability'
import { datosDeInstitucionValidos, editarInstitucion, obtenerInstitucion } from '@/lib/portal-institucion-server'
import { ADMIN_INSTITUCIONES as T, ERRORES_API } from '@/lib/textos'
import { idDeLaUrl, noExiste, noSePudo, pedidoInvalido, sinMigracion } from '../respuestas'

/** BV2 · Un instituto del portal. GET: con los ids de sus programas. PATCH { nombre, slug, descripcion, carreras }: guarda los datos. Solo admin (404 al resto). */
export const runtime = 'nodejs'

type Contexto = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Contexto) {
  if (!(await getAdminViewer())) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  const id = idDeLaUrl((await params).id)
  if (id === null) return noExiste()
  try {
    const inst = await obtenerInstitucion(id)
    if (inst === 'sin_migracion') return sinMigracion()
    if (!inst) return noExiste()
    return NextResponse.json({ institucion: inst })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]', operation: 'GET' })
    return NextResponse.json({ error: T.noSePudo }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: Contexto) {
  if (!(await getAdminViewer())) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  const id = idDeLaUrl((await params).id)
  if (id === null) return noExiste()
  const cuerpo = await leerCuerpoJson(req)
  if (!cuerpo) return pedidoInvalido()
  // COM4b · `{ calendario }` guarda solo el calendario del instituto (la 081); lo demás sigue como antes.
  if ('calendario' in cuerpo) return patchDelCalendario(id, cuerpo.calendario)
  const datos = datosDeInstitucionValidos(cuerpo)
  if (!datos) return NextResponse.json({ error: T.errores.datos, campo: 'datos' }, { status: 400 })
  try {
    const r = await editarInstitucion(id, datos)
    if (r.ok) return NextResponse.json({ id: r.id })
    if (r.motivo === 'sin_migracion') return sinMigracion()
    if (r.motivo === 'slug_repetido') return NextResponse.json({ error: T.errores.slugRepetido, campo: 'slug' }, { status: 409 })
    if (r.motivo === 'no_existe') return noExiste()
    return NextResponse.json({ error: T.errores.datos, campo: 'datos' }, { status: 400 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]', operation: 'PATCH' })
    return noSePudo()
  }
}

async function patchDelCalendario(id: number, entrada: unknown) {
  const valido = calendarioValido(entrada)
  if (!valido.ok) {
    return NextResponse.json({ error: T.calendario.errores[valido.motivo], campo: 'calendario', motivo: valido.motivo, ...(valido.indice === undefined ? {} : { indice: valido.indice }) }, { status: 400 })
  }
  try {
    const r = await guardarCalendario(id, valido.calendario)
    if (r.ok) return NextResponse.json({ id })
    if (r.motivo === 'sin_migracion') return NextResponse.json({ error: T.calendario.faltaMigracion }, { status: 409 })
    return noExiste()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]', operation: 'PATCH-calendario' })
    return noSePudo()
  }
}
