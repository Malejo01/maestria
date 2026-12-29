import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { esMismoOrigen } from '@/lib/origen-del-pedido'
import { captureRouteFailure } from '@/lib/observability'
import { armarMarca, emailParaElAviso, esArchivoDePedido, PESO_MAXIMO_DEL_PEDIDO, validarPedido } from '@/lib/pedido-de-materia'
import { avisarDelPedido, contarPedidosDelDia, crearBorradorDelPedido, elAvisoPuedeSalir, guardarAvisoDelPedido, leerProgramaDelPedido, topeSuperado } from '@/lib/pedido-de-materia-server'
import { pedidoDeclaraMasDe } from '@/lib/peso-del-pedido'
import { pedidosEnCurso, reservarPedido } from '@/lib/pedidos-en-curso'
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
 * asignado al instituto, marcado «Pedido por un alumno» en `perfil.pedidoDeAlumno`. Avisa por mail a los ADMIN_EMAILS. Al alumno solo se
 * le avisa si tildó la casilla «Avisame» (COM8, y solo si el mail puede salir): su email va a `avisos_de_pedido`, nunca a la marca.
 * Si el mail no puede salir, el email que llegue se ignora (C682).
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
    if (pedidoDeclaraMasDe(req, PESO_MAXIMO_DEL_PEDIDO)) return error(T.errores.muyGrande, 413)

    const portal = await leerPortal(slug)
    if (!portal) return error(T.errores.noEncontrado, 404)
    const viewer = await getViewer()
    if (!viewer) return error(T.errores.necesitaEntrar, 401)

    const form = await req.formData().catch(() => null)
    if (!form) return error(T.errores.red, 400)
    const carreras = portal.carreras.map((c) => c.nombre).filter(Boolean)
    // L57 (C682): sin el aviso por mail, el email que llegue no se mira ni se guarda (el formulario ni lo pide).
    const conAviso = await elAvisoPuedeSalir()
    const valido = validarPedido({ nombre: form.get('nombre'), anio: form.get('anio'), carrera: form.get('carrera'), ...(conAviso ? { email: form.get('email'), avisame: form.get('avisame') } : {}) }, carreras)
    if (!valido.ok) return error(valido.error, 400)

    const archivo = form.get('file')
    if (!archivo || typeof archivo === 'string' || archivo.size === 0) return error(T.errores.faltaArchivo, 400)
    if (!esArchivoDePedido(archivo.name, archivo.type)) return error(T.errores.tipoInvalido, 400)
    if (archivo.size > PESO_MAXIMO_DEL_PEDIDO) return error(T.errores.muyGrande, 413)

    const cuentas = await contarPedidosDelDia(portal.id, viewer.id)
    if (!cuentas) return error(T.errores.noEncontrado, 404)
    // Se suman los pedidos que se están leyendo ahora: si no, varios en paralelo pasan todos con la cuenta en 0 (revisión de BW).
    const enVuelo = pedidosEnCurso(portal.id, viewer.id)
    const tope = topeSuperado({ delInstituto: cuentas.delInstituto + enVuelo.delInstituto, delInvitado: cuentas.delInvitado + enVuelo.delInvitado })
    if (tope) return error(tope === 'invitado' ? T.errores.topeInvitado : T.errores.topeInstituto, 429, { rateLimited: true })

    const liberar = reservarPedido(portal.id, viewer.id)
    try {
      const lectura = await leerProgramaDelPedido({ nombre: archivo.name, tipo: archivo.type, buffer: Buffer.from(await archivo.arrayBuffer()) })
      if (!lectura.ok && lectura.pdfGrande) return error(lectura.error, lectura.status)
      if (!lectura.ok) return error(lectura.status === 429 || lectura.status === 503 ? T.errores.topeLectura : T.errores.noSePudoLeer, lectura.status === 400 ? 400 : lectura.status)
      const { respuesta } = lectura
      const temario = validarTemario(respuesta.units)
      if (!temario.ok) return error(T.errores.noSePudoLeer, 422)

      // COM8a (C294) y L57 (C682): el email NUNCA va a la marca; si tildó la casilla va a avisos_de_pedido y si no, no se guarda en ningún lado.
      const marca = armarMarca(valido.pedido, viewer.id, new Date(), true)
      const creado = await crearBorradorDelPedido({
        institucionId: portal.id,
        unidades: temario.unidades,
        perfil: { area: respuesta.area, areaConfianza: respuesta.areaConfianza, areaOrigen: respuesta.areaOrigen, metodo: respuesta.extractionMethod },
        marca,
        archivoNombre: archivo.name.slice(0, 200),
        creadoPor: `portal:${portal.slug}`,
      })
      if (creado === 'sin_migracion') return error(T.errores.red, 503)

      // El aviso al alumno: una fila con su consentimiento. Si no se pudo guardar, el pedido sigue en pie (no se avisa a esa persona).
      // COM8c: aunque llegue `avisame`, si el mail no puede salir no se guarda ni el email ni la fila.
      const emailDelAviso = emailParaElAviso(valido.pedido)
      if (emailDelAviso) {
        try {
          await guardarAvisoDelPedido({ programaId: creado.id, userId: viewer.id, email: emailDelAviso, textoVersion: T.avisameVersion })
        } catch (e) {
          captureRouteFailure(e, { endpoint: '/api/i/[slug]/pedir-materia', operation: 'guardarAviso' })
        }
      }

      // El aviso a los admins nunca tira el pedido (avisarDelPedido no lanza).
      await avisarDelPedido({ programaId: creado.id, instituto: portal.nombre, marca })
      return NextResponse.json({ ok: true })
    } finally {
      liberar()
    }
  } catch (e) {
    captureRouteFailure(e, { endpoint: '/api/i/[slug]/pedir-materia', operation: 'POST' })
    return error(T.errores.red, 500)
  }
}
