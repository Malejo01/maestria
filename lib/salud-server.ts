import { sql } from '@/lib/db'
import { pagoVencido } from '@/lib/pagos'
import { estadoDelRespaldo } from '@/lib/respaldo-server'
import { MINUTOS_PARA_RESCATAR_UN_LOTE } from '@/lib/programas-compartidos-banco-server'
import { faltaParaRespaldar } from '@/lib/respaldo'
import {
  alertasDelSistema,
  MINUTOS_COLGADA,
  TOPE_LOTES_SIN_TERMINAR,
  TOPE_PAGOS_A_REVISAR,
  TOPE_PAGOS_PARA_DEVOLVER,
  type AlertaDelSistema,
  type CuentaDeGeneraciones,
  type LotesSinTerminar,
  type PagoARevisar,
  type PagoParaDevolver,
  type ParaAtender,
} from '@/lib/salud'
import { PAGAR } from '@/lib/textos'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * Ronda Y · Y1 — Lo que lee /admin/salud. Cada parte tiene su válvula: sin la
 * 049 no hay tasa de descarte; sin la 039 no hay pagos; sin token de Sentry,
 * un link. Nada de esto escribe.
 */
const ENDPOINTS_DE_GENERACION = ['quiz_generation', 'autodidacta']
const falta = (e: unknown) => esFaltaDeMigracion(e)

async function generaciones(horas: number): Promise<CuentaDeGeneraciones> {
  try {
    const [f] = (await sql`
      SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'error' OR (status = 'pending' AND created_at < NOW() - make_interval(mins => ${MINUTOS_COLGADA})))::int AS fallidas,
             SUM(preguntas_crudas)::int AS crudas, SUM(preguntas_descartadas)::int AS descartadas
      FROM ai_usage_log
      WHERE endpoint = ANY(${ENDPOINTS_DE_GENERACION}) AND created_at > NOW() - make_interval(hours => ${horas})
    `) as { total: number; fallidas: number; crudas: number | null; descartadas: number | null }[]
    return { total: f.total, fallidas: f.fallidas, crudas: f.crudas ?? null, descartadas: f.descartadas ?? null }
  } catch (error) {
    if (!falta(error)) throw error
    // Sin la 049: lo mismo, sin las columnas de preguntas.
    const [f] = (await sql`
      SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'error' OR (status = 'pending' AND created_at < NOW() - make_interval(mins => ${MINUTOS_COLGADA})))::int AS fallidas
      FROM ai_usage_log
      WHERE endpoint = ANY(${ENDPOINTS_DE_GENERACION}) AND created_at > NOW() - make_interval(hours => ${horas})
    `) as { total: number; fallidas: number }[]
    return { total: f.total, fallidas: f.fallidas, crudas: null, descartadas: null, sin049: true }
  }
}

async function gasto(): Promise<{ hoyUsd: number; mesUsd: number; porEndpoint: { endpoint: string; llamadas: number; fallidas: number; usd: number }[] }> {
  const [g] = (await sql`
    SELECT COALESCE(SUM(estimated_cost_usd) FILTER (WHERE created_at >= date_trunc('day', NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires') AT TIME ZONE 'America/Argentina/Buenos_Aires'), 0)::float AS hoy,
           COALESCE(SUM(estimated_cost_usd), 0)::float AS mes
    FROM ai_usage_log
    WHERE created_at >= date_trunc('month', NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires') AT TIME ZONE 'America/Argentina/Buenos_Aires'
  `) as { hoy: number; mes: number }[]
  const porEndpoint = (await sql`
    SELECT endpoint, COUNT(*)::int AS llamadas, COUNT(*) FILTER (WHERE status = 'error')::int AS fallidas, COALESCE(SUM(estimated_cost_usd), 0)::float AS usd
    FROM ai_usage_log WHERE created_at > NOW() - INTERVAL '24 hours'
    GROUP BY endpoint ORDER BY llamadas DESC
  `) as { endpoint: string; llamadas: number; fallidas: number; usd: number }[]
  return { hoyUsd: g.hoy, mesUsd: g.mes, porEndpoint }
}

/** Los pagos para revisar (sin la 039, ninguno). */
export async function pagosARevisar(ahora: Date = new Date()): Promise<PagoARevisar[] | null> {
  try {
    const filas = (await sql`
      SELECT p.id, p.monto, p.mp_payment_id, p.detalle ->> 'revisar' AS revisar, p.actualizado_el, p.creado_el,
             COALESCE(u.name, u.email, p.user_id) AS docente
      FROM pagos p LEFT JOIN users u ON u.id = p.user_id
      WHERE p.estado = 'pendiente' AND (p.mp_payment_id IS NOT NULL OR p.detalle ? 'revisar')
      ORDER BY p.actualizado_el DESC
      LIMIT ${TOPE_PAGOS_A_REVISAR}
    `) as { id: number; monto: number; revisar: string | null; actualizado_el: string | Date; creado_el?: string | Date; docente: string | null }[]
    return filas.map((f) => ({
      id: Number(f.id),
      docente: String(f.docente ?? PAGAR.admin.cuentaBorrada),
      monto: Number(f.monto),
      motivo: f.revisar === 'montoDistinto' || f.revisar === 'monedaDistinta' || f.revisar === 'montoDesconocido' || f.revisar === 'falloAlAcreditar' ? f.revisar : pagoVencido({ estado: 'pendiente', creadoEl: f.creado_el, revisar: f.revisar }, ahora) ? 'vencido' : 'pendienteEnMercadoPago',
      desde: new Date(f.actualizado_el).toISOString(),
    }))
  } catch (error) {
    if (falta(error)) return null
    throw error
  }
}

export type { PagoParaDevolver }

/**
 * L32-c (C479) · Cobrados sin cuenta a la que acreditar y todavía sin devolver: el webhook de la devolución los saca de acá.
 * `sin_persona` implica `user_id` NULL, así que no hay nombre que buscar.
 */
export async function pagosParaDevolver(): Promise<PagoParaDevolver[]> {
  try {
    const filas = (await sql`
      SELECT id, monto, mp_payment_id, actualizado_el FROM pagos
      WHERE detalle ->> 'sin_persona' = 'true' AND detalle ->> 'devuelto' IS DISTINCT FROM 'true'
      ORDER BY creado_el DESC
      LIMIT ${TOPE_PAGOS_PARA_DEVOLVER}
    `) as { id: number; monto: number; mp_payment_id: string | null; actualizado_el?: string | Date }[]
    return filas.map((f) => ({
      id: Number(f.id),
      docente: PAGAR.admin.cuentaBorrada,
      monto: Number(f.monto),
      mpPaymentId: f.mp_payment_id,
      desde: f.actualizado_el ? new Date(f.actualizado_el).toISOString() : undefined,
    }))
  } catch (error) {
    if (falta(error)) return []
    throw error
  }
}

async function pagosSinPagar(): Promise<number | null> {
  try {
    const [f] = (await sql`
      SELECT COUNT(*)::int AS n FROM pagos WHERE estado = 'pendiente' AND mp_payment_id IS NULL AND creado_el > NOW() - INTERVAL '7 days'
    `) as { n: number }[]
    return f.n
  } catch (error) {
    if (falta(error)) return null
    throw error
  }
}

/**
 * C525 · Los lotes del banco de los últimos 7 días que no terminaron: fallidos, cortados o `corriendo` hace demasiado
 * (lo que haría el rescate). Sin la 080, ninguno.
 */
export async function lotesSinTerminar(): Promise<LotesSinTerminar> {
  try {
    const filas = (await sql`
      SELECT l.programa_id, p.slug, p.nombre
      FROM banco_programa_lotes l JOIN programas_compartidos p ON p.id = l.programa_id
      WHERE l.empezado_el > NOW() - INTERVAL '7 days'
        AND (l.estado IN ('fallido', 'cortado')
          OR (l.estado = 'corriendo' AND l.empezado_el < NOW() - make_interval(mins => ${MINUTOS_PARA_RESCATAR_UN_LOTE})))
      ORDER BY l.empezado_el DESC
      LIMIT ${TOPE_LOTES_SIN_TERMINAR}
    `) as { programa_id: number; slug: string | null; nombre: string }[]
    const programas = new Map<string, string>()
    for (const f of filas) programas.set(f.slug ?? String(f.programa_id), f.nombre)
    return { cuantos: filas.length, programas: [...programas].map(([clave, nombre]) => ({ clave, nombre })) }
  } catch (error) {
    if (falta(error)) return { cuantos: 0, programas: [] }
    throw error
  }
}

/** C524 · Los borradores que pidió un alumno (sin la 071, ninguno). */
async function pedidosSinPublicar(): Promise<number> {
  try {
    const [f] = (await sql`
      SELECT COUNT(*)::int AS n FROM programas_compartidos
      WHERE estado = 'borrador' AND jsonb_typeof(perfil -> 'pedidoDeAlumno') = 'object'
    `) as { n: number }[]
    return f.n
  } catch (error) {
    if (falta(error)) return 0
    throw error
  }
}

export interface ErrorReciente {
  titulo: string
  veces: number
  ultimaVez: string
  link: string
}

/**
 * Los errores sin resolver de las últimas 24 h, si hay un token de lectura de
 * Sentry (`SENTRY_API_TOKEN`, con `project:read`). Sin token, o si Sentry no
 * responde, sólo el link al panel.
 */
async function erroresRecientes(): Promise<{ errores: ErrorReciente[] | null; link: string }> {
  const org = process.env.SENTRY_ORG?.trim()
  const proyecto = process.env.SENTRY_PROJECT?.trim()
  const link = org ? `https://${org}.sentry.io/issues/${proyecto ? `?project=${encodeURIComponent(proyecto)}` : ''}` : 'https://sentry.io/issues/'
  const token = process.env.SENTRY_API_TOKEN?.trim()
  if (!token || !org || !proyecto) return { errores: null, link }
  try {
    const res = await fetch(`https://sentry.io/api/0/projects/${encodeURIComponent(org)}/${encodeURIComponent(proyecto)}/issues/?statsPeriod=24h&query=is:unresolved&limit=5`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 300 },
    })
    if (!res.ok) return { errores: null, link }
    const issues = (await res.json()) as { title?: string; count?: string; lastSeen?: string; permalink?: string }[]
    return {
      errores: issues.map((i) => ({ titulo: String(i.title ?? ''), veces: Number(i.count ?? 0), ultimaVez: String(i.lastSeen ?? ''), link: String(i.permalink ?? link) })),
      link,
    }
  } catch {
    return { errores: null, link }
  }
}

/** C532: una lectura de Salud que falla queda en `undefined` y no tira la página (`null` ya quiere decir «sin la tabla»). */
const oSinDato = <T>(lectura: Promise<T>): Promise<T | undefined> =>
  lectura.catch((error) => {
    console.error('[admin/salud]', error instanceof Error ? error.message : error)
    return undefined
  })

export async function leerSalud() {
  const [dia, hora, ia, pagos, paraDevolver, sinPagar, sentry, respaldo, lotes] = await Promise.all([
    oSinDato(generaciones(24)),
    oSinDato(generaciones(1)),
    oSinDato(gasto()),
    oSinDato(pagosARevisar()),
    oSinDato(pagosParaDevolver()),
    oSinDato(pagosSinPagar()),
    oSinDato(erroresRecientes()),
    // Y2: el respaldo diario (configurado o no, y el último).
    oSinDato(estadoDelRespaldo()),
    lotesSinTerminar().catch(() => null),
  ])
  return { dia, hora, ia, pagos, paraDevolver, sinPagar, sentry, respaldo, lotes }
}

export type Salud = Awaited<ReturnType<typeof leerSalud>>

/** Las alertas de ahora (para la portada del admin y su campanita). */
export async function alertasActuales(ahora = new Date()): Promise<AlertaDelSistema[]> {
  const [ultimaHora, pagos, paraDevolver] = await Promise.all([generaciones(1), pagosARevisar(), pagosParaDevolver().catch(() => [])])
  return alertasDelSistema({ ultimaHora, pagos: pagos ?? [], paraDevolver, ahora })
}

/** C524 · Lo de «Para atender» de la portada. Cada lectura falla por su lado (`null`). */
export async function leerParaAtender(): Promise<ParaAtender> {
  const sinRomper = <T>(lectura: Promise<T>): Promise<T | null> =>
    lectura.catch((error) => {
      console.error('[admin/para-atender]', error instanceof Error ? error.message : error)
      return null
    })
  const [devolver, revisar, pedidos, lotes] = await Promise.all([
    sinRomper(pagosParaDevolver().then((p) => p.length)),
    sinRomper(pagosARevisar().then((p) => p?.length ?? 0)),
    sinRomper(pedidosSinPublicar()),
    sinRomper(lotesSinTerminar()),
  ])
  // Solo las variables: la portada no lista los archivos del respaldo.
  return { devolver, revisar, pedidos, lotes, respaldoSinConfigurar: faltaParaRespaldar(process.env).length > 0 }
}
