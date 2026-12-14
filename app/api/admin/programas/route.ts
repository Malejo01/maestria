import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { validarTemario } from '@/lib/programas-compartidos'
import { crearBorrador, listarProgramas } from '@/lib/programas-compartidos-server'
import { leerArchivoDePrograma } from '@/lib/programas-compartidos-lectura-server'
import { PROGRAMAS_ADMIN as T, ERRORES_API } from '@/lib/textos'
import { pedidoDeclaraMasDe } from '@/lib/peso-del-pedido'
import { PESO_MAXIMO_BYTES } from '@/lib/lectura-programa'

/**
 * BR1 · Programas compartidos del admin. GET: la lista. POST: sube uno o más archivos (campo `file`);
 * cada uno se lee UNA vez con la lectura de BK1 y queda como borrador. Solo ADMIN_EMAILS; para el resto, 404.
 *
 * La pantalla manda un archivo por pedido (cada lectura puede tardar); acá se aceptan hasta 5 por si
 * se llama desde otro lado. El archivo original no se guarda: se lee y se descarta.
 */
export const runtime = 'nodejs'
export const maxDuration = 90

const MAXIMO_POR_PEDIDO = 5

export async function GET() {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  try {
    const programas = await listarProgramas()
    if (programas === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
    return NextResponse.json({ programas })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/programas', operation: 'GET' })
    return NextResponse.json({ error: T.noSePudo }, { status: 500 })
  }
}

interface ResultadoPorArchivo {
  archivo: string
  ok: boolean
  id?: number
  error?: string
}

export async function POST(req: Request) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })

  // LS386: el tope TOTAL del lote (hasta MAXIMO_POR_PEDIDO archivos del peso máximo de un programa) se mira antes de juntar el pedido en memoria.
  if (pedidoDeclaraMasDe(req, MAXIMO_POR_PEDIDO * PESO_MAXIMO_BYTES)) return NextResponse.json({ error: T.errores.pedidoGrande }, { status: 413 })
  const formData = await req.formData().catch(() => null)
  const archivos = (formData?.getAll('file') ?? []).filter((f): f is File => typeof f !== 'string')
  if (archivos.length === 0) return NextResponse.json({ error: T.errores.sinArchivos }, { status: 400 })
  if (archivos.length > MAXIMO_POR_PEDIDO) return NextResponse.json({ error: T.errores.demasiadosArchivos(MAXIMO_POR_PEDIDO) }, { status: 400 })

  const resultados: ResultadoPorArchivo[] = []
  for (const archivo of archivos) {
    try {
      const lectura = await leerArchivoDePrograma({ nombre: archivo.name, tipo: archivo.type, buffer: Buffer.from(await archivo.arrayBuffer()) })
      if (!lectura.ok) {
        resultados.push({ archivo: archivo.name, ok: false, error: lectura.error })
        continue
      }
      const { respuesta } = lectura
      const temario = validarTemario(respuesta.units)
      if (!temario.ok) {
        resultados.push({ archivo: archivo.name, ok: false, error: temario.error })
        continue
      }
      const nombreDelArchivo = archivo.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim()
      const creado = await crearBorrador({
        nombre: (respuesta.titulo || nombreDelArchivo || 'Programa').slice(0, 120),
        carrera: '',
        anio: null,
        nivel: 'Superior',
        unidades: temario.unidades,
        perfil: { area: respuesta.area, areaConfianza: respuesta.areaConfianza, areaOrigen: respuesta.areaOrigen, metodo: respuesta.extractionMethod },
        archivoNombre: archivo.name.slice(0, 200),
        creadoPor: admin.email ?? admin.displayName,
      })
      if (creado === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
      resultados.push({ archivo: archivo.name, ok: true, id: creado.id })
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/admin/programas', operation: 'POST' })
      resultados.push({ archivo: archivo.name, ok: false, error: T.errores.noSePudoLeer })
    }
  }
  return NextResponse.json({ resultados })
}
