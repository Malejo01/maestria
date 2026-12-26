import { expect, test, type Page } from '@playwright/test'
import { sinPrimeraVez } from './ar1-ayudas'
import { desplegarPrimerosPasos, entrarConId, marca, simularGeneracion, sqlDeStaging, elegirYGenerar, guardarYSeguir } from './ayudas'

/**
 * AL4 · Prueba de humo del camino principal, sin IA real (la generación está
 * simulada en el navegador, `simularGeneracion`): USD 0.
 *
 *   entrada (ingreso de desarrollo) → materia de ejemplo (y se borra) → materia
 *   propia → grupo → tarea → alumno invitado la hace → ficha del alumno.
 *
 * [BLOQUEADO EN EL CI DE GITHUB] Necesita `npm run dev:staging`: el ingreso
 * `/sign-in/dev` exige `next dev`, `DEV_LOGIN=1` y una base cuyo `deployment_env`
 * diga `staging` (lib/dev-login.ts), y las rutas leen/escriben Postgres por el
 * driver HTTP de Neon. El workflow no tiene base ni `DATABASE_URL` de staging
 * (su único secreto es `DATABASE_URL_READONLY`, de producción, que no se debe
 * usar acá). Sirve hoy como prueba local/manual contra staging:
 *
 *   npx playwright test e2e/al4-humo.spec.ts
 *
 * Usa un docente propio (`stg-al4-humo`, @staging.invalid), que arranca sin
 * materias, y deja sólo las filas "E2E · AL4 …" (el invitado se quita al final).
 * Si el paso 2 falla a mitad de camino, las filas que haya creado quedan en
 * staging y las borra el paso 1 de la corrida siguiente (DELETE de sus
 * teacher_programs, con CASCADE a grupos y cuestionarios).
 */
test.describe.configure({ mode: 'serial' })

const DOCENTE_ID = 'stg-al4-humo'
const sello = marca()
const MATERIA = `E2E · AL4 Geografía ${sello}`
const GRUPO = `E2E · AL4 Grupo ${sello}`
const INVITADO = `E2E · Invitado AL4 ${sello}`
let codigo = ''

async function crearMateria(page: Page) {
  await page.goto('/teacher?seccion=materias')
  await page.getByRole('button', { name: 'Crear materia' }).first().click()
  const d = page.getByRole('dialog', { name: 'Crear materia' })
  await d.getByRole('button', { name: /Nivel Secundario/ }).click()
  await d.getByRole('button', { name: '2do Año' }).click()
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('button', { name: 'Geografía', exact: true }).click()
  await d.getByRole('textbox', { name: 'Nombre de la materia' }).fill(MATERIA)
  await d.getByRole('button', { name: 'Continuar' }).click()
  // AS4: antes de elegir temas, la pregunta del archivo.
  await d.getByRole('button', { name: 'No, elegir del plan oficial' }).click()
  await d.getByRole('button', { name: /Sumar toda la unidad: Dimensión Ambiental/ }).click()
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('textbox', { name: 'Tu metodología de enseñanza' }).fill('Prueba automática de humo.')
  await d.getByRole('button', { name: 'Crear materia' }).click()
  await expect(d).toBeHidden()
  await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible()
}

async function crearGrupo(page: Page) {
  await page.goto('/teacher?vista=grupos')
  await page.getByRole('button', { name: /Crear (grupo|curso)/ }).first().click()
  const d = page.getByRole('dialog', { name: /Crear un (grupo|curso)/ })
  await d.getByRole('button', { name: MATERIA }).click()
  await d.getByRole('textbox', { name: /Nombre del (grupo|curso)/ }).fill(GRUPO)
  await d.getByRole('button', { name: /Crear (grupo|curso)/ }).click()
  await expect(page.getByRole('heading', { name: GRUPO, level: 1 })).toBeVisible()
}

async function crearYMandarTarea(page: Page) {
  await simularGeneracion(page)
  await page.goto('/teacher?seccion=materias')
  const tarjeta = page
    .locator('div')
    .filter({ has: page.getByText(MATERIA, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Crear tarea' }) })
    .last()
  await tarjeta.getByRole('button', { name: 'Crear tarea' }).click()
  await page.getByRole('button', { name: /Unidad 1: Dimensión Ambiental/ }).click()
  await page.getByRole('button', { name: /^Generar la tarea/ }).click()
  await elegirYGenerar(page, 5)
  await guardarYSeguir(page, 'Mandar la tarea')
  // Desde AM5 la docente revisa las preguntas en vivo, antes de guardar: no hay otro «Revisá y aprobá».
  const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await expect(mandar).toBeVisible({ timeout: 30_000 })
  const elegirGrupo = mandar.getByRole('button', { name: new RegExp(GRUPO) })
  await expect(elegirGrupo.or(mandar.getByRole('button', { name: 'Mandar la tarea' })).first()).toBeVisible({ timeout: 15_000 })
  if (await elegirGrupo.isVisible()) await elegirGrupo.click()
  await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
  await expect(page.getByText(/^La tarea ya está en el (grupo|curso)\.$/)).toBeVisible()
  const link = await page.getByRole('dialog').getByText(/\/aula\/[A-Z0-9]+/).first().textContent()
  codigo = link?.match(/\/aula\/([A-Z0-9]+)/)?.[1] ?? ''
  expect(codigo, 'el link del grupo').toMatch(/^[A-Z0-9]{4,}$/)
}

async function aceptarPrueba(page: Page) {
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
    await boton.click()
  })
}

test('1 · entrada y materia de ejemplo', async ({ page }) => {
  test.setTimeout(180_000)
  const sql = await sqlDeStaging()
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba AL4', 'DOCENTE', true, false, NOW(), NOW())
    ON CONFLICT (id) DO UPDATE SET role = 'DOCENTE'
  `
  // Arranca sin materias propias: las de una corrida anterior se van.
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`
  await aceptarPrueba(page)
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await page.request.delete('/api/teacher/ejemplo')
  await page.goto('/teacher')
  await desplegarPrimerosPasos(page)
  await page.getByRole('button', { name: 'Probar con una materia de ejemplo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Antropología' }).click()
  await page.waitForURL(/\/teacher\/grupos\/\d+/, { timeout: 60_000 })
  await expect(page.getByText('Camila Ríos').first()).toBeVisible({ timeout: 30_000 })
  // Se borra: el resto del recorrido es con una materia propia.
  await page.goto('/teacher')
  const aviso = page.locator('[data-materia-de-ejemplo]')
  await aviso.getByRole('button', { name: 'Borrar el ejemplo' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar el ejemplo' }).click()  // LS444b: la confirmación es un diálogo
  await expect(aviso).toHaveCount(0, { timeout: 30_000 })
})

test('2 · el docente crea materia, grupo y tarea', async ({ page }) => {
  test.setTimeout(180_000)
  await aceptarPrueba(page)
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await crearMateria(page)
  await crearGrupo(page)
  await crearYMandarTarea(page)
})

test('3 · un invitado hace la tarea y el docente ve su ficha', async ({ browser, page }) => {
  test.setTimeout(240_000)
  test.skip(!codigo, 'Sin el grupo del paso 2')
  const contexto = await browser.newContext()
  // AZ1: la guía de la primera vez tapa «Empezar tarea» al invitado que entra: este recorrido no la prueba.
  await sinPrimeraVez(contexto)
  const invitada = await contexto.newPage()
  await invitada.goto(`/aula/${codigo}`)
  await invitada.getByRole('textbox').first().fill(INVITADO)
  await invitada.getByRole('button', { name: /Entrar/ }).first().click()
  await invitada.waitForURL(/\/aulas/)
  const invitadoId = ((await (await invitada.request.get('/api/student/viewer')).json()) as { id: string }).id

  try {
  await invitada.getByRole('listitem').filter({ hasText: MATERIA }).first().getByRole('button', { name: 'Empezar tarea' }).click()
  for (let i = 1; i <= 5; i++) {
    await expect(invitada.getByText(new RegExp(`^${i}/5$`))).toBeVisible()
    // Siempre la primera opción (la tarea simulada es de opción múltiple); se espera el botón de avanzar.
    await invitada.getByRole('radio').first().click()
    await invitada.getByRole('button', { name: 'Verificar' }).click()
    await invitada.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).click()
  }
  await expect(invitada.getByText('Guardado', { exact: true })).toBeVisible()

  // La ficha del docente: el invitado, con su tarea.
  await entrarConId(page, DOCENTE_ID)
  await page.goto(`/teacher/alumnos/${encodeURIComponent(invitadoId)}`)
  await expect(page.getByRole('heading', { name: INVITADO }).first()).toBeVisible()
  await expect(page.locator('main')).toContainText(MATERIA)

  } finally {
    // Limpieza, aunque algo falle: el docente quita al invitado.
    await entrarConId(page, DOCENTE_ID)
    await page.request.delete(`/api/teacher/alumnos/${encodeURIComponent(invitadoId)}`)
    await contexto.close()
  }
})
