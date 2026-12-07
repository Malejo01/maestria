import { sql } from '@/lib/db'
import { hoyArgentino } from '@/lib/preparacion'
import { DIAS_DEL_PANEL, DIAS_DE_LA_LISTA_DE_TOPES, type DocenteDelDia, type FilaDeGastoPorDia, type GastoDelDia, type GastoDeUnDocenteEnUnDia, type UsoDelDia } from '@/lib/gasto-ia'

/**
 * Tanda BA · BA1 y BA2 — Las lecturas de gasto, sólo de `ai_usage_log` (sin migración).
 * El día es el argentino: `(created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date`.
 * «Docente» = usuario DOCENTE que no es invitado; lo demás (alumnos, invitados) va junto.
 */

interface FilaPorDia {
  dia: string
  usd: number
  llamadas: number
  usd_docentes: number
  docentes_activos: number
}

/** Los últimos `dias` días (con gasto) para el panel de /admin/embudo. */
export async function gastoPorDia(dias = DIAS_DEL_PANEL): Promise<FilaDeGastoPorDia[]> {
  const filas = (await sql`
    SELECT to_char((l.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'YYYY-MM-DD') AS dia,
           COALESCE(SUM(l.estimated_cost_usd), 0)::float8 AS usd,
           COUNT(*)::int AS llamadas,
           COALESCE(SUM(l.estimated_cost_usd) FILTER (WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false), 0)::float8 AS usd_docentes,
           COUNT(DISTINCT l.user_id) FILTER (WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false)::int AS docentes_activos
    FROM ai_usage_log l
    LEFT JOIN users u ON u.id = l.user_id
    WHERE l.created_at >= NOW() - ${`${dias + 1} days`}::interval
    GROUP BY 1
    ORDER BY 1 DESC
  `) as FilaPorDia[]
  return filas.map((f) => ({ dia: f.dia, usd: Number(f.usd), llamadas: Number(f.llamadas), usdDeDocentes: Number(f.usd_docentes), docentesActivos: Number(f.docentes_activos) }))
}

/** El detalle de un día: por uso y por docente (los que más gastaron primero). */
export async function gastoDeUnDia(dia: string): Promise<GastoDelDia> {
  // Rango sobre created_at (medianoche a medianoche en Argentina, UTC-3): usa idx_ai_usage_log_time.
  const desde = new Date(`${dia}T00:00:00-03:00`).toISOString()
  const hasta = new Date(new Date(`${dia}T00:00:00-03:00`).getTime() + 86_400_000).toISOString()
  const [usos, docentes] = await Promise.all([
    sql`
      SELECT l.endpoint AS uso, COALESCE(SUM(l.estimated_cost_usd), 0)::float8 AS usd, COUNT(*)::int AS llamadas
      FROM ai_usage_log l
      WHERE l.created_at >= ${desde}::timestamptz AND l.created_at < ${hasta}::timestamptz
      GROUP BY 1 ORDER BY 2 DESC
    ` as unknown as Promise<{ uso: string; usd: number; llamadas: number }[]>,
    sql`
      SELECT u.id, u.name AS nombre, COALESCE(SUM(l.estimated_cost_usd), 0)::float8 AS usd, COUNT(*)::int AS llamadas
      FROM ai_usage_log l JOIN users u ON u.id = l.user_id
      WHERE l.created_at >= ${desde}::timestamptz AND l.created_at < ${hasta}::timestamptz
        AND u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false
      GROUP BY u.id, u.name ORDER BY 3 DESC
    ` as unknown as Promise<{ id: string; nombre: string | null; usd: number; llamadas: number }[]>,
  ])
  const porUso: UsoDelDia[] = usos.map((u) => ({ uso: u.uso, usd: Number(u.usd), llamadas: Number(u.llamadas) }))
  const listaDeDocentes: DocenteDelDia[] = docentes.map((d) => ({ id: d.id, nombre: d.nombre, usd: Number(d.usd), llamadas: Number(d.llamadas) }))
  return { dia, total: Math.round(porUso.reduce((s, u) => s + u.usd, 0) * 1_000_000) / 1_000_000, porUso, docentes: listaDeDocentes }
}

/** El día argentino ANTERIOR a `ahora`, ya cerrado (el cron corre a las 10 de la mañana). */
export function diaDeAyer(ahora: Date): string {
  return new Date(new Date(`${hoyArgentino(ahora)}T12:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10)
}

export const gastoDeAyer = (ahora: Date = new Date()): Promise<GastoDelDia> => gastoDeUnDia(diaDeAyer(ahora))

/** BA2: los docentes que pasaron `tope` en algún día, con su plan (sólo de ellos; la 026 puede faltar: queda null). */
export async function gastoPorDocentePorDia(tope: number, dias = DIAS_DE_LA_LISTA_DE_TOPES): Promise<GastoDeUnDocenteEnUnDia[]> {
  const filas = (await sql`
    SELECT u.id, u.name AS nombre,
           to_char((l.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'YYYY-MM-DD') AS dia,
           COALESCE(SUM(l.estimated_cost_usd), 0)::float8 AS usd,
           COUNT(*)::int AS llamadas,
           to_jsonb(u) ->> 'plan_nivel' AS plan_nivel
    FROM ai_usage_log l JOIN users u ON u.id = l.user_id
    WHERE l.created_at >= NOW() - ${`${dias + 1} days`}::interval
      AND u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false
    GROUP BY u.id, u.name, 3, to_jsonb(u) ->> 'plan_nivel'
    HAVING SUM(l.estimated_cost_usd) > ${tope}
  `) as { id: string; nombre: string | null; dia: string; usd: number; llamadas: number; plan_nivel: string | null }[]
  return filas.map((f) => {
    const nivel = f.plan_nivel === null ? null : Number(f.plan_nivel)
    return { id: f.id, nombre: f.nombre, dia: f.dia, usd: Number(f.usd), llamadas: Number(f.llamadas), planNivel: Number.isFinite(nivel) ? nivel : null }
  })
}
