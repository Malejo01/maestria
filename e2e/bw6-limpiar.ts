import { sqlDeStaging } from './ayudas'
async function main() {
  const sql = await sqlDeStaging()
  const guests = (await sql`SELECT id FROM users WHERE is_guest = TRUE AND name LIKE '%Prueba BW6 %'`) as { id: string }[]
  const ids = guests.map((g) => g.id)
  const r1 = await sql`DELETE FROM ai_usage_log WHERE user_id = ANY(${ids}) RETURNING id`
  const r2 = await sql`DELETE FROM programas_compartidos WHERE nombre LIKE '% BW6 %' AND creado_por = 'portal:instituto-demo' RETURNING id`
  const r3 = await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${ids}) AND personal = TRUE RETURNING id`
  const r4 = await sql`DELETE FROM users WHERE id = ANY(${ids}) AND is_guest = TRUE RETURNING id`
  console.log(JSON.stringify({ ai_usage_log: r1.length, borradores: r2.length, materias: r3.length, invitados: r4.length }))
}
main().catch((e) => { console.error(String(e).slice(0, 300)); process.exit(1) })
