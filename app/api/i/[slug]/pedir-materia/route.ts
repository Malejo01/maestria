import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { esMismoOrigen } from '@/lib/origen-del-pedido'
import { captureRouteFailure } from '@/lib/observability'
import { armarMarca, esArchivoDePedido, validarPedido } from '@/lib/pedido-de-materia'
import { avisarDelPedido, contarPedidosDelDia, crearBorradorDelPedido, leerProgramaDelPedido, topeSuperado } from '@/lib/pedido-de-materia-server'
import { pedidoDeclaraMasDe } from '@/lib/peso-del-pedido'
import { PESO_MAXIMO_BYTES } from '@/lib/lectura-programa'
import { leerPortal } from '@/lib/portal-institucion-server'
import { validarTemario } from '@/lib/programas-compartidos'
import { PEDIR_MATERIA as T } from '@/lib/textos'

export const runtime = 'nodejs'
export const maxDuration = 90
export const dynamic = 'force-dynamic'

const error = (texto: string, status: number, extra: Record<string, unknown> = {}) => NextResponse.json({ error: texto, ...extra }, { status })

/**
 * BW1b · POST /api/i/<slug>/pedir-materia (multipart: nombre, anio, carrera, email, file): un alumno sin cuenta pide una materia que
 * el portal no tiene. El programa se lee con la MISMA lectura de /admin/programas (leerArchivoDePrograma) y queda como BORRADOR
 * asignado al instituto, marcado «Pedido por un alumno» en `perfil.pedidoDeAlumno`. Avisa por mail a los ADMIN_EMAILS (nunca al alumno).
 *
 * Quién pide: el invitado del portal (cookie de `/entrar`) o una cuenta; sin ninguno, 401. Topes: 3 por invitado y 10 por instituto en
 * 24 h (se cuentan antes de leer, así un pedido rechazado no gasta IA); la lectura pasa por guardAiCall y suma al pool de invitados.
 * Portal apagado, slug inexistente o sin la 074: la 404 de siempre.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  try {
    // CSRF: un pedido del navegador viene de este mismo sitio. Sin Origin (curl, tests de servidor) se deja pasar: no lleva la cookie de nadie.
    if (!esMismoOrigen(req)) return error(T.errores.red, 403)
    if (pedidoDeclaraMasDe(req, PESO_MAXIMO_BYTES)) return error(T.errores.muyGrande, 413)

    const portal = await leerPortal(slug)
    if (!portal) return error(T.errores.noEncontrado, 404)
    const viewer = await getViewer()
    if (!viewer) return error(T.errores.necesitaEntrar, 401)

    const form = await req.formData().catch(() => null)
    if (!form) return error(T.errores.red, 400)
    const carreras = portal.carreras.map((c) => c.nombre).filter(Boolean)
    const valido = validarPedido({ nombre: form.get('nombre'), anio: form.get('anio'), carrera: form.get('carrera'), email: form.get('email') }, carreras)
    if (!valido.ok) return error(valido.error, 400)

    const archivo = form.get('file')
    if (!archivo || typeof archivo === 'string' || archivo.size === 0) return error(T.errores.faltaArchivo, 400)
    if (!esArchivoDePedido(archivo.name, archivo.type)) return error(T.errores.tipoInvalido, 400)
    if (archivo.size > PESO_MAXIMO_BYTES) return error(T.errores.muyGrande, 413)

    const cuentas = await contarPedidosDelDia(portal.id, viewer.id)
    if (!cuentas) return error(T.errores.noEncontrado, 404)
    const tope = topeSuperado(cuentas)
    if (tope) return error(tope === 'invitado' ? T.errores.topeInvitado : T.errores.topeInstituto, 429, { rateLimited: true })

    const lectura = await leerProgramaDelPedido({ nombre: archivo.name, tipo: archivo.type, buffer: Buffer.from(await archivo.arrayBuffer()) })
    if (!lectura.ok) return error(lectura.status === 429 || lectura.status === 503 ? T.errores.topeLectura : T.errores.noSePudoLeer, lectura.status === 400 ? 400 : lectura.status)
    const { respuesta } = lectura
    const temario = validarTemario(respuesta.units)
    if (!temario.ok) return error(T.errores.noSePudoLeer, 422)

    const marca = armarMarca(valido.pedido, viewer.id, new Date())
    const creado = await crearBorradorDelPedido({
      institucionId: portal.id,
      unidades: temario.unidades,
      perfil: { area: respuesta.area, areaConfianza: respuesta.areaConfianza, areaOrigen: respuesta.areaOrigen, metodo: respuesta.extractionMethod },
      marca,
      archivoNombre: archivo.name.slice(0, 200),
      creadoPor: `portal:${portal.slug}`,
    })
    if (creado === 'sin_migracion') return error(T.errores.red, 503)

    // El aviso a los admins nunca tira el pedido (avisarDelPedido no lanza).
    await avisarDelPedido({ programaId: creado.id, instituto: portal.nombre, marca })
    return NextResponse.json({ ok: true })
  } catch (e) {
    captureRouteFailure(e, { endpoint: '/api/i/[slug]/pedir-materia', operation: 'POST' })
    return error(T.errores.red, 500)
  }
}
