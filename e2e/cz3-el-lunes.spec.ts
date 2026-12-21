import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CZ3 · El lunes a la mañana (docs/tandas/tanda-cz-2026-12-21.md, «CZ3»). Sin IA.
 *
 *   siembra: un instituto con slug y portal prendido, una docente miembro y tres programas asignados:
 *            uno Superior publicado, uno Secundario publicado y uno Superior archivado con un curso abierto de la docente.
 *   1. En la ficha, cada programa muestra su nivel dentro de `contenido(página)`.
 *   2. `scripts/qa/listo-para-el-piloto.ts --env=staging --institucion=<id> --json` marca «aviso» por el curso sobre el programa
 *      archivado y cuenta 1 programa que sirve para cursos.
 *   3. A 390 y 1366, en claro y oscuro: sin desborde y axe sin serious ni critical.
 *   4. Ninguna ruta de IA. Limpieza y 0 filas `stg-cz3-` después.
 *
 * Exige :3100 con MAESTRIA_PORTAL_INSTITUCION=1, MAESTRIA_INSTITUCIONES=1, MAESTRIA_INSTITUCIONES_CURSOS=1 y ADMIN_EMAILS=stg-admin-qa@staging.invalid.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cz3-el-lunes.spec.ts --workers=1
 */
const ADMIN_ID = 'stg-admin-qa'
const SUFIJO = Date.now().toString(36)
const PREF = `stg-cz3-${SUFIJO}`
const SLUG = `stg-cz3-${SUFIJO}`
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema uno' }] }]
const GRAVES = new Set(['serious', 'critical'])
const NOMBRES = {
  superior: `Programa Ficticio CZ3 Superior ${SUFIJO}`,
  secundario: `Programa Ficticio CZ3 Secundario ${SUFIJO}`,
  archivado: `Programa Ficticio CZ3 Archivado ${SUFIJO}`,
}

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let admin: Page
let institutoId = 0
const aIA: string[] = []

function vigilarIA(p: Page) {
  p.on('request', (r) => {
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
}

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGraves(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

const nivelDe = (nombre: string) => contenido(admin).locator('label', { hasText: nombre }).locator('[data-nivel-del-programa]')

async function abrirFicha() {
  await admin.goto(`/admin/instituciones/${institutoId}`)
  await expect(nivelDe(NOMBRES.superior)).toBeVisible({ timeout: 60_000 })
}

/**
 * El script resuelve el destino solo con `--env=staging`, leyendo `.env.staging.local` del directorio donde corre. Un worktree no
 * tiene `.env*`: se corre desde la carpeta principal (`.claude/worktrees/<n>` -> tres niveles arriba), con la ruta del script de acá.
 * El spec solo mira si el archivo existe; nunca lo lee.
 */
function carpetaConElEnv(): string {
  return [process.cwd(), resolve(process.cwd(), '../../..')].find((d) => existsSync(resolve(d, '.env.staging.local'))) ?? process.cwd()
}

function correrElScript(): { estado: string; items: { que: string; estado: string; detalle: string }[] } {
  const script = resolve(process.cwd(), 'scripts/qa/listo-para-el-piloto.ts')
  const salida = execFileSync('npx', ['tsx', `"${script}"`, '--env=staging', `--institucion=${institutoId}`, '--json'], {
    encoding: 'utf8', shell: process.platform === 'win32', timeout: 60_000, cwd: carpetaConElEnv(),
  })
  // Antes del JSON salen líneas de dotenv (que traen llaves) y de destino: el JSON empieza en una línea que es solo «{».
  return JSON.parse(salida.slice(salida.indexOf('\n{') + 1))
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, portal_activo, creada_por) VALUES (${`Instituto Prueba CZ3 ${SUFIJO}`}, ${SLUG}, TRUE, ${ADMIN_ID}) RETURNING id`) as { id: number }[]
  institutoId = Number(inst.id)
  const crear = async (letra: string, nombre: string, nivel: string, estado: string) =>
    ((await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
      VALUES (${`cz3${letra}${SUFIJO}`.slice(0, 15)}, ${nombre}, 'Carrera Ficticia', 1, ${nivel}, ${JSON.stringify(UNIDADES)}::jsonb, ${estado}, ${PREF}, NOW(), ${institutoId})
      RETURNING id
    `) as { id: number }[])[0]
  await crear('s', NOMBRES.superior, 'Superior', 'publicado')
  await crear('c', NOMBRES.secundario, 'Secundario', 'publicado')
  const archivado = await crear('a', NOMBRES.archivado, 'Superior', 'archivado')
  const docente = `${PREF}-doc`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${docente}, ${`${docente}@staging.invalid`}, ${`Docente Ficticia CZ3 ${SUFIJO}`}, 'DOCENTE', true, 'curso', NOW(), NOW())`
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institutoId}, ${docente}, 'docente')`
  await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${institutoId}, ${docente}, ${archivado.id}, ${`Curso Ficticio CZ3 ${SUFIJO}`}, ${`stg-cz3-hash-${SUFIJO}`}, NOW() + INTERVAL '5 days')
  `
  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1366, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  admin = await ctx.newPage()
  vigilarIA(admin)
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await ctx?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[cz3] limpieza de ${que}:`, String(e).slice(0, 160))
  const patron = `${PREF}-%`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ${institutoId}`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id LIKE ${patron}`.catch(log('miembros'))
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch(log('programas'))
  await sql`DELETE FROM instituciones WHERE id = ${institutoId} OR slug LIKE 'stg-cz3-%'`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id LIKE ${patron}`.catch(log('usuarios'))
  const restos = (await sql`SELECT (SELECT COUNT(*)::int FROM users WHERE id LIKE 'stg-cz3-%') + (SELECT COUNT(*)::int FROM instituciones WHERE slug LIKE 'stg-cz3-%')
                                   + (SELECT COUNT(*)::int FROM programas_compartidos WHERE creado_por LIKE 'stg-cz3-%')
                                   + (SELECT COUNT(*)::int FROM miembros_institucion WHERE user_id LIKE 'stg-cz3-%')
                                   + (SELECT COUNT(*)::int FROM cursos_institucion WHERE nombre LIKE 'Curso Ficticio CZ3 %') AS n`) as { n: number }[]
  expect(restos[0].n, 'filas stg-cz3- después de limpiar').toBe(0)
})

test('en la ficha, cada programa muestra su nivel', async () => {
  await abrirFicha()
  await expect(nivelDe(NOMBRES.superior)).toHaveAttribute('data-nivel-del-programa', 'Superior')
  await expect(nivelDe(NOMBRES.superior)).toContainText('Superior')
  await expect(nivelDe(NOMBRES.secundario)).toHaveAttribute('data-nivel-del-programa', 'Secundario')
  await expect(nivelDe(NOMBRES.secundario)).toContainText('Secundario')
  await expect(nivelDe(NOMBRES.archivado)).toHaveAttribute('data-nivel-del-programa', 'Superior')
})

test('el script marca «aviso» por el curso sobre el programa archivado y cuenta 1 programa que sirve', () => {
  const informe = correrElScript()
  const del = informe.items.filter((i) => i.que === `instituto ${institutoId}`)
  expect(del.map((i) => i.estado)).toEqual(['aviso'])
  expect(del[0].detalle).toContain('1 curso abierto sobre un programa')
  expect(del[0].detalle).toContain('Programas que sirven para cursos: 1.')
  expect(informe.estado).not.toBe('falta')
  // Sin nombres: ni el del instituto, ni el de la docente, ni el de los programas.
  expect(JSON.stringify(informe)).not.toMatch(/Ficticia|Prueba CZ3|stg-cz3/)
})

test('a 390 y 1366 px, en claro y oscuro: sin desborde y axe sin nada grave', async () => {
  for (const modo of ['claro', 'oscuro'] as const) {
    for (const ancho of [390, 1366]) {
      await admin.setViewportSize({ width: ancho, height: 900 })
      await abrirFicha()
      await admin.evaluate((m) => {
        if (m === 'oscuro') document.documentElement.dataset.theme = 'oscuro'
        else delete document.documentElement.dataset.theme
      }, modo)
      await expect(nivelDe(NOMBRES.archivado)).toBeVisible()
      await sinDesborde(admin, `ficha ${ancho} ${modo}`)
      await sinGraves(admin, `ficha ${ancho} ${modo}`)
    }
  }
})

test('no se pidió ninguna ruta de IA', () => {
  expect(aIA).toEqual([])
})
