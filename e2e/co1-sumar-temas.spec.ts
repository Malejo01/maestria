import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { AUTODIDACTA } from '../lib/textos'
import { abrirAjustes, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CO1 · «Sumar temas» a una materia ya creada (docs/tandas/tanda-co-2026-12-20.md). Sin IA: todo se siembra por SQL.
 *
 *   - Una materia escrita de 2 unidades y 5 temas, con un diagnóstico hecho.
 *   - «Sumar temas» en la unidad 1 con 3 renglones (uno repetido con otra tilde): «Sumamos 2 temas. 1 ya estaba…».
 *   - La materia queda con 7 temas y el plan sigue; los resultados no se tocan.
 *   - Una unidad nueva desde un encabezado; después «Editar los temas» la lista y deja quitarla, y volver a sumarla da «ya estaba».
 *   - Una materia de un curso (sembrada con `curso_id`) no muestra el botón y el servidor la rechaza.
 *   - `parse-program`, `generate-quiz` y `trabajo-practico` se cuentan en 0.
 *   - axe sin serious ni critical, en claro y en oscuro, a 390 y a 1280.
 *
 * Datos «stg-co1-…» / @staging.invalid, borrados al final. Las capturas van a `testInfo.outputPath` (test-results/), no a docs/.
 * Hace falta `npm run dev:staging` (en :3100).
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/co1-sumar-temas.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const ESCRITORIO = { width: 1280, height: 900 }
const SUFIJO = Date.now().toString(36)
const PREF = 'stg-co1-'
const ALUMNO_ID = `${PREF}alumno-${SUFIJO}`
const SLUG = `${PREF}${SUFIJO}`.slice(0, 20)
const S = AUTODIDACTA.sumarTemas
const UNIDADES = [
  { id: 'ad-u-1', name: 'Unidad 1: Límites', topics: [{ id: 'ad-u-1-t-1', name: 'Concepto de límite' }, { id: 'ad-u-1-t-2', name: 'Límites laterales' }, { id: 'ad-u-1-t-3', name: 'Continuidad' }] },
  { id: 'ad-u-2', name: 'Unidad 2: Derivadas', topics: [{ id: 'ad-u-2-t-1', name: 'Regla de la cadena' }, { id: 'ad-u-2-t-2', name: 'Optimización' }] },
]

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page
let materia = 0
let materiaDeCurso = 0
let cursoId = 0
let programaId = 0
const cuenta = { parseProgram: 0, generateQuiz: 0, trabajoPractico: 0 }

type Unidad = { id: string; name: string; topics: { id: string; name: string }[] }
const leer = async () => {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT units, pedagogy_profile FROM teacher_programs WHERE id = ${materia}`) as { units: Unidad[]; pedagogy_profile: { temasQuitados?: { tema: { name: string } }[] } }[]
  return f
}
const nombresDe = (u: Unidad[]) => u.map((x) => x.topics.map((t) => t.name))

async function sinGravesNiCriticos(p: Page, donde: string) {
  await p.waitForTimeout(300)
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)}`).slice(0, 3).join(' | ')}`)
  expect(graves, `axe en ${donde}`).toEqual([])
}

async function enClaroYOscuro(p: Page, donde: string) {
  await sinGravesNiCriticos(p, `${donde}, en claro`)
  await p.emulateMedia({ colorScheme: 'dark' })
  await p.evaluate(() => localStorage.setItem('maestria-tema', 'oscuro'))
  await sinGravesNiCriticos(p, `${donde}, en oscuro`)
  await p.evaluate(() => localStorage.setItem('maestria-tema', 'claro'))
  await p.emulateMedia({ colorScheme: 'light' })
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumna Prueba CO1', 'ALUMNO', true, NOW(), NOW())
  `
  const insertar = async (nombre: string, curso: number | null) =>
    Number(
      ((await sql`
        INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, curso_id, created_at, updated_at)
        VALUES (${ALUMNO_ID}, ${nombre}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'manual', 'active', TRUE, CURRENT_DATE + 20, ${curso}, NOW(), NOW())
        RETURNING id
      `) as { id: number }[])[0].id,
    )
  materia = await insertar(`E2E CO1 · Propia ${SUFIJO}`, null)
  await sql`
    INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema)
    VALUES (${ALUMNO_ID}, ${materia}, 'diagnostico', ${JSON.stringify([{ tema: 'Concepto de límite', correctas: 1, total: 2 }, { tema: 'Regla de la cadena', correctas: 0, total: 2 }])}::jsonb)
  `
  // Una materia de un curso: hace falta una institución en staging (la del seed del Instituto Demo).
  const [inst] = (await sql`SELECT id FROM instituciones ORDER BY id LIMIT 1`) as { id: number }[]
  if (inst) {
    const [p] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
      VALUES (${SLUG}, ${`Programa Prueba CO1 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${PREF}, ${inst.id})
      RETURNING id
    `) as { id: number }[]
    programaId = Number(p.id)
    const [c] = (await sql`
      INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre)
      VALUES (${inst.id}, NULL, ${programaId}, ${`Curso Prueba CO1 ${SUFIJO}`.slice(0, 80)})
      RETURNING id
    `) as { id: number }[]
    cursoId = Number(c.id)
    materiaDeCurso = await insertar(`E2E CO1 · De un curso ${SUFIJO}`, cursoId)
  }
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  // Ninguna llamada a la IA llega a ningún lado: se cuentan y se cortan.
  page.on('request', (r) => {
    const url = r.url()
    if (url.includes('/api/curriculum/parse-program')) cuenta.parseProgram += 1
    if (url.includes('/api/generate-quiz')) cuenta.generateQuiz += 1
    if (url.includes('/trabajo-practico')) cuenta.trabajoPractico += 1
  })
  await page.route('**/api/curriculum/parse-program', (ruta) => ruta.abort())
  await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
  await page.route('**/trabajo-practico', (ruta) => ruta.abort())
  await entrarConId(page, ALUMNO_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch((e) => console.warn('[co1] no se pudo cerrar el contexto:', e))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[co1] limpieza de resultados:', e))
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[co1] suelta del curso:', e))
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[co1] limpieza de materias:', e))
  if (cursoId) await sql`DELETE FROM cursos_institucion WHERE id = ${cursoId}`.catch((e) => console.warn('[co1] limpieza del curso:', e))
  if (programaId) await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch((e) => console.warn('[co1] limpieza del programa:', e))
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch((e) => console.warn('[co1] limpieza del usuario:', e))
})

test('CO1 · sumar 3 renglones a la unidad 1 (uno repetido con otra tilde): 2 temas, 1 ya estaba, la materia queda con 7 y el plan sigue', async ({}, testInfo) => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await page.goto(`/autodidacta/${materia}`)
  await abrirAjustes(page)
  const abrir = page.getByRole('button', { name: S.boton })
  await expect(abrir).toBeVisible({ timeout: 60_000 })
  await expect(abrir).toHaveAttribute('aria-expanded', 'false')
  expect((await abrir.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
  await abrir.click()

  const unidad = page.getByLabel(S.unidadLabel, { exact: true })
  await expect(unidad).toHaveValue('ad-u-2')
  await unidad.selectOption('ad-u-1')
  const campo = page.getByLabel(AUTODIDACTA.escribirTemas.etiqueta, { exact: true })
  // Sin nada escrito: el error junto al campo, con el foco.
  await page.getByRole('button', { name: S.sumar }).click()
  await expect(page.locator('#contenido').getByRole('alert')).toHaveText(AUTODIDACTA.escribirTemas.sinTemas)
  await expect(campo).toBeFocused()
  await campo.fill('Teorema del valor medio\nLímites infinitos\nContinuidád')
  await enClaroYOscuro(page, 'el formulario de sumar a 390')
  await testInfo.attach('sumar-390', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })

  await page.getByRole('button', { name: S.sumar }).click()
  await expect(page.getByRole('status').filter({ hasText: S.sumados(2) })).toHaveText(`${S.sumados(2)} ${S.yaEstaban(1)}`, { timeout: 30_000 })
  await expect(page.getByRole('button', { name: S.boton })).toBeFocused()

  const f = await leer()
  expect(nombresDe(f.units)).toEqual([['Concepto de límite', 'Límites laterales', 'Continuidad', 'Teorema del valor medio', 'Límites infinitos'], ['Regla de la cadena', 'Optimización']])
  const ids = f.units.flatMap((u) => [u.id, ...u.topics.map((t) => t.id)])
  expect(new Set(ids).size).toBe(ids.length)
  const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID} AND program_id = ${materia}`) as { n: number }[]
  expect(n).toBe(1)

  // La materia ve 7 temas y el plan sigue.
  const lectura = await page.request.get(`/api/autodidacta/${materia}`)
  const m = (await lectura.json()) as { estados: unknown[]; plan: unknown[]; unidades: Unidad[] }
  expect(m.estados).toHaveLength(7)
  expect(m.plan.length).toBeGreaterThan(0)
})

test('CO1 · un encabezado abre una unidad nueva; «Editar los temas» la lista y deja quitar un tema; sumarlo de nuevo dice que ya estaba', async () => {
  test.setTimeout(180_000)
  await page.goto(`/autodidacta/${materia}`)
  await abrirAjustes(page)
  await page.getByRole('button', { name: S.boton }).click()
  const campo = page.getByLabel(AUTODIDACTA.escribirTemas.etiqueta, { exact: true })
  await campo.fill('Unidad 3: Integrales\nIntegración por partes\nSustitución')
  await page.getByRole('button', { name: S.sumar }).click()
  await expect(page.getByRole('status').filter({ hasText: S.sumados(2) })).toHaveText(S.sumados(2), { timeout: 30_000 })
  let f = await leer()
  expect(f.units.map((u) => u.name)).toEqual(['Unidad 1: Límites', 'Unidad 2: Derivadas', 'Unidad 3: Integrales'])

  await page.getByRole('button', { name: AUTODIDACTA.editarTemas.boton }).click()
  const casilla = page.getByRole('checkbox', { name: 'Integración por partes' })
  await expect(casilla).toBeChecked()
  await casilla.uncheck()
  await page.getByRole('button', { name: AUTODIDACTA.editarTemas.guardar }).click()
  await expect(page.getByText(AUTODIDACTA.editarTemas.guardado)).toBeVisible({ timeout: 30_000 })
  f = await leer()
  expect(f.pedagogy_profile.temasQuitados?.map((q) => q.tema.name)).toEqual(['Integración por partes'])

  // Quitado no es «nuevo»: no se suma de nuevo y se dice cómo recuperarlo.
  await page.getByRole('button', { name: S.boton }).click()
  await page.getByLabel(S.unidadLabel, { exact: true }).selectOption('ad-u-3')
  await page.getByLabel(AUTODIDACTA.escribirTemas.etiqueta, { exact: true }).fill('integracion por PARTES')
  await page.getByRole('button', { name: S.sumar }).click()
  await expect(page.getByRole('status').filter({ hasText: S.sumados(0) })).toHaveText(`${S.sumados(0)} ${S.yaEstaban(1)}`, { timeout: 30_000 })
  f = await leer()
  expect(f.units[2].topics.map((t) => t.name)).toEqual(['Sustitución'])
})

test('CO1 · «Una unidad nueva» con su nombre; a 1280 sin desborde y sin graves en claro ni en oscuro', async ({ browser }, testInfo) => {
  test.setTimeout(180_000)
  const ctx = await browser.newContext({ baseURL: BASE, viewport: ESCRITORIO, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    await sinPrimeraVez(ctx)
    const p = await ctx.newPage()
    await p.route('**/api/curriculum/parse-program', (ruta) => ruta.abort())
    await p.route('**/api/generate-quiz', (ruta) => ruta.abort())
    await entrarConId(p, ALUMNO_ID)
    await p.goto(`/autodidacta/${materia}`)
    await abrirAjustes(p)
    await p.getByRole('button', { name: S.boton }).click()
    await p.getByLabel(S.unidadLabel, { exact: true }).selectOption({ label: S.unidadNueva })
    await p.getByLabel(S.nombreLabel, { exact: true }).fill('Repaso final')
    await p.getByLabel(AUTODIDACTA.escribirTemas.etiqueta, { exact: true }).fill('Resumen general')
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await enClaroYOscuro(p, 'el formulario de sumar a 1280')
    await testInfo.attach('sumar-1280', { body: await p.screenshot({ fullPage: true }), contentType: 'image/png' })
    await p.getByRole('button', { name: S.sumar }).click()
    await expect(p.getByRole('status').filter({ hasText: S.sumados(1) })).toHaveText(S.sumados(1), { timeout: 30_000 })
    const f = await leer()
    expect(f.units.map((u) => u.name)).toContain('Repaso final')
  } finally {
    await ctx.close().catch(() => {})
  }
})

test('CO1 · una materia de un curso no muestra el botón y el servidor la rechaza', async () => {
  test.setTimeout(120_000)
  test.skip(!materiaDeCurso, 'No hay una institución en staging para sembrar el curso')
  await page.goto(`/autodidacta/${materiaDeCurso}`)
  await abrirAjustes(page)
  await expect(page.getByRole('button', { name: AUTODIDACTA.cambiarNombre })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: S.boton })).toHaveCount(0)
  const estado = await page.evaluate(async (id) => {
    const r = await fetch(`/api/autodidacta/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agregar: [{ unidad: 'ad-u-1', temas: ['Nuevo'] }] }) })
    return r.status
  }, materiaDeCurso)
  expect(estado).toBe(409)
})

test('CO1 · la IA se cuenta en 0', () => {
  expect(cuenta).toEqual({ parseProgram: 0, generateQuiz: 0, trabajoPractico: 0 })
})
