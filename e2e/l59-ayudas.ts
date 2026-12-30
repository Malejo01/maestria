import { randomBytes } from 'node:crypto'
import type { Browser } from '@playwright/test'
import { hashDelToken } from '../lib/instituciones'
import { sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * L59 · Siembra y limpieza de los e2e de K7, O2 y O3. Todo por SQL contra staging, con ids `eqa-l59<caso>-<sufijo>` y mails
 * @staging.invalid; cada spec borra solo lo de su corrida. Sin IA: las rutas de IA se cortan.
 */
export const sqlPromesa = sqlDeStaging()
export type Sql = Awaited<typeof sqlPromesa>

export const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]
const IA = /\/api\/(generate-quiz|explain-error|curriculum\/parse-program|autodidacta\/[^/]+\/trabajo-practico|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/

export async function contexto(browser: Browser) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await ctx.route(IA, (r) => r.abort())
  await sinPrimeraVez(ctx)
  return ctx
}

export async function persona(sql: Sql, id: string, nombre: string, rol: 'DOCENTE' | 'ALUMNO') {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, ${rol}, TRUE, ${rol === 'DOCENTE' ? 'curso' : null}, NOW(), NOW())`
}

/** Un instituto con coordinación, una docente y un curso suyo sobre un programa publicado. */
export async function institutoConCurso(sql: Sql, base: string) {
  const docente = `${base}-doc`
  const coord = `${base}-coord`
  await persona(sql, docente, `Docente Ficticia ${base}`, 'DOCENTE')
  await persona(sql, coord, `Coordinación Ficticia ${base}`, 'DOCENTE')
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Ficticio ${base}`}, ${base}, ${coord}) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${inst.id}, ${coord}, 'coordinacion'), (${inst.id}, ${docente}, 'docente')`
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`l59${Date.now().toString(36)}`.slice(0, 15)}, ${`Programa Ficticio ${base}`}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${coord}, NOW(), ${inst.id}) RETURNING id`) as { id: number }[]
  const nombre = `Curso Ficticio ${base}`
  const [c] = (await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${inst.id}, ${docente}, ${prog.id}, ${nombre}, ${hashDelToken(randomBytes(32).toString('base64url'))}, NOW() + INTERVAL '60 days') RETURNING id`) as { id: number }[]
  return { institucionId: Number(inst.id), docente, coord, programaId: Number(prog.id), cursoId: Number(c.id), curso: nombre }
}

export async function limpiar(sql: Sql, prefijo: string) {
  const ids = `${prefijo}%`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`) as { id: number }[]).map((x) => Number(x.id))
  await sql`UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE WHERE user_id LIKE ${ids} AND curso_id IS NOT NULL`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM programas_compartidos WHERE creado_por LIKE ${ids}`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
  const [q] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${ids}`) as { n: number }[]
  return q.n
}
