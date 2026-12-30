import { after, NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdminViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { ESTADOS_DE_PROGRAMA, TOPE_CUERPO_BYTES, validarDatosDelPrograma, validarTemario } from '@/lib/programas-compartidos'
import { avisarMateriaPublicada, borrarEmailsDelAviso } from '@/lib/pedido-de-materia-server'
import { actualizarPrograma, cambiarEstado, obtenerPrograma } from '@/lib/programas-compartidos-server'
import { PROGRAMAS_ADMIN as T, ERRORES_API } from '@/lib/textos'

/**
 * COM8b · Corre `tarea` después de responder (`after`) y, fuera de un pedido, en segundo plano. Nunca lanza ni hace esperar al admin:
 * si falla, va a Sentry.
 */
function despuesDeResponder(tarea: () => Promise<unknown>, operation: string) {
  const segura = async () => {
    try {
      await tarea()
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/admin/programas/[clave]', operation })
    }
  }
  try {
    after(segura)
  } catch {
    void segura()
  }
}

/** L62 · Los nombres que siembran «Cargar a mano» y el editor: con ellos no se publica. */
function tieneRelleno(unidades: readonly { name: string; topics: readonly { name: string }[] }[]): boolean {
  const relleno = [T.aMano.unidadSembrada, T.aMano.temaSembrado].map((t) => t.toLowerCase())
  return unidades.some((u) => [u, ...u.topics].some((x) => relleno.includes(x.name.trim().toLowerCase())))
}

const NO_ENCONTRADO = () => NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })

const cuerpo = z.object({
  nombre: z.unknown().optional(),
  carrera: z.unknown().optional(),
  anio: z.unknown().optional(),
  nivel: z.unknown().optional(),
  temario: z.unknown().optional(),
  estado: z.enum(ESTADOS_DE_PROGRAMA).optional(),
  /** La `version` que la pantalla tenía al abrir: si no coincide, otra persona guardó antes (409). */
  version: z.string().max(64).optional(),
})

export async function GET(_req: Request, { params }: { params: Promise<{ clave: string }> }) {
  const admin = await getAdminViewer()
  if (!admin) return NO_ENCONTRADO()
  try {
    const programa = await obtenerPrograma((await params).clave)
    if (programa === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
    if (!programa) return NextResponse.json({ error: T.errores.noExiste }, { status: 404 })
    return NextResponse.json({ programa })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/programas/[clave]', operation: 'GET' })
    return NextResponse.json({ error: T.noSePudo }, { status: 500 })
  }
}

/**
 * BR1 · Un programa compartido (por id o por slug). GET: el programa completo. PATCH: guarda los datos y el
 * temario editados y/o cambia el estado (publicar, archivar). Si vienen las dos cosas, primero se guarda y
 * después se cambia el estado. Solo ADMIN_EMAILS; para el resto, 404.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ clave: string }> }) {
  const admin = await getAdminViewer()
  if (!admin) return NO_ENCONTRADO()

  const texto = await req.text().catch(() => '')
  if (texto.length > TOPE_CUERPO_BYTES) return NextResponse.json({ error: T.errores.cuerpoGrande }, { status: 413 })
  let crudo: unknown = null
  try {
    crudo = JSON.parse(texto)
  } catch {
    crudo = null
  }
  const pedido = cuerpo.safeParse(crudo)
  if (!pedido.success) return NextResponse.json({ error: T.errores.estadoInvalido }, { status: 400 })
  const { nombre, carrera, anio, nivel, temario, estado, version } = pedido.data
  const edita = temario !== undefined || nombre !== undefined || carrera !== undefined || anio !== undefined || nivel !== undefined
  if (!edita && !estado) return NextResponse.json({ error: T.errores.estadoInvalido }, { status: 400 })

  try {
    const actual = await obtenerPrograma((await params).clave)
    if (actual === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
    if (!actual) return NextResponse.json({ error: T.errores.noExiste }, { status: 404 })

    if (edita) {
      const datos = validarDatosDelPrograma({
        nombre: nombre ?? actual.nombre,
        carrera: carrera ?? actual.carrera,
        anio: anio === undefined ? actual.anio : anio,
        nivel: nivel ?? actual.nivel,
      })
      if (!datos.ok) return NextResponse.json({ error: datos.error }, { status: 400 })
      const unidades = temario === undefined ? ({ ok: true, unidades: actual.temario } as const) : validarTemario(temario)
      if (!unidades.ok) return NextResponse.json({ error: unidades.error }, { status: 400 })
      // Guardar uno ya publicado también es publicar.
      const sePublica = estado === 'publicado' || (!estado && actual.estado === 'publicado')
      if (sePublica && tieneRelleno(unidades.unidades)) return NextResponse.json({ error: T.errores.textoDeRelleno }, { status: 400 })
      const guardado = await actualizarPrograma(actual.id, datos.datos, unidades.unidades, version)
      if (guardado === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
      if (guardado === 'no_existe') return NextResponse.json({ error: T.errores.noExiste }, { status: 404 })
      if (guardado === 'conflicto') return NextResponse.json({ error: T.errores.cambioAjeno, codigo: 'conflicto' }, { status: 409 })
    }

    // K20-3: publicar sin mandar temario publica lo guardado; que pase la misma validación.
    if (estado === 'publicado' && !edita) {
      const guardadas = validarTemario(actual.temario)
      if (!guardadas.ok) return NextResponse.json({ error: guardadas.error }, { status: 400 })
      if (tieneRelleno(guardadas.unidades)) return NextResponse.json({ error: T.errores.textoDeRelleno }, { status: 400 })
    }

    if (estado) {
      // Si ya se guardó arriba, el chequeo de concurrencia ya se hizo (y `actualizado_el` cambió).
      const cambio = await cambiarEstado(actual.id, estado, edita ? undefined : version)
      if (cambio === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
      if (cambio === 'no_existe') return NextResponse.json({ error: T.errores.noExiste }, { status: 404 })
      if (cambio === 'conflicto') return NextResponse.json({ error: T.errores.cambioAjeno, codigo: 'conflicto' }, { status: 409 })
      if (cambio === 'transicion') return NextResponse.json({ error: T.errores.estadoInvalido }, { status: 409 })
      // COM8b (C296): ya publicado, se le avisa a quien pidió la materia; al archivar se borran los emails que seguían pendientes.
      // Sin esperar y sin poder hacer fallar al admin (apagado por defecto: MAESTRIA_AVISO_MATERIA_PUBLICADA).
      if (estado === 'publicado') despuesDeResponder(() => avisarMateriaPublicada(actual.id), 'avisarMateriaPublicada')
      if (estado === 'archivado') despuesDeResponder(() => borrarEmailsDelAviso(actual.id), 'borrarEmailsDelAviso')
    }

    const despues = await obtenerPrograma(String(actual.id))
    return NextResponse.json({ ok: true, programa: despues && despues !== 'sin_migracion' ? despues : null })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/programas/[clave]', operation: 'PATCH' })
    return NextResponse.json({ error: T.errores.noSePudoGuardar }, { status: 500 })
  }
}
