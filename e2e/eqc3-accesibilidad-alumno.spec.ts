import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { alumnaConCuenta, BASE, crearGrupoConTarea, esperarHidratacion, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, sinViolacionesGraves, TEMAS, type Grupo } from './az-ayudas'

/**
 * EQC3.2 y EQC3.3 · Lo que faltaba del lado del alumno, con axe (390 y 1280) y solo con teclado:
 *
 *   1. La bienvenida de una cuenta sin rol: las tres pantallas, y el camino con teclado hasta el grupo.
 *   2. La explicación de un error y la revancha abiertas en una tarea; al cerrar con Esc el foco vuelve al botón.
 *   3. «Practicar» con un tema a la vista; `/cuenta`, que es del docente, la devuelve a sus tareas.
 *
 * Los tipos de pregunta ya pasan por axe y por teclado en `eqc1-tipos-del-alumno.spec.ts`; las pestañas de Mi progreso, la campana y el
 * diálogo de salir, en `ls53`. La IA va simulada: cero llamadas. Datos «E2E AZ» (los de `az-ayudas.ts`) y `eqc-e-`, creados y borrados acá.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc3-accesibilidad-alumno.spec.ts
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}eqc3`
const NUEVA = `eqc-e-nueva-${SUFIJO}`
const ANCHOS = [390, 1280] as const
const MAX_TABS = 40

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo
const ids: string[] = []
const contextos: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000)
  sql = await sqlDeStaging()
  await sql`INSERT INTO users (id, email, name, created_at, updated_at) VALUES (${NUEVA}, ${`${NUEVA}@staging.invalid`}, 'eqc-e Nueva', NOW(), NOW())`
  ids.push(NUEVA)
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)
})

test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, contextos)
})

/** La misma pantalla, sin recargar, a los dos anchos. */
async function auditar(page: Page, etiqueta: string) {
  const antes = page.viewportSize()!
  await page.waitForTimeout(800) // la entrada de la pantalla: a medio aparecer, axe mide mal el contraste
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: 844 })
    await sinViolacionesGraves(page, `${etiqueta} · ${ancho}`)
  }
  await page.setViewportSize(antes)
}

/** Tab hasta que el foco esté en `destino`. El foco nunca puede caer en el body. */
async function tabHasta(page: Page, destino: ReturnType<Page['getByRole']>, que: string) {
  await expect(destino, `${que}: no está a la vista`).toBeVisible({ timeout: 30_000 })
  for (let i = 0; i < MAX_TABS; i++) {
    if (await destino.evaluate((e) => e === document.activeElement)) {
      const visible = await destino.evaluate((e) => {
        const s = getComputedStyle(e)
        return s.outlineStyle !== 'none' || s.boxShadow !== 'none'
      })
      expect.soft(visible, `${que}: el foco no se ve`).toBe(true)
      return
    }
    await page.keyboard.press('Tab')
  }
  throw new Error(`${que}: no se llega con Tab en ${MAX_TABS} pasos`)
}

test('la bienvenida: axe en las tres pantallas y, solo con teclado, hasta el grupo', async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  contextos.push(contexto)
  const page = await contexto.newPage()
  await entrarConId(page, NUEVA)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '¿Cómo entrás?' })).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
  await auditar(page, 'Bienvenida · ¿Cómo entrás?')
  await tabHasta(page, page.getByRole('button', { name: /^Soy alumno/ }), '«Soy alumno»')
  await page.keyboard.press('Enter')

  await expect(page.getByRole('heading', { name: 'Acá hacés las tareas que te manda tu profe' })).toBeFocused()
  await auditar(page, 'Bienvenida · 1 de 3')
  // L58 (C692): las tres salidas del primer paso.
  for (const salida of ['Tengo un código', 'Me preparo solo', 'Tengo profe, pero todavía no el código']) await expect(page.getByRole('button', { name: salida, exact: true })).toBeVisible()
  await tabHasta(page, page.getByRole('button', { name: 'Tengo un código', exact: true }), '«Tengo un código»')
  await page.keyboard.press('Enter')

  await expect(page.getByRole('heading', { name: '¿Tu profe te pasó un código?' })).toBeFocused({ timeout: 30_000 })
  await auditar(page, 'Bienvenida · 2 de 3')
  const campo = page.getByRole('textbox', { name: /^Código del grupo/ })
  await tabHasta(page, campo, 'el campo del código')
  await page.keyboard.type('ZZZ999')
  await page.keyboard.press('Enter')
  await expect(page.getByText('No encontramos ningún grupo con ese código.').first()).toBeVisible({ timeout: 30_000 })
  await auditar(page, 'Bienvenida · 2 de 3 con el código rechazado')
  await campo.press('ControlOrMeta+a')
  await page.keyboard.type(grupo.codigo)
  await page.keyboard.press('Enter')

  await page.waitForURL(new RegExp(`/aula/${grupo.codigo}`), { timeout: 60_000 })
  await esperarHidratacion(page)
  await auditar(page, 'El link del grupo, con cuenta')
  await tabHasta(page, page.getByRole('button', { name: /^Entrar al (grupo|curso)/ }), '«Entrar al grupo»')
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/aulas/, { timeout: 60_000 })
  // EQC1.7: quedó como alumna, sin que se lo vuelvan a preguntar.
  await expect(contenido(page).getByRole('heading', { name: 'Mis tareas', level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('heading', { name: '¿Cómo entrás?' })).toHaveCount(0)
  await page.goto(`/aula/${grupo.codigo}`)
  await expect(page.getByRole('link', { name: 'Ir a mis tareas' })).toBeVisible({ timeout: 30_000 })
  await auditar(page, 'El link del grupo, ya adentro')
})

test('la explicación y la revancha en una tarea: axe, y con Esc el foco vuelve al botón', async ({ browser }) => {
  const alumna = await alumnaConCuenta(browser, sql, SUFIJO, 'Lucía', grupo.codigo)
  ids.push(alumna.id)
  contextos.push(alumna.contexto)
  const page = await alumna.contexto.newPage()
  await page.setViewportSize({ width: 1280, height: 844 })
  await page.route('**/api/explain-error', (r) => r.fulfill({ json: { explanation: 'Explicación simulada: sumaste los denominadores. Llevá todo al mismo denominador.' } }))
  await page.route('**/api/quiz/revancha', (r) =>
    r.fulfill({
      json: {
        question: { id: 'rev-1', type: 'multiple_choice', topic: 't1', topicName: TEMAS.bien, question: '¿Cuál es equivalente a 1/2?', options: ['2/4', '2/3', '1/4', '3/4'], correctAnswer: 0, explanation: 'Se multiplica arriba y abajo por 2.' },
      },
    }),
  )
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  await contenido(page).getByRole('listitem').filter({ hasText: grupo.materia }).first().getByRole('button', { name: /^(Empezar tarea|Hacer otro intento)(:|$)/ }).click()
  const capa = page.getByRole('dialog', { name: /cuestionario/i }).first()
  await expect(capa.getByRole('radio').first()).toBeVisible({ timeout: 60_000 })
  // En los datos de `az-ayudas` la correcta es la primera: la segunda está mal.
  await capa.getByRole('radio').nth(1).click()
  await capa.getByRole('button', { name: /^Verificar/ }).click()
  const explicar = capa.getByRole('button', { name: /^Explicar con IA/ }).first()
  await tabHasta(page, explicar, '«Explicar con IA»')
  await page.keyboard.press('Enter')
  // Por su nombre: la capa del cuestionario también es un diálogo, y puede mostrar el mismo texto.
  const ventana = page.getByRole('dialog', { name: 'Explicación paso a paso' })
  await expect(ventana.getByText(/Explicación simulada/)).toBeVisible({ timeout: 30_000 })
  await auditar(page, 'La explicación abierta')
  await page.keyboard.press('Escape')
  await expect(ventana).toHaveCount(0)
  await expect(explicar, 'al cerrar la explicación el foco vuelve al botón').toBeFocused()

  await page.keyboard.press('Enter')
  const revancha = page.getByRole('button', { name: /^Tomarme la revancha/ })
  if (await revancha.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)) {
    await tabHasta(page, revancha, '«Tomarme la revancha»')
    await page.keyboard.press('Enter')
    const verificar = page.getByRole('button', { name: 'Verificar Revancha' })
    await expect(verificar).toBeVisible({ timeout: 30_000 })
    await auditar(page, 'La revancha abierta')
    await page.keyboard.press('Escape')
    await expect(verificar).toHaveCount(0)
    await expect(explicar, 'al cerrar la revancha el foco vuelve al botón').toBeFocused()
  } else {
    test.info().annotations.push({ type: 'revancha', description: 'No se ofrece en esta tarea: no se auditó.' })
  }
})

test('Practicar con un tema a la vista: axe, y la cuenta no es de la alumna', async ({ browser }) => {
  const alumna = await alumnaConCuenta(browser, sql, SUFIJO, 'Vera', grupo.codigo)
  ids.push(alumna.id)
  contextos.push(alumna.contexto)
  const page = await alumna.contexto.newPage()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/practicar')
  await saltearPrimeraVez(page)
  await expect(contenido(page).getByText(TEMAS.bien).first()).toBeVisible({ timeout: 60_000 })
  await auditar(page, 'Practicar')
  await contenido(page).getByText(TEMAS.bien).first().click()
  await auditar(page, 'Practicar con un tema elegido')
  // `/cuenta` es solo del docente (app/(app)/cuenta/page.tsx): a la alumna la devuelve a sus tareas, así que no hay nada que auditar ahí.
  await page.goto('/cuenta')
  await expect(page).toHaveURL(/\/aulas$/, { timeout: 60_000 })
})
