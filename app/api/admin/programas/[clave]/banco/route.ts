import { NextResponse } from 'next/server'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { dailyBudgetUsd, readDailySpend } from '@/lib/ai-usage'
import { getViewer } from '@/lib/auth-session'
import { idModeloPara, modeloPara } from '@/lib/modelos-ia'
import { captureRouteFailure } from '@/lib/observability'
import {
  estimarCostoDelBanco,
  MAXIMO_DE_IDS_POR_RETIRO,
  MAXIMO_DEL_DETALLE_DE_RETIRO,
  MOTIVOS_DE_RETIRO,
  PREGUNTAS_POR_TEMA_DEL_BANCO,
} from '@/lib/programas-compartidos-banco'
import {
  armarLote,
  bancoDelProgramaPrendido,
  costosDelBanco,
  depsDelLoteDeLaRuta,
  generarTemaConIA,
  institucionDelPrograma,
  LoteCorriendoError,
  reactivar,
  rescatarLotesColgados,
  retirar,
  retirarVarias,
  seleccionarTemas,
  stockDelPrograma,
  tieneLa080,
  topeDelLote,
  type ProgramaDelLote,
} from '@/lib/programas-compartidos-banco-server'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'
import { BANCO_DEL_PROGRAMA as T, ERRORES_API } from '@/lib/textos'
import { formatearUsd } from '@/lib/gasto-ia'

/**
 * COM2g · El banco de preguntas de un programa compartido, desde `/admin/programas/[clave]` (C266).
 *
 *   POST  { unidad, estimadoVisto }  arma un lote de UNA unidad con la IA. Gasta: el tope sale de MAESTRIA_BANCO_TOPE_USD_POR_LOTE.
 *   PATCH { preguntaId }             retira una pregunta del banco (deja de servirse, no se borra).
 *   PATCH { preguntaId, accion: 'reactivar' }  COM9d · vuelve a servir una pregunta retirada de este programa.
 *   PATCH { preguntaIds, motivo, detalle? }  L12.2 · retira varias de este programa de una vez y devuelve cuántas cambió.
 *
 * Solo el admin, DOS veces: el proxy no deja pasar a quien no tiene sesión (`/api/admin/*` no es público) y acá `isAdminEmail`
 * (los invitados no entran). Todo apagado sin MAESTRIA_BANCO_DEL_PROGRAMA=1, sin la 080 y —para armar— sin el tope.
 * Armar responde 409 `sin_margen` si lo gastado en 24 h más el tope del lote pasa `AI_DAILY_BUDGET_USD` (L9-2).
 * El lote corre con el mismo código que el script (`armarLote`), con un plazo interno de 240 s dentro del `maxDuration`.
 */
export const maxDuration = 300
export const dynamic = 'force-dynamic'

/** Dentro del `maxDuration` de 300 s: el lote se corta solo y queda «cortado» con lo que ya entró. */
const PLAZO_DEL_LOTE_MS = 240_000
/** Un estimado hasta 10 % mayor que el que vio el admin se acepta (la mediana de `ai_usage_log` se mueve de a poco). */
const MARGEN_DEL_ESTIMADO = 1.1

const NO_ES_ADMIN = () => NextResponse.json({ error: T.errores.sinPermiso }, { status: 403 })
const APAGADO = () => NextResponse.json({ error: T.errores.apagado }, { status: 404 })

async function esAdmin(): Promise<{ id: string } | null> {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest || !isAdminEmail(viewer.email)) return null
  return { id: viewer.id }
}

async function leerCuerpo(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const crudo: unknown = JSON.parse(await req.text())
    return crudo && typeof crudo === 'object' && !Array.isArray(crudo) ? (crudo as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Un entero desde 1 hasta el máximo de un `int` de Postgres (más que eso reventaría la consulta). */
const entero = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 2147483647 ? v : null)

export async function POST(req: Request, { params }: { params: Promise<{ clave: string }> }) {
  const admin = await esAdmin()
  if (!admin) return NO_ES_ADMIN()

  const tope = topeDelLote()
  if (!bancoDelProgramaPrendido() || tope === null) return APAGADO()

  const cuerpo = await leerCuerpo(req)
  const unidad = entero(cuerpo?.unidad)
  const visto = cuerpo?.estimadoVisto
  // Sin el estimado que vio el admin no se gasta: el costo a la vista es la condición (C266).
  if (!cuerpo || unidad === null || typeof visto !== 'number' || !Number.isFinite(visto) || visto < 0) {
    return NextResponse.json({ error: T.errores.generico }, { status: 400 })
  }

  try {
    if (!(await tieneLa080())) return APAGADO()
    const programa = await obtenerPrograma((await params).clave)
    if (!programa || programa === 'sin_migracion') return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
    const institucionId = await institucionDelPrograma(programa.id)
    if (institucionId === null) return APAGADO()

    let temas
    try {
      temas = seleccionarTemas(programa.temario, unidad)
    } catch {
      return NextResponse.json({ error: T.errores.generico }, { status: 400 })
    }
    if (temas.length === 0) return NextResponse.json({ error: T.errores.generico }, { status: 400 })

    // La IA de la tanda no es Gemini: se niega antes de abrir el lote.
    for (const uso of ['generar_cuestionario', 'verificar_pregunta'] as const) {
      if (modeloPara(uso).proveedor === 'google') return NextResponse.json({ error: T.errores.proveedor, codigo: 'proveedor' }, { status: 503 })
    }

    const costos = await costosDelBanco({ generacion: idModeloPara('generar_cuestionario'), verificador: idModeloPara('verificar_pregunta') }, programa.id)
    // L12.1 · Se estima lo que falta, contra lo que hay ahora: la misma cuenta que mostró la pantalla.
    const contarFaltantes = async () => {
      const stock = await stockDelPrograma(programa.id)
      return temas.reduce((suma, t) => suma + Math.max(0, PREGUNTAS_POR_TEMA_DEL_BANCO - (stock.find((s) => s.temaClave === t.temaClave)?.activas ?? 0)), 0)
    }
    const estimacion = estimarCostoDelBanco({ temas: temas.length, porTema: PREGUNTAS_POR_TEMA_DEL_BANCO, preguntas: await contarFaltantes(), costos })
    if (estimacion.p90Usd > visto * MARGEN_DEL_ESTIMADO + 1e-9) {
      return NextResponse.json({ error: T.errores.estimadoCambio(formatearUsd(estimacion.p90Usd, 4)), codigo: 'estimado_cambio', p90Usd: estimacion.p90Usd }, { status: 409 })
    }

    // L9-2 · El lote suma al pozo de 24 h de todo el proyecto y no pasa por `guardAiCall`: si su tope no entra, no se abre.
    const { totalUsd } = await readDailySpend()
    const diario = dailyBudgetUsd()
    if (totalUsd + tope > diario + 1e-9) {
      return NextResponse.json({ error: T.errores.sinMargen(formatearUsd(totalUsd, 4), formatearUsd(diario, 4), formatearUsd(tope, 4)), codigo: 'sin_margen' }, { status: 409 })
    }

    const delLote: ProgramaDelLote = {
      id: programa.id,
      slug: programa.slug,
      nombre: programa.nombre,
      carrera: programa.carrera,
      nivel: programa.nivel,
      anio: programa.anio,
      institucionId,
      temario: programa.temario,
    }
    const deps = depsDelLoteDeLaRuta({
      modeloPara: (uso) => ({ proveedor: modeloPara(uso).proveedor, id: idModeloPara(uso) }),
      generarTema: generarTemaConIA,
      // L13.3: el avance por tema, con su desglose, en el log del servidor.
      log: (mensaje) => console.log(`[banco] ${mensaje}`),
    })
    // Un lote que quedó «corriendo» por un corte (más de 15 minutos) no puede dejar el programa en 409 para siempre.
    await rescatarLotesColgados(programa.id)
    const r = await armarLote({ programa: delLote, temas, unidad, maxUsd: tope, usuario: admin.id, estimacion, plazoMs: PLAZO_DEL_LOTE_MS }, deps)

    // Lo que falta, para que el botón diga cuánto: contra lo que hay ahora.
    const faltan = await contarFaltantes()
    return NextResponse.json({ estado: r.estado, gastadoUsd: r.gastadoUsd, preguntasNuevas: r.preguntasNuevas, descartadas: r.descartadas, desglose: r.desglose, despuesDeVerificar: r.despuesDeVerificar, faltan })
  } catch (error) {
    if (error instanceof LoteCorriendoError) return NextResponse.json({ error: T.errores.yaCorriendo, codigo: 'lote_corriendo' }, { status: 409 })
    captureRouteFailure(error, { endpoint: '/api/admin/programas/[clave]/banco', operation: 'POST' })
    // L9-1 · El lote puede haber gastado antes de romperse: no se afirma que no.
    return NextResponse.json({ error: T.errores.sinSaber, codigo: 'sin_saber' }, { status: 500 })
  }
}

/** L12.2 · Lo que se guarda en `retirada_motivo`, o `null` si el motivo no vale («otro» exige el texto). */
function motivoDelRetiro(motivo: unknown, detalle: unknown): string | null {
  const elegido = MOTIVOS_DE_RETIRO.find((m) => m === motivo)
  if (!elegido) return null
  if (elegido !== 'otro') return `Retirada por el admin: ${T.varias.motivos[elegido]}`
  const texto = typeof detalle === 'string' ? detalle.trim() : ''
  return texto && texto.length <= MAXIMO_DEL_DETALLE_DE_RETIRO ? `Retirada por el admin: ${texto}` : null
}

/** L12.2 · Entre 1 y `MAXIMO_DE_IDS_POR_RETIRO` enteros válidos, sin repetidos; si no, `null`. */
function idsDelRetiro(v: unknown): number[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAXIMO_DE_IDS_POR_RETIRO) return null
  return v.every((id) => entero(id) !== null) ? [...new Set(v as number[])] : null
}

async function retirarEnTanda(cuerpo: Record<string, unknown>, clave: string): Promise<NextResponse> {
  const ids = idsDelRetiro(cuerpo.preguntaIds)
  const motivo = motivoDelRetiro(cuerpo.motivo, cuerpo.detalle)
  if (!ids || !motivo || cuerpo.preguntaId !== undefined || cuerpo.accion !== undefined) {
    return NextResponse.json({ error: T.errores.pedidoInvalido }, { status: 400 })
  }
  try {
    const programa = await obtenerPrograma(clave)
    if (!programa || programa === 'sin_migracion') return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
    const cambiadas = await retirarVarias(ids, motivo, programa.id)
    if (cambiadas === null) return NextResponse.json({ error: T.errores.retirarVarias }, { status: 500 })
    return NextResponse.json({ ok: true, cambiadas })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/programas/[clave]/banco', operation: 'PATCH' })
    return NextResponse.json({ error: T.errores.retirarVarias }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ clave: string }> }) {
  const admin = await esAdmin()
  if (!admin) return NO_ES_ADMIN()
  if (!bancoDelProgramaPrendido()) return APAGADO()

  const cuerpo = await leerCuerpo(req)
  if (cuerpo?.preguntaIds !== undefined) return retirarEnTanda(cuerpo, (await params).clave)
  const preguntaId = entero(cuerpo?.preguntaId)
  const accion = cuerpo?.accion
  if (accion !== undefined && accion !== 'reactivar') return NextResponse.json({ error: T.errores.pedidoInvalido }, { status: 400 })
  if (preguntaId === null) return NextResponse.json({ error: accion === 'reactivar' ? T.errores.reactivar : T.errores.retirar }, { status: 400 })

  try {
    const programa = await obtenerPrograma((await params).clave)
    if (!programa || programa === 'sin_migracion') return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
    if (accion === 'reactivar') {
      // Solo una retirada de ESTE programa (COM9d).
      if (!(await reactivar(preguntaId, programa.id))) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
      return NextResponse.json({ ok: true })
    }
    // Solo si la pregunta es de ESTE programa: un id de otro no se toca.
    const retirada = await retirar(preguntaId, 'Retirada por el admin desde la pantalla del programa', programa.id)
    if (!retirada) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/programas/[clave]/banco', operation: 'PATCH' })
    return NextResponse.json({ error: accion === 'reactivar' ? T.errores.reactivar : T.errores.retirar }, { status: 500 })
  }
}
