import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { ALUMNOS_DEL_PROGRAMA as T } from '../lib/textos'
import { BASE } from './base'

/**
 * CX3 · «Cómo les va a los alumnos» en la ficha del instituto (docs/tandas/tanda-cx-2026-12-21.md, «CX3»). Sin IA.
 *
 *   1. El admin (stg-admin-qa), en la ficha: la tabla con los dos programas del instituto.
 *   2. Los números de cada fila son los mismos que muestra /admin/programas/<id>/alumnos (se abren las dos páginas y se comparan).
 *   3. El enlace de cada fila lleva a esa página.
 *   4. Una docente (no admin) recibe 404 en la ficha.
 *   5. A 390 y 1280 px: sin desborde y axe sin serious ni critical. Pedidos a rutas de IA: 0. Limpieza: 0 filas stg-cx3-.
 *
 * Siembra: un instituto con slug, dos programas publicados asignados y, en el primero, 3 materias personales con resultados
 * (2 con 2 prácticas y 1 con diagnóstico). Exige :3100 con ADMIN_EMAILS=stg-admin-qa@staging.invalid.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cx3-como-va-el-instituto.spec.ts --workers=1
 */
const ADMIN_ID = 'stg-admin-qa'
const SUFIJO = Date.now().toString(36)
const PREF = `stg-cx3-${SUFIJO}`
const DOCENTE_ID = `${PREF}-docente`
const SLUG = `stg-cx3-${SUFIJO}`
const NOMBRES = [`Programa Ficticio CX3 A ${SUFIJO}`, `Programa Ficticio CX3 B ${SUFIJO}`]
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema uno' }] }]
const GRAVES = new Set(['serious', 'critical'])

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctxAdmin: BrowserContext
let ctxDocente: BrowserContext
let admin: Page
let docente: Page
let institutoId = 0
const programas: number[] = []
const aIA: string[] = []

const contexto = (browser: import('@playwright/test').Browser, ancho: number) =>
  browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })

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

async function sembrarAlumno(sql: Awaited<typeof sqlPromesa>, n: number, programaId: number, diagnostico: boolean, practicas: number) {
  const id = `${PREF}-a${n}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${`Alumno Ficticio CX3 ${n}`}, 'ALUMNO', true, NOW(), NOW())`
  const [m] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen,
                                  programa_compartido_id, compartir_con_profe, created_at, updated_at)
    VALUES (${id}, ${NOMBRES[0]}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE,
            CURRENT_DATE + 20, ${programaId}, FALSE, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  const porTema = JSON.stringify([{ tema: 'Tema uno', correctas: 1, total: 2 }])
  if (diagnostico) await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${id}, ${m.id}, 'diagnostico', ${porTema}::jsonb)`
  for (let i = 0; i < practicas; i++) await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${id}, ${m.id}, 'practica', ${porTema}::jsonb)`
}

const seccion = () => contenido(admin).locator('[data-como-va-el-instituto]')

async function abrirFicha() {
  await admin.goto(`/admin/instituciones/${institutoId}`)
  await expect(seccion()).toBeVisible({ timeout: 60_000 })
}

/** Los tres números de /admin/programas/<id>/alumnos, por su etiqueta. */
async function numerosDelPrograma(id: number) {
  await admin.goto(`/admin/programas/${id}/alumnos`)
  const valor = async (etiqueta: string) => {
    const dd = contenido(admin).locator('dt', { hasText: new RegExp(`^${etiqueta}$`) }).locator('xpath=following-sibling::dd')
    await expect(dd).toBeVisible({ timeout: 60_000 })
    return Number(await dd.innerText())
  }
  return { entraron: await valor(T.entraron), diagnostico: await valor(T.diagnostico), practicaron: await valor(T.practicaron) }
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Prueba CX3 ${SUFIJO}`}, ${SLUG}, ${ADMIN_ID}) RETURNING id`) as { id: number }[]
  institutoId = Number(inst.id)
  for (const [i, nombre] of NOMBRES.entries()) {
    const [p] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
      VALUES (${`cx3${SUFIJO}${i}`.slice(0, 15)}, ${nombre}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${PREF}, NOW(), ${institutoId})
      RETURNING id
    `) as { id: number }[]
    programas.push(Number(p.id))
  }
  await sembrarAlumno(sql, 1, programas[0], false, 2)
  await sembrarAlumno(sql, 2, programas[0], false, 2)
  await sembrarAlumno(sql, 3, programas[0], true, 0)
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Ficticia CX3', 'DOCENTE', true, 'curso', NOW(), NOW())`
  ctxAdmin = await contexto(browser, 1280)
  ctxDocente = await contexto(browser, 390)
  await sinPrimeraVez(ctxAdmin)
  await sinPrimeraVez(ctxDocente)
  admin = await ctxAdmin.newPage()
  docente = await ctxDocente.newPage()
  vigilarIA(admin)
  vigilarIA(docente)
  await entrarConId(admin, ADMIN_ID)
  await entrarConId(docente, DOCENTE_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const c of [ctxAdmin, ctxDocente]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[cx3] limpieza de ${que}:`, String(e).slice(0, 160))
  const patron = `${PREF}-%`
  await sql`DELETE FROM autodidacta_resultados WHERE user_id LIKE ${patron}`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${patron}`.catch(log('materias'))
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch(log('programas'))
  await sql`DELETE FROM instituciones WHERE id = ${institutoId} OR slug LIKE 'stg-cx3-%'`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id LIKE ${patron}`.catch(log('usuarios'))
  const restos = (await sql`SELECT (SELECT COUNT(*)::int FROM users WHERE id LIKE 'stg-cx3-%') + (SELECT COUNT(*)::int FROM instituciones WHERE slug LIKE 'stg-cx3-%')
                                   + (SELECT COUNT(*)::int FROM programas_compartidos WHERE creado_por LIKE 'stg-cx3-%') + (SELECT COUNT(*)::int FROM teacher_programs WHERE user_id LIKE 'stg-cx3-%') AS n`) as { n: number }[]
  expect(restos[0].n, 'filas stg-cx3- después de limpiar').toBe(0)
})

test('el admin ve la tabla con los dos programas, sin nombres de alumnos', async () => {
  await abrirFicha()
  await expect(seccion().getByRole('heading', { name: T.titulo })).toBeVisible()
  await expect(seccion().getByText(T.numeros)).toBeVisible()
  await expect(seccion().locator('tbody tr')).toHaveCount(2)
  for (const n of NOMBRES) await expect(seccion().getByRole('rowheader', { name: n })).toBeVisible()
  await expect(seccion()).not.toContainText('Alumno Ficticio CX3')
  // Con 3 que no aceptaron (BR3: el mínimo), cuenta sobre todos: 3 entraron, 1 con diagnóstico, 2 con 2 o más prácticas.
  const fila = seccion().locator('tr', { has: admin.getByRole('rowheader', { name: NOMBRES[0] }) })
  await expect(fila.locator('td')).toHaveText(['3', '1', '2'])
})

test('los números de cada fila son los de /admin/programas/<id>/alumnos, y el enlace lleva ahí', async () => {
  for (const [i, nombre] of NOMBRES.entries()) {
    await abrirFicha()
    const fila = seccion().locator('tr', { has: admin.getByRole('rowheader', { name: nombre }) })
    const enFicha = (await fila.locator('td').allInnerTexts()).map((t) => Number(t.trim()))
    const enlace = fila.getByRole('link', { name: nombre, exact: true })
    await expect(enlace).toHaveAttribute('href', `/admin/programas/${programas[i]}/alumnos`)
    await enlace.click()
    await admin.waitForURL(new RegExp(`/admin/programas/${programas[i]}/alumnos$`), { timeout: 60_000 })
    const detalle = await numerosDelPrograma(programas[i])
    expect(enFicha, nombre).toEqual([detalle.entraron, detalle.diagnostico, detalle.practicaron])
  }
})

test('una docente (no admin) recibe 404 en la ficha', async () => {
  const r = await docente.goto(`/admin/instituciones/${institutoId}`)
  expect(r?.status()).toBe(404)
})

test('a 390 y 1280 px no desborda y axe no marca nada grave', async () => {
  await admin.setViewportSize({ width: 390, height: 900 })
  await abrirFicha()
  await sinDesborde(admin, 'ficha 390')
  await sinGraves(admin, 'ficha 390')
  await admin.setViewportSize({ width: 1280, height: 900 })
  await abrirFicha()
  await sinDesborde(admin, 'ficha 1280')
  await sinGraves(admin, 'ficha 1280')
})

test('no se pidió ninguna ruta de IA', () => {
  expect(aIA).toEqual([])
})

test('CX6 · a 390 px las tres cifras de cada programa se ven sin scroll horizontal', async () => {
  await admin.setViewportSize({ width: 390, height: 900 })
  await abrirFicha()
  const tarjetas = seccion().locator('[data-como-va-tarjetas] > li')
  await expect(tarjetas).toHaveCount(2)
  for (const [i, nombre] of NOMBRES.entries()) {
    const tarjeta = tarjetas.nth(i)
    await expect(tarjeta.getByRole('link', { name: nombre, exact: true })).toBeVisible()
    for (const etiqueta of [T.entraron, T.diagnostico, T.practicaron]) {
      const dt = tarjeta.locator('dt', { hasText: new RegExp(`^${etiqueta}$`) })
      await expect(dt).toBeVisible()
      const caja = await dt.boundingBox()
      expect(caja && caja.x >= 0 && caja.x + caja.width <= 390, `${nombre} · ${etiqueta} dentro de los 390 px`).toBe(true)
    }
  }
  await sinDesborde(admin, 'ficha 390 con tarjetas')
})
