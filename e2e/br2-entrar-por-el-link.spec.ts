import { expect, test, type Browser, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging, capturaCompleta, simularGeneracion } from './ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BR2 · El alumno entra por el link de un programa: `/preparar?programa=<slug>[&codigo=…]`.
 * Programas ficticios sembrados por SQL (`creado_por` = `stg-br2-…`), alumnas ficticias `stg-br2-…` (particular).
 *
 *   1. Sin sesión (390 y 320): la materia y su carrera, qué es MaestrIA y «Entrá con Google».
 *   2. Con sesión: «¿Cuándo rendís?» con fecha y la casilla sin marcar; «Empezar» crea la materia con el temario copiado
 *      (`programa_compartido_id`, `compartir_con_profe = false`); reabrir el link va a la misma materia, sin duplicar;
 *      un `&codigo=` inválido no frena nada. L58 (C690): «Empezar» abre el diagnóstico (la generación va simulada).
 *   3. Otra alumna marca la casilla: queda `compartir_con_profe` y `compartido_en`.
 *   4. Un slug inventado, un programa archivado y un borrador: «Este link ya no está activo…».
 *
 * Capturas en `docs/capturas/br2/` (390 y 320). Todo se borra en `afterAll`.
 * Con otro servidor: `E2E_BASE=http://localhost:3001 npx playwright test e2e/br2-entrar-por-el-link.spec.ts --workers=1`.
 */
const SUFIJO = Date.now().toString(36)
const ANCHOS = [390, 320] as const
const ALUMNAS = { ana: `stg-br2-ana-${SUFIJO}`, beto: `stg-br2-beto-${SUFIJO}` }
const SLUG = { publicado: `stgbr2p${SUFIJO}`, archivado: `stgbr2a${SUFIJO}`, borrador: `stgbr2b${SUFIJO}`, inventado: `stgbr2x${SUFIJO}` }
const MATERIA = 'Didáctica General Ficticia'
const CARRERA = 'Profesorado Ficticio de Primaria'
const TEMARIO = [
  { id: 'u-1', name: 'Unidad 1: El aula', topics: [{ id: 'u-1-t-1', name: 'El vínculo pedagógico' }, { id: 'u-1-t-2', name: 'La planificación' }] },
  { id: 'u-2', name: 'Unidad 2: Evaluar', topics: [{ id: 'u-2-t-1', name: 'Criterios de evaluación' }] },
]
const CREADO_POR = `stg-br2-${SUFIJO}`
const EN_30_DIAS = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql
const foto = (page: Page, nombre: string, ancho: number) => capturaCompleta(page, carpetaDeCapturas(`br2/${nombre}-${ancho}.png`))

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  for (const [estado, slug] of [['publicado', SLUG.publicado], ['archivado', SLUG.archivado], ['borrador', SLUG.borrador]] as const) {
    await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el)
      VALUES (${slug}, ${MATERIA}, ${CARRERA}, 2, 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, ${estado}, ${CREADO_POR}, ${estado === 'borrador' ? null : new Date().toISOString()})
    `
  }
  for (const id of Object.values(ALUMNAS)) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
      VALUES (${id}, ${`${id}@staging.invalid`}, ${`Alumna Prueba BR2 ${id.slice(-4)}`}, 'ALUMNO', true, 'particular', NOW(), NOW())
    `
  }
})

test.afterAll(async () => {
  if (!sql) return
  const ids = Object.values(ALUMNAS)
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${ids})`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ANY(${ids})`.catch(() => {})
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${CREADO_POR}`.catch(() => {})
})

async function alumnaEnOtroContexto(browser: Browser, ancho: number, id: string) {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 800 }, locale: 'es-AR' })
  const page = await contexto.newPage()
  await entrarConId(page, id)
  return { contexto, page }
}

const materiasDe = async (id: string) =>
  (await sql`
    SELECT id, subject_name, units, fecha_examen::text AS fecha_examen, programa_compartido_id, compartir_con_profe, compartido_en
    FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE
  `) as unknown as { id: number; subject_name: string; units: { name: string; topics: { name: string }[] }[]; fecha_examen: string | null; programa_compartido_id: number | null; compartir_con_profe: boolean; compartido_en: string | null }[]

for (const ancho of ANCHOS) {
  test(`BR2 · sin sesión (${ancho} px): la materia, su carrera y «Entrá con Google»`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    await page.goto(`/preparar?programa=${SLUG.publicado}&codigo=NOVALE-27`)
    await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(`${CARRERA} · 2.º año`)).toBeVisible()
    await expect(page.getByText(/El código NOVALE-27 se aplica/)).toBeVisible()
    const entrar = page.getByRole('link', { name: 'Entrá con Google' })
    await expect(entrar).toBeVisible()
    // La vuelta de Google conserva el programa y el código.
    const href = decodeURIComponent((await entrar.getAttribute('href')) ?? '')
    expect(href).toContain(`/preparar?programa=${SLUG.publicado}&codigo=NOVALE-27`)
    // Sin sesión todavía no pregunta ni ofrece compartir, y no pide edad.
    await expect(page.getByText('¿Cuándo rendís?')).toHaveCount(0)
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect(page.getByText(/mayor de 18/i)).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sin desborde horizontal').toBe(true)
    await foto(page, '01-sin-sesion', ancho)
  })
}

test('BR2 · con sesión (390): «¿Cuándo rendís?», casilla sin marcar, crea la materia copiada y al reabrir no duplica', async ({ browser }) => {
  test.setTimeout(180_000)
  const { contexto, page } = await alumnaEnOtroContexto(browser, 390, ALUMNAS.ana)
  try {
    await simularGeneracion(page, { diagnostico: { userId: ALUMNAS.ana } })
    // Un código con forma de código pero inexistente: entra igual.
    await page.goto(`/preparar?programa=${SLUG.publicado}&codigo=NOVALE-27`)
    await expect(page.getByText('¿Cuándo rendís?')).toBeVisible({ timeout: 60_000 })
    const casilla = page.getByRole('checkbox', { name: /Compartir mi progreso con el profe que me pasó este link/ })
    await expect(casilla).not.toBeChecked()
    await expect(page.getByText(/mayor de 18/i)).toHaveCount(0)
    await foto(page, '02-con-sesion', 390)

    // Sin fecha ni «Todavía no sé»: avisa y no crea.
    await page.getByRole('button', { name: 'Empezar con el diagnóstico' }).click()
    await expect(page.locator('[data-empezar-con-el-programa] [role="alert"]')).toContainText('Elegí la fecha de tu examen')
    expect(await materiasDe(ALUMNAS.ana)).toHaveLength(0)

    await page.getByLabel('Fecha del examen', { exact: true }).fill(EN_30_DIAS)
    await foto(page, '03-con-fecha', 390)
    await page.getByRole('button', { name: 'Empezar con el diagnóstico' }).click()
    await page.waitForURL(/\/autodidacta\/\d+/, { timeout: 150_000 })
    const materiaId = Number(page.url().match(/\/autodidacta\/(\d+)/)![1])
    // Llega a su materia y el diagnóstico se abre solo (simulado: sin IA real).
    await expect(page.getByText('Pregunta de prueba 1', { exact: false })).toBeVisible({ timeout: 60_000 })
    await foto(page, '04-el-diagnostico', 390)

    const [materia, ...otras] = await materiasDe(ALUMNAS.ana)
    expect(otras, 'una sola materia').toHaveLength(0)
    expect(materia.id).toBe(materiaId)
    expect(materia.subject_name).toBe(MATERIA)
    expect(materia.fecha_examen).toBe(EN_30_DIAS)
    expect(materia.programa_compartido_id).not.toBeNull()
    expect(materia.compartir_con_profe).toBe(false)
    expect(materia.compartido_en).toBeNull()
    expect(materia.units.map((u) => u.name)).toEqual(TEMARIO.map((u) => u.name))
    expect(materia.units.flatMap((u) => u.topics.map((t) => t.name))).toEqual(TEMARIO.flatMap((u) => u.topics.map((t) => t.name)))

    // Reabrir el link (con y sin código): va a la misma materia.
    await page.goto(`/preparar?programa=${SLUG.publicado}`)
    await page.waitForURL(new RegExp(`/autodidacta/${materiaId}$`), { timeout: 60_000 })
    await page.goto(`/preparar?programa=${SLUG.publicado}&codigo=NOVALE-27`)
    await page.waitForURL(new RegExp(`/autodidacta/${materiaId}$`), { timeout: 60_000 })
    expect(await materiasDe(ALUMNAS.ana), 'no se duplicó').toHaveLength(1)
  } finally {
    await contexto.close()
  }
})

test('BR2 · «Todavía no sé» + casilla marcada (320): crea sin fecha y guarda el consentimiento con su fecha', async ({ browser }) => {
  test.setTimeout(180_000)
  const { contexto, page } = await alumnaEnOtroContexto(browser, 320, ALUMNAS.beto)
  try {
    await simularGeneracion(page, { diagnostico: { userId: ALUMNAS.beto } })
    await page.goto(`/preparar?programa=${SLUG.publicado}`)
    await expect(page.getByText('¿Cuándo rendís?')).toBeVisible({ timeout: 60_000 })
    const noSe = page.getByRole('button', { name: 'Todavía no sé' })
    await noSe.click()
    await expect(noSe).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('checkbox', { name: /Compartir mi progreso con el profe/ }).check()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sin desborde horizontal').toBe(true)
    await foto(page, '05-todavia-no-se-y-compartir', 320)
    await page.getByRole('button', { name: 'Empezar con el diagnóstico' }).click()
    await page.waitForURL(/\/autodidacta\/\d+/, { timeout: 150_000 })
    await expect(page.getByText('Pregunta de prueba 1', { exact: false })).toBeVisible({ timeout: 60_000 })
    await foto(page, '06-el-diagnostico', 320)
    const [materia, ...otras] = await materiasDe(ALUMNAS.beto)
    expect(otras).toHaveLength(0)
    expect(materia.fecha_examen).toBeNull()
    expect(materia.compartir_con_profe).toBe(true)
    expect(materia.compartido_en).not.toBeNull()
    expect(materia.programa_compartido_id).not.toBeNull()
  } finally {
    await contexto.close()
  }
})

for (const ancho of ANCHOS) {
  test(`BR2 · link inactivo (${ancho} px): slug inventado, archivado y borrador`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    for (const [nombre, slug] of [['inventado', SLUG.inventado], ['archivado', SLUG.archivado], ['borrador', SLUG.borrador], ['con-basura', '<script>alert(1)</script>']] as const) {
      await page.goto(`/preparar?programa=${encodeURIComponent(slug)}`)
      await expect(page.getByRole('heading', { name: 'Este link ya no está activo. Pedile uno nuevo a quien te lo pasó.', level: 1 }), nombre).toBeVisible({ timeout: 60_000 })
      await expect(page.getByRole('link', { name: 'Entrá con Google' })).toHaveCount(0)
      if (nombre === 'archivado') await foto(page, '07-link-inactivo', ancho)
    }
  })
}

test('BR2 · el código inválido no frena nada (sin sesión, con basura)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto(`/preparar?programa=${SLUG.publicado}&codigo=${encodeURIComponent('<x>')}`)
  await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(/se aplica cuando saques el pase/)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Entrá con Google' })).toBeVisible()
})
