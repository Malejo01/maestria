/**
 * COM2d · Siembra FICTICIA del banco del programa en staging, SIN IA, para probar la práctica gratis que sale del banco.
 * Carga `qa-fixtures/banco-demo/probabilidad.json`: 12 preguntas escritas a mano para cada tema de la unidad 1 de
 * «Probabilidad y Estadística» del Instituto Demo (`demoprobab`).
 *
 *   npx tsx scripts/seed-staging-banco-demo.ts --env=staging
 *
 * Idempotente: borra lo sembrado antes (las filas con `modelo` = `stg-com2-fixture`; las servidas se van en cascada) y lo vuelve a crear.
 * Necesita la 080 y el Instituto Demo sembrado (`scripts/seed-staging-instituto-demo.ts`). Se niega a correr fuera de staging.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { huellaDePregunta } from '../lib/banco-huella'
import { aptaParaElBanco, claveDeTema } from '../lib/programas-compartidos-banco'
import { numericSignature } from '../lib/question-dedup'
import { resolveDbTarget } from './lib/db-target'

const LOTE = 'stg-com2-fixture'

type Fixture = { programa: string; unidad: string; temas: { tema: string; preguntas: Record<string, unknown>[] }[] }

async function main() {
  if (!process.argv.includes('--env=staging')) throw new Error('Sólo corre contra staging: agregá --env=staging.')
  const target = await resolveDbTarget({ action: 'siembra ficticia del banco del programa en staging' })
  if (target.environment !== 'staging') throw new Error(`La base no es staging (${target.environment}). Abortado.`)
  const { sql } = target

  const hay = (await sql`SELECT to_regclass('banco_programa_preguntas') AS t`) as { t: string | null }[]
  if (!hay[0]?.t) throw new Error('Falta la migración 080 en staging: npx tsx scripts/run-migration-080.ts --env=staging')

  const fixture = JSON.parse(readFileSync(join(process.cwd(), 'qa-fixtures', 'banco-demo', 'probabilidad.json'), 'utf8')) as Fixture
  const [programa] = (await sql`SELECT id FROM programas_compartidos WHERE slug = ${fixture.programa}`) as { id: number }[]
  if (!programa) throw new Error(`No está el programa ${fixture.programa}: corré scripts/seed-staging-instituto-demo.ts --env=staging`)

  await sql`DELETE FROM banco_programa_preguntas WHERE programa_id = ${programa.id} AND modelo = ${LOTE}`

  let nuevas = 0
  for (const { tema, preguntas } of fixture.temas) {
    const temaClave = claveDeTema(tema)
    for (const pregunta of preguntas) {
      if (!aptaParaElBanco(pregunta)) throw new Error(`La pregunta no es apta para el banco: ${String(pregunta.question).slice(0, 60)}`)
      const firma = numericSignature({ question: String(pregunta.question ?? ''), topic: temaClave })
      const filas = (await sql`
        INSERT INTO banco_programa_preguntas (programa_id, unidad_clave, tema_clave, tema_nombre, tipo, pregunta, huella, firma_numerica, verificacion, origen, modelo)
        VALUES (${programa.id}, ${claveDeTema(fixture.unidad)}, ${temaClave}, ${tema}, ${String(pregunta.type)}, ${JSON.stringify(pregunta)}::jsonb,
                ${huellaDePregunta(pregunta)}, ${firma}, 'no_aplica', 'lote', ${LOTE})
        ON CONFLICT (programa_id, huella) DO NOTHING
        RETURNING id
      `) as unknown[]
      nuevas += filas.length
    }
  }
  console.log(`✔ Banco de «${fixture.programa}» (id ${programa.id}): ${nuevas} preguntas ficticias sembradas (lote ${LOTE}), sin IA.`)
}

main().catch((error) => {
  console.error('❌', error instanceof Error ? error.message : error)
  process.exit(1)
})
