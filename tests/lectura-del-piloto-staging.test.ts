import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CONSULTA_DEL_PILOTO, informeDelPiloto, type FilaDelPiloto } from '../lib/lectura-del-piloto'

/**
 * CU1 · La consulta real del piloto, contra la base de STAGING, con datos ficticios `stg-cu1-*` que se borran al terminar.
 * Seis invitados con materia en un programa compartido: 6 con práctica, 5 con dos prácticas, 2 con diagnóstico.
 * La consulta corre en una transacción READ ONLY y el informe oculta lo chico.
 *
 * NO ENTRA AL CI (necesita base): se salta salvo que se pida.
 *   LECTURA_PILOTO_STAGING=1 npx vitest run tests/lectura-del-piloto-staging.test.ts   (desde la carpeta con .env.staging.local)
 */
const PEDIDO = process.env.LECTURA_PILOTO_STAGING === '1'
const P = 'stg-cu1'
const ALUMNOS = [1, 2, 3, 4, 5, 6].map((i) => `${P}-alumno-${i}`)

type Sql = (strings: TemplateStringsArray, ...valores: unknown[]) => Promise<Record<string, unknown>[]>
type Destino = { sql: Sql; transaction: (f: (txn: { query: (q: string, p?: unknown[]) => unknown }) => unknown[], o: { readOnly: boolean }) => Promise<unknown[]> }

async function baseDeStaging(): Promise<Destino> {
  const local = join(process.cwd(), '.env.staging.local')
  const principal = join(process.cwd(), '../../../.env.staging.local')
  if (!existsSync(local) && existsSync(principal)) (await import('dotenv')).config({ path: principal })
  process.env.DB_TARGET = 'staging'
  const { resolveDbTarget } = await import('../scripts/lib/db-target')
  const destino = await resolveDbTarget({ action: 'test CU1 (datos ficticios stg-cu1-*)', destructive: false })
  if (destino.environment !== 'staging' || destino.isRealProduction) throw new Error(`La base marca "${destino.environment}", no staging: el test no corre.`)
  return { sql: destino.sql as unknown as Sql, transaction: (f, o) => (destino.sql as unknown as { transaction: Destino['transaction'] }).transaction(f, o) }
}

describe.skipIf(!PEDIDO)('CU1 · lectura del piloto (staging)', () => {
  let base: Destino
  let listo = false
  let programa = 0

  async function limpiar() {
    await base.sql`DELETE FROM autodidacta_resultados WHERE program_id IN (SELECT id FROM teacher_programs WHERE user_id LIKE ${P + '-%'})`
    await base.sql`DELETE FROM teacher_programs WHERE user_id LIKE ${P + '-%'}`
    await base.sql`DELETE FROM users WHERE id LIKE ${P + '-%'}`
  }

  beforeAll(async () => {
    base = await baseDeStaging()
    listo = true
    await limpiar()
    // Un programa publicado del instituto de demostración que todavía no tenga ninguna materia: así los conteos son exactos.
    const libres = await base.sql`
      SELECT pc.id FROM programas_compartidos pc
      WHERE pc.estado = 'publicado' AND pc.institucion_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM teacher_programs tp WHERE tp.programa_compartido_id = pc.id)
      ORDER BY pc.id LIMIT 1`
    if (libres.length === 0) throw new Error('No hay un programa publicado sin materias en staging para sembrar.')
    programa = Number(libres[0].id)
    for (const [i, alumno] of ALUMNOS.entries()) {
      await base.sql`INSERT INTO users (id, email, is_guest) VALUES (${alumno}, ${`${alumno}@staging.invalid`}, TRUE)`
      const [materia] = await base.sql`
        INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, personal, programa_compartido_id)
        VALUES (${alumno}, ${`Materia ${P}`}, '{}'::jsonb, '[]'::jsonb, TRUE, ${programa}) RETURNING id`
      const id = Number(materia.id)
      await base.sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${alumno}, ${id}, 'practica', '[]'::jsonb)`
      if (i < 5) await base.sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${alumno}, ${id}, 'practica', '[]'::jsonb)`
      if (i < 2) await base.sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${alumno}, ${id}, 'diagnostico', '[]'::jsonb)`
    }
  }, 60_000)

  afterAll(async () => {
    if (!listo) return
    try {
      await limpiar()
    } catch (e) {
      console.error('CU1: NO SE PUDO LIMPIAR lo sembrado stg-cu1-*:', e instanceof Error ? e.message : e)
    }
  }, 60_000)

  it('cuenta 6, 5 y "<5" con la consulta real en READ ONLY, y no deja filas', async () => {
    const [filas] = (await base.transaction((txn) => [txn.query(CONSULTA_DEL_PILOTO, [30, null])], { readOnly: true })) as unknown as [FilaDelPiloto[]]
    const cruda = filas.find((f) => Number(f.programa_id) === programa)
    expect(cruda).toBeTruthy()
    expect(Number(cruda!.materias)).toBe(6)
    expect(Number(cruda!.invitados)).toBe(6)
    expect(Number(cruda!.con_practica)).toBe(6)
    expect(Number(cruda!.con_dos_practicas)).toBe(5)
    expect(Number(cruda!.con_diagnostico)).toBe(2)
    expect(Number(cruda!.con_tp)).toBe(0)

    const informe = informeDelPiloto(filas, { dias: 30 })
    const p = informe.programas.find((x) => x.programaId === programa)!
    expect(p.pasos[1].cantidad).toBe(6)
    // 6 entraron y 5 hicieron dos: la diferencia (1) deduciría un conteo chico, así que sale suprimido.
    expect(p.pasos[2].cantidad).toBe('<5')
    expect(p.pasos[2].porcentajeDelAnterior).toBeNull()
    expect(p.conDiagnostico).toBe('<5')
    expect(p.pasos[3].cantidad).toBe(0)

    // Es de solo lectura de verdad: la base rechaza una escritura dentro de la transacción.
    await expect(base.transaction((txn) => [txn.query(`DELETE FROM users WHERE id = '${P}-nadie'`)], { readOnly: true })).rejects.toThrow()
  }, 60_000)

  it('después de limpiar no queda ninguna fila stg-cu1-', async () => {
    await limpiar()
    const [u] = await base.sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${P + '-%'}`
    const [t] = await base.sql`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id LIKE ${P + '-%'}`
    expect(u.n).toBe(0)
    expect(t.n).toBe(0)
  }, 60_000)
})
