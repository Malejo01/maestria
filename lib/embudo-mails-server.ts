import { sql } from '@/lib/db'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { resumirMails, type AccionesDelDocente, type MailRegistrado, type PreferenciasRegistradas, type ResumenDeMails } from '@/lib/embudo-mails'

/**
 * AI5 · Trae los mails registrados (migración 054) y lo que hizo cada docente
 * después. Sin la tabla (42P01) devuelve null y la página sigue andando.
 */
export async function medirMailsDelEmbudo(): Promise<ResumenDeMails | null> {
  let filas: { user_id: string; name: string | null; email: string | null; tipo: string; estado: string; creado_el: string | Date; abierto_el: string | Date | null }[]
  try {
    filas = (await sql`
      SELECT m.user_id, u.name, u.email, m.tipo, m.estado, m.creado_el, m.abierto_el
      FROM mails_enviados m JOIN users u ON u.id = m.user_id
    `) as typeof filas
  } catch (e) {
    if ((e as { code?: string })?.code === '42P01') return null
    throw e
  }

  // AW2: sin admins (ADMIN_EMAILS).
  const mails: MailRegistrado[] = filas.filter((f) => !isAdminEmail(f.email)).map((f) => ({
    userId: f.user_id,
    nombre: f.name,
    tipo: f.tipo,
    estado: f.estado,
    creadoEl: f.creado_el,
    abiertoEl: f.abierto_el,
  }))
  const ids = [...new Set(mails.map((m) => m.userId))]
  // Desde el primer mail: nada de lo anterior puede ser una acción posterior a un mail.
  const desde = mails.reduce((min, m) => Math.min(min, new Date(m.creadoEl).getTime()), Number.POSITIVE_INFINITY)
  const desdeIso = new Date(Number.isFinite(desde) ? desde : Date.now()).toISOString()
  const prefs = (
    (await sql`
      SELECT p.user_id, u.name, u.email, p.bienvenida, p.semanal, p.practico, p.baja_total_el
      FROM mails_preferencias p JOIN users u ON u.id = p.user_id
    `) as { user_id: string; name: string | null; email: string | null; bienvenida: boolean; semanal: boolean; practico: boolean; baja_total_el: string | Date | null }[]
  ).filter((p) => !isAdminEmail(p.email)).map((p): PreferenciasRegistradas => ({ userId: p.user_id, nombre: p.name, bienvenida: p.bienvenida, semanal: p.semanal, practico: p.practico, bajaTotalEl: p.baja_total_el }))
  const acciones = new Map<string, AccionesDelDocente>(ids.map((id) => [id, { materias: [], intentos: [], tareas: [] }]))
  if (ids.length === 0) return resumirMails(mails, acciones, prefs)

  const [materias, intentos, tareas] = await Promise.all([
    sql`
      SELECT p.user_id AS id, p.created_at AS cuando FROM teacher_programs p
      WHERE p.user_id = ANY(${ids}) AND p.status = 'active' AND p.created_at >= ${desdeIso}
        AND COALESCE((to_jsonb(p) ->> 'personal')::boolean, false) = false
        AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false
        AND CASE WHEN jsonb_typeof(p.units) = 'array' THEN jsonb_array_length(p.units) > 0 ELSE TRUE END
    ` as unknown as Promise<{ id: string; cuando: string | Date }[]>,
    sql`
      SELECT c.teacher_id AS id, att.completed_at AS cuando
      FROM quiz_attempts att
      JOIN classroom_assignments a ON a.id = att.assignment_id
      JOIN classrooms c ON c.id = a.classroom_id
      WHERE c.teacher_id = ANY(${ids}) AND att.user_id <> c.teacher_id AND att.completed_at >= ${desdeIso}
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
    ` as unknown as Promise<{ id: string; cuando: string | Date }[]>,
    sql`
      SELECT c.teacher_id AS id, a.created_at AS cuando
      FROM classroom_assignments a JOIN classrooms c ON c.id = a.classroom_id
      WHERE c.teacher_id = ANY(${ids}) AND a.created_at >= ${desdeIso} AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
    ` as unknown as Promise<{ id: string; cuando: string | Date }[]>,
  ])
  for (const f of materias) acciones.get(f.id)?.materias.push(f.cuando)
  for (const f of intentos) acciones.get(f.id)?.intentos.push(f.cuando)
  for (const f of tareas) acciones.get(f.id)?.tareas.push(f.cuando)

  return resumirMails(mails, acciones, prefs)
}
