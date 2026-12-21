import { sqlDeStaging } from './ayudas'
async function main() {
  const sql = await sqlDeStaging()
  const consulta = process.argv[2]
  if (!consulta || consulta === 'gasto') {
    console.log(JSON.stringify(await sql`SELECT count(*)::int AS filas, sum(estimated_cost_usd)::float AS usd FROM ai_usage_log`))
  } else {
    console.log(JSON.stringify(await sql.query(consulta)))
  }
}
main()
