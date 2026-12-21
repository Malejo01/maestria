import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging, capturaCompleta } from './ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * BR3 + BR4 · Compartir el progreso con el profe y la encuesta, de punta a punta con datos sembrados por SQL (USD 0, sin IA).
 *
 * Siembra: un programa compartido publicado y dos alumnas ficticias con una materia vinculada cada una (`programa_compartido_id`).
 * La primera comparte; la segunda no. La primera tiene el diagnóstico y 2 prácticas; la segunda, solo el diagnóstico.
 *
 *   - Alumna 1 (390 px): ve «Compartir con tu profe», lo apaga y lo prende; ve la encuesta, la contesta y no vuelve.
 *   - Alumna 2: no puede tocar el consentimiento de la 1 (404).
 *   - Admin (1280 px, BR1_ADMIN_ID = usuario de staging con email en ADMIN_EMAILS; si falta, se salta esta parte):
 *     en /admin/programas/<slug>/alumnos ve el detalle solo de la que comparte; como solo una no aceptó (menos de 3), los números
 *     cuentan solo a la que aceptó (BR3b);
 *     /admin/opiniones muestra el nombre solo con consentimiento; baja el CSV.
 *
 * Necesita las migraciones 071 y 072 en staging. Todo lleva el prefijo `stg-br3-` y se borra en afterAll.
 * Capturas en docs/capturas/br3/.
 *
 *   BR1_ADMIN_ID=<id> npx playwright test e2e/br3-br4.spec.ts --workers=1      (con `npm run dev:staging`)
 */
const SUFIJO = Date.now().toString(36)
const PREF = `stg-br3-${SUFIJO}`
const ALUMNA1 = `${PREF}-a1`
const ALUMNA2 = `${PREF}-a2`
const NOMBRE1 = 'Alumna Uno BR3'
const NOMBRE2 = 'Alumna Dos BR3'
const SLUG = `br3${SUFIJO}`.slice(0, 15)
const ADMIN_ID = process.env.BR1_ADMIN_ID ?? ''
const DIR = carpetaDeCapturas('br3')
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1: Límites', topics: [{ id: 'u-1-t-1', name: 'Límite finito' }, { id: 'u-1-t-2', name: 'Continuidad' }] }]
const COMENTARIO1 = `Más ejemplos resueltos ${SUFIJO}`
const COMENTARIO2 = `Comentario reservado ${SUFIJO}`

test.describe.configure({ mode: 'serial' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql
let programaId = 0
let materia1 = 0
let materia2 = 0

async function sembrarAlumna(id: string, nombre: string, comparte: boolean, practicas: number): Promise<number> {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, NOW(), NOW())`
  const [m] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen,
                                  programa_compartido_id, compartir_con_profe, compartido_en, created_at, updated_at)
    VALUES (${id}, ${`Análisis Ficticio ${SUFIJO}`}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE,
            CURRENT_DATE + 20, ${programaId}, ${comparte}, ${comparte ? new Date().toISOString() : null}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  const porTema = JSON.stringify([{ tema: 'Límite finito', correctas: 3, total: 4 }, { tema: 'Continuidad', correctas: 0, total: 3 }])
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${id}, ${m.id}, 'diagnostico', ${porTema}::jsonb)`
  for (let i = 0; i < practicas; i++) await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${id}, ${m.id}, 'practica', ${porTema}::jsonb)`
  return Number(m.id)
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  const [p] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el)
    VALUES (${SLUG}, ${`Análisis Ficticio ${SUFIJO}`}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${PREF}, NOW())
    RETURNING id
  `) as { id: number }[]
  programaId = Number(p.id)
  materia1 = await sembrarAlumna(ALUMNA1, NOMBRE1, true, 2)
  materia2 = await sembrarAlumna(ALUMNA2, NOMBRE2, false, 0)
  // La alumna 2 ya dejó un comentario: su nombre no puede aparecer porque no comparte.
  await sql`INSERT INTO opiniones_materia (user_id, materia_id, momento, puntaje, comentario) VALUES (${ALUMNA2}, ${materia2}, 'segunda_practica', 2, ${COMENTARIO2})`
})

test.afterAll(async () => {
  if (!sql) return
  const patron = `${PREF}-%`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${patron}`.catch(() => {})
  await sql`DELETE FROM users WHERE id LIKE ${patron}`.catch(() => {})
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch(() => {})
})

/**
 * BR8 · Quien ya contestó ve «Compartir con tu profe» en una línea con «Cambiar»; quien nunca contestó, completo. Abre el control completo
 * si está la línea (y no hace nada si el servidor todavía lo dibuja completo).
 */
async function abrirElControl(page: import('@playwright/test').Page) {
  const cambiar = page.locator('[data-compartir-con-profe]').getByRole('button', { name: 'Cambiar', exact: true })
  if (await cambiar.isVisible().catch(() => false)) await cambiar.click()
}

test('BR3/BR4 · la alumna 1 (390 px): compartir sí/no y la encuesta una sola vez', async ({ page }) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await entrarConId(page, ALUMNA1)
  await page.goto(`/autodidacta/${materia1}`)

  const titulo = page.getByRole('heading', { name: 'Compartir con tu profe' })
  const unaLinea = page.locator('[data-compartir-en-una-linea]')
  await expect(titulo.or(unaLinea)).toBeVisible({ timeout: 60_000 })
  if (await unaLinea.isVisible()) {
    // BR8: ya contestó: una línea con su estado, sin el texto largo.
    await expect(unaLinea).toContainText('Compartís tu progreso con tu profe.')
    await expect(page.getByText(/No ve tus respuestas/)).toHaveCount(0)
    await page.screenshot({ path: `${DIR}/01-alumna-compartiendo-en-una-linea-390.png` })
  }
  await abrirElControl(page)
  await expect(titulo).toBeVisible()
  await expect(page.getByText(/Estás compartiendo tu progreso/)).toBeVisible()
  await expect(page.getByText(/No ve tus respuestas/)).toBeVisible()
  // El grupo del consentimiento: la encuesta de abajo también tiene botones «Sí» y «No», y aparece cuando termina de cargar.
  const consentimiento = page.getByRole('group', { name: /^Compartir con tu profe/ })
  const no = consentimiento.getByRole('button', { name: 'No', exact: true })
  expect((await no.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
  await page.screenshot({ path: `${DIR}/01-alumna-compartiendo-390.png` })

  await no.click()
  await expect(page.getByText(/dejaste de compartir/)).toBeVisible()
  await expect(page.getByText(/No estás compartiendo tu progreso|No compartís tu progreso con tu profe/)).toBeVisible()
  await page.screenshot({ path: `${DIR}/02-alumna-retiro-390.png` })
  const [retirada] = (await sql`SELECT compartir_con_profe, retirado_en FROM teacher_programs WHERE id = ${materia1}`) as { compartir_con_profe: boolean; retirado_en: string | null }[]
  expect(retirada.compartir_con_profe).toBe(false)
  expect(retirada.retirado_en).not.toBeNull()

  await abrirElControl(page)
  await consentimiento.getByRole('button', { name: 'Sí', exact: true }).click()
  await expect(page.getByText(/tu profe ve tu progreso/)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/Estás compartiendo tu progreso|Compartís tu progreso con tu profe/)).toBeVisible()

  // La encuesta (2 prácticas hechas): se contesta una vez y no vuelve.
  const encuesta = page.locator('[data-encuesta="segunda_practica"]')
  await expect(encuesta.getByRole('heading', { name: '¿Te sirvieron estas prácticas?' })).toBeVisible()
  await page.screenshot({ path: `${DIR}/03-encuesta-390.png` })
  await encuesta.getByRole('button', { name: '4 de 5' }).click()
  await encuesta.getByRole('button', { name: 'Sí', exact: true }).click()
  await encuesta.getByLabel('¿Qué cambiarías? (opcional)', { exact: true }).fill(COMENTARIO1)
  await encuesta.getByRole('button', { name: 'Enviar' }).click()
  await expect(encuesta.getByText('Gracias por contarnos.')).toBeVisible()
  await expect(encuesta.getByText('Gracias por contarnos.')).toBeFocused()
  await page.reload()
  await expect(titulo.or(unaLinea)).toBeVisible()
  await expect(page.getByRole('heading', { name: '¿Te sirvieron estas prácticas?' })).toHaveCount(0)
  // El post-examen no corresponde (el examen es dentro de 20 días): no hay tarjeta ni se puede forzar por la API.
  await expect(page.locator('[data-encuesta="post_examen"] h2')).toHaveCount(0)
  const forzada = await page.request.post(`/api/autodidacta/${materia1}/opinion`, { data: { momento: 'post_examen', cerrada: true } })
  expect(forzada.status()).toBe(409)
})

test('BR3 · la alumna 2 no puede tocar el consentimiento de la 1', async ({ page }) => {
  await entrarConId(page, ALUMNA2)
  const lectura = await page.request.get(`/api/autodidacta/${materia1}/compartir`)
  expect(lectura.status()).toBe(404)
  const cambio = await page.request.put(`/api/autodidacta/${materia1}/compartir`, { data: { compartir: false } })
  expect(cambio.status()).toBe(404)
  const [intacta] = (await sql`SELECT compartir_con_profe FROM teacher_programs WHERE id = ${materia1}`) as { compartir_con_profe: boolean }[]
  expect(intacta.compartir_con_profe).toBe(true)
})

test('BR3/BR4 · el admin (1280 px) ve el detalle solo de quien comparte, el nombre solo con consentimiento y baja el CSV', async ({ page }) => {
  test.skip(!ADMIN_ID, 'Falta BR1_ADMIN_ID (un usuario de staging con email en ADMIN_EMAILS del dev server)')
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1280, height: 800 })
  await entrarConId(page, ADMIN_ID)

  await page.goto(`/admin/programas/${SLUG}/alumnos`)
  await expect(page.getByRole('heading', { name: 'Cómo les va a los alumnos' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Entraron').locator('xpath=following-sibling::dd')).toHaveText('2')
  // Solo una de las dos no aceptó (menos de 3): los demás números cuentan solo a la que aceptó, para que no se deduzca nada de la otra.
  await expect(page.getByText('Aceptaron compartir').locator('xpath=following-sibling::dd')).toHaveText('1')
  await expect(page.getByText('Hicieron el diagnóstico (de los que aceptaron)').locator('xpath=following-sibling::dd')).toHaveText('1')
  await expect(page.getByText('Practicaron 2 o más veces (de los que aceptaron)').locator('xpath=following-sibling::dd')).toHaveText('1')
  await expect(page.getByText(/cuentan solo a la persona que aceptó compartir/)).toBeVisible()
  await expect(page.getByText(NOMBRE1)).toBeVisible()
  await expect(page.getByText(NOMBRE2)).toHaveCount(0)
  await expect(page.getByText(/Continuidad \(Flojo\)/)).toBeVisible()
  await capturaCompleta(page, `${DIR}/04-admin-alumnos-1280.png`)

  await page.goto('/admin/opiniones')
  const c1 = page.locator('li', { hasText: COMENTARIO1 })
  await expect(c1).toContainText(NOMBRE1)
  const c2 = page.locator('li', { hasText: COMENTARIO2 })
  await expect(c2).toBeVisible()
  await expect(c2).toContainText('Sin nombre')
  await expect(page.getByText(NOMBRE2)).toHaveCount(0)
  await capturaCompleta(page, `${DIR}/05-admin-opiniones-1280.png`)

  // El CSV: BOM, «;», nombre solo del que comparte.
  const csv = await page.request.get('/api/admin/opiniones?formato=csv')
  expect(csv.status()).toBe(200)
  expect(csv.headers()['content-type']).toContain('text/csv')
  const texto = await csv.text()
  expect(texto.startsWith('\uFEFF')).toBe(true)
  expect(texto).toContain(COMENTARIO1)
  expect(texto).toContain(NOMBRE1)
  expect(texto).not.toContain(NOMBRE2)

  // Si la alumna 1 retira el consentimiento, el nombre deja de verse en el momento.
  await sql`UPDATE teacher_programs SET compartir_con_profe = FALSE, retirado_en = NOW() WHERE id = ${materia1}`
  await page.goto(`/admin/programas/${SLUG}/alumnos`)
  await expect(page.getByText(/Nadie aceptó compartir todavía/)).toBeVisible()
  await expect(page.getByText(NOMBRE1)).toHaveCount(0)
  await page.goto('/admin/opiniones')
  await expect(page.getByText(NOMBRE1)).toHaveCount(0)
})

test('BR3b · con 3 o más que no aceptaron, los números vuelven a contar a todos', async ({ page }) => {
  test.skip(!ADMIN_ID, 'Falta BR1_ADMIN_ID')
  test.setTimeout(120_000)
  // La alumna 1 vuelve a compartir; se suman 3 alumnas que no (con la 2, son 4 que no aceptaron: ya no se deduce nada).
  await sql`UPDATE teacher_programs SET compartir_con_profe = TRUE, compartido_en = NOW(), retirado_en = NULL WHERE id = ${materia1}`
  for (const i of [3, 4, 5]) await sembrarAlumna(`${PREF}-a${i}`, `Alumna ${i} BR3`, false, 0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await entrarConId(page, ADMIN_ID)
  await page.goto(`/admin/programas/${SLUG}/alumnos`)
  await expect(page.getByRole('heading', { name: 'Cómo les va a los alumnos' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Entraron').locator('xpath=following-sibling::dd')).toHaveText('5')
  await expect(page.getByText('Hicieron el diagnóstico', { exact: true }).locator('xpath=following-sibling::dd')).toHaveText('5')
  await expect(page.getByText('Practicaron 2 o más veces', { exact: true }).locator('xpath=following-sibling::dd')).toHaveText('1')
  await expect(page.getByText(/1 de 5 aceptaron compartir/)).toBeVisible()
  await expect(page.getByText('Aceptaron compartir', { exact: true })).toHaveCount(0)
  await expect(page.getByText(NOMBRE1)).toBeVisible()
  await capturaCompleta(page, `${DIR}/06-admin-alumnos-n-grande-1280.png`)
})

test('BR3/BR4 · quien no es admin recibe 404 en la vista de alumnos y en las opiniones', async ({ page }) => {
  await entrarConId(page, ALUMNA1)
  for (const ruta of [`/admin/programas/${SLUG}/alumnos`, '/admin/opiniones']) expect((await page.goto(ruta))?.status(), ruta).toBe(404)
  expect((await page.request.get('/api/admin/opiniones')).status()).toBe(404)
})
