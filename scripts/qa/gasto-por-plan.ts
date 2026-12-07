import { resolveDbTarget } from '../lib/db-target'

/**
 * BA2 · Gasto de IA por docente por día, agregado por plan (últimos 30 días). SOLO lecturas
 * agregadas de ai_usage_log × plan del docente. La salida no lleva ids, nombres ni emails.
 *
 *   npx tsx scripts/qa/gasto-por-plan.ts --env=staging
 *
 * Se niega a correr contra la producción real.
 */
async function run() {
  const target = await resolveDbTarget({ action: 'lectura agregada del gasto de IA por plan' })
  if (target.isRealProduction) {
    console.error('Este script no corre contra producción. Usá --env=staging.')
    process.exit(1)
  }
  const { sql } = target
  const filas = (await sql`
    WITH d AS (
      SELECT l.user_id, (l.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS dia,
             COALESCE(NULLIF(to_jsonb(u) ->> 'plan_nivel', ''), '0') AS plan,
             SUM(l.estimated_cost_usd)::float8 AS usd, COUNT(*)::int AS llamadas
      FROM ai_usage_log l JOIN users u ON u.id = l.user_id
      WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false AND l.created_at > NOW() - INTERVAL '30 days'
      GROUP BY l.user_id, 2, 3
    )
    SELECT plan, COUNT(DISTINCT user_id)::int AS docentes, COUNT(*)::int AS docente_dias,
           COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY usd), 0)::float8 AS p50,
           COALESCE(percentile_cont(0.9) WITHIN GROUP (ORDER BY usd), 0)::float8 AS p90,
           COALESCE(MAX(usd), 0)::float8 AS maximo,
           COALESCE(MAX(llamadas), 0)::int AS max_llamadas,
           COUNT(*) FILTER (WHERE usd > 0.5)::int AS sobre_050,
           COALESCE(SUM(usd), 0)::float8 AS total
    FROM d GROUP BY plan ORDER BY plan
  `) as Record<string, string | number>[]
  const total = (await sql`SELECT COALESCE(SUM(estimated_cost_usd), 0)::float8 AS usd, COUNT(*)::int AS n FROM ai_usage_log WHERE created_at > NOW() - INTERVAL '30 days'`) as { usd: number; n: number }[]
  console.log(`entorno: ${target.environment}`)
  console.log(`total 30 días (todos los usuarios): US$ ${Number(total[0]?.usd ?? 0).toFixed(4)} en ${total[0]?.n ?? 0} llamadas`)
  console.table(filas.map((f) => ({ ...f, p50: Number(f.p50).toFixed(4), p90: Number(f.p90).toFixed(4), maximo: Number(f.maximo).toFixed(4), total: Number(f.total).toFixed(4) })))
}

run().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
