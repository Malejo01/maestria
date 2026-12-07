import { sql } from '@/lib/db'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { tieneLa064 } from '@/lib/hitos-server'
import { esHito, type Hito } from '@/lib/hitos'
import { esCampana } from '@/lib/origen'
import { lunesDe } from '@/lib/aviso-semanal'
import { primeraSemanaDeLaLista, type DocenteConHitos, type GastoCargado, type GastoListado } from '@/lib/embudo-hitos'

/**
 * AW2 · Lo que las cohortes leen de la base (migración 064). Sin la 064 las
 * dos funciones devuelven null y la página sigue como antes con un aviso.
 */

/**
 * Los docentes (role DOCENTE; no invitados, no ejemplos, no admins de
 * ADMIN_EMAILS) con la fecha de cada hito. El canal y la campaña salen de la
 * fila `registro` y, si falta (se registró antes de la 064 y no se
 * reconstruyó), de `users.origen` / `users.origen_ref`.
 */
export async function docentesConHitos(): Promise<DocenteConHitos[] | null> {
  if (!(await tieneLa064())) return null
  const filas = (await sql`
    SELECT u.id, u.email, u.created_at AS registro,
      to_jsonb(u) ->> 'origen' AS origen, to_jsonb(u) ->> 'origen_ref' AS origen_ref,
      r.canal AS hito_canal, r.ref AS hito_ref,
      (SELECT jsonb_object_agg(h.hito, h.ocurrio_el) FROM hitos_docente h WHERE h.user_id = u.id) AS hitos
    FROM users u
    LEFT JOIN hitos_docente r ON r.user_id = u.id AND r.hito = 'registro'
    WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false
      AND COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) = false
  `) as {
    id: string
    email: string | null
    registro: string | Date
    origen: string | null
    origen_ref: string | null
    hito_canal: string | null
    hito_ref: string | null
    hitos: Record<string, string> | null
  }[]

  return filas
    .filter((f) => !isAdminEmail(f.email))
    .map((f) => {
      const ref = f.hito_ref ?? f.origen_ref
      const hitos: DocenteConHitos['hitos'] = {}
      for (const [hito, cuando] of Object.entries(f.hitos ?? {})) if (esHito(hito)) hitos[hito as Hito] = cuando
      return { id: f.id, registro: f.registro, canal: f.hito_canal ?? f.origen, campana: ref && esCampana(ref) ? ref : null, hitos }
    })
}

/** El gasto cargado, más reciente primero. null sin la 064. */
export async function gastosCargados(): Promise<GastoCargado[] | null> {
  if (!(await tieneLa064())) return null
  const filas = (await sql`
    SELECT semana::text AS semana, canal, campana, monto_ars::float8 AS monto FROM gasto_anuncios ORDER BY semana DESC, canal, campana
  `) as { semana: string; canal: string; campana: string; monto: number }[]
  return filas.map((f) => ({ semana: f.semana.slice(0, 10), canal: f.canal, campana: f.campana, montoArs: Number(f.monto) }))
}

/** Guarda (o reemplaza) el gasto de una semana × canal × campaña. `'sin_la_064'` si falta la migración. */
export async function guardarGasto(g: GastoCargado & { cargadoPor: string }): Promise<'ok' | 'sin_la_064'> {
  if (!(await tieneLa064())) return 'sin_la_064'
  await sql`
    INSERT INTO gasto_anuncios (semana, canal, campana, monto_ars, cargado_por, cargado_el)
    VALUES (${g.semana}::date, ${g.canal}, ${g.campana}, ${g.montoArs}, ${g.cargadoPor}, NOW())
    ON CONFLICT (semana, canal, campana) DO UPDATE
      SET monto_ars = EXCLUDED.monto_ars, cargado_por = EXCLUDED.cargado_por, cargado_el = NOW()
  `
  return 'ok'
}

/** Lo cargado en las últimas 12 semanas, con quién y cuándo, más reciente primero. null sin la 064. */
export async function gastosListados(ahora: Date = new Date()): Promise<GastoListado[] | null> {
  if (!(await tieneLa064())) return null
  const desde = primeraSemanaDeLaLista(lunesDe(ahora))
  const filas = (await sql`
    SELECT semana::text AS semana, canal, campana, monto_ars::float8 AS monto, cargado_por, cargado_el
    FROM gasto_anuncios WHERE semana >= ${desde}::date ORDER BY semana DESC, canal, campana
  `) as { semana: string; canal: string; campana: string; monto: number; cargado_por: string | null; cargado_el: string | Date }[]
  return filas.map((f) => ({
    semana: f.semana.slice(0, 10),
    canal: f.canal,
    campana: f.campana,
    montoArs: Number(f.monto),
    cargadoPor: f.cargado_por,
    cargadoEl: new Date(f.cargado_el).toISOString(),
  }))
}

/** Quita el gasto de una semana × canal × campaña (por su clave). `'no_estaba'` si no existía; `'sin_la_064'` si falta la migración. */
export async function quitarGasto(k: { semana: string; canal: string; campana: string }): Promise<'ok' | 'no_estaba' | 'sin_la_064'> {
  if (!(await tieneLa064())) return 'sin_la_064'
  const filas = (await sql`
    DELETE FROM gasto_anuncios WHERE semana = ${k.semana}::date AND canal = ${k.canal} AND campana = ${k.campana} RETURNING 1 AS borrada
  `) as unknown[]
  return filas.length > 0 ? 'ok' : 'no_estaba'
}
