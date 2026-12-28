import { expect, test, type Locator, type Page } from '@playwright/test'
import { DOCENTE, entrarComo, GRUPO_LENGUA } from './ayudas'
import { saltearPrimeraVez } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * LS17 · Al cerrar un diálogo controlado (Escape o «Cerrar») el foco vuelve al botón que lo abrió, no a <body>.
 * Se abre con el teclado (Enter) y no se manda nada. En «Mandar», además, el foco inicial cae en el radio marcado.
 */
const ANCHOS = [390, 1280]

async function enfocadoEs(page: Page, esperado: Locator) {
  await expect.poll(() => esperado.evaluate((el) => el === document.activeElement), { timeout: 5_000 }).toBe(true)
}

/** Abre con Enter, cierra de las dos formas y mira el foco. `alAbrir` revisa el foco inicial. */
async function probar(page: Page, nombre: string, ancho: number, abridor: () => Locator, dialogo: string | RegExp, alAbrir?: () => Promise<void>) {
  for (const forma of ['Escape', 'Cerrar']) {
    const boton = abridor()
    await boton.scrollIntoViewIfNeeded()
    await boton.focus()
    await page.keyboard.press('Enter')
    const abierto = page.getByRole('dialog', { name: dialogo })
    await expect(abierto).toBeVisible({ timeout: 15_000 })
    if (alAbrir) await alAbrir()
    if (forma === 'Escape') await page.screenshot({ path: carpetaDeCapturas(`ls17/${nombre}-${ancho}-abierto.png`) })
    if (forma === 'Escape') await page.keyboard.press('Escape')
    else await abierto.getByRole('button', { name: 'Cerrar', exact: true }).first().click()
    await expect(abierto).toBeHidden({ timeout: 15_000 })
    await enfocadoEs(page, boton)
    await page.screenshot({ path: carpetaDeCapturas(`ls17/${nombre}-${ancho}-cerrado-con-${forma.toLowerCase()}.png`) })
  }
}

for (const ancho of ANCHOS) {
  test.describe(`LS17 · ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 844 } })

    test('«Mandar a mi curso»: foco inicial en el radio y vuelta al botón', async ({ page }) => {
      await entrarComo(page, DOCENTE)
      await saltearPrimeraVez(page)
      await page.goto('/teacher?seccion=tareas')
      // Una tarea de Lengua: es la materia con alumnos (sin alumnos el selector «A quién» no se dibuja).
      await page.getByRole('button', { name: 'Lengua', exact: true }).click()
      // El filtro se aplica al llegar las tareas: sin esperar, el primer «Mandar» podía ser el de una tarea de Geografía (sin alumnos, sin radios).
      await expect(page.getByText('Naturaleza y ambientes en Argentina')).toHaveCount(0, { timeout: 30_000 })
      const mandar = () => page.getByRole('button', { name: /^Mandar (a mi curso|de nuevo)(:| ·|$)/ }).first()
      await expect(mandar()).toBeVisible({ timeout: 30_000 })
      await probar(page, 'mandar', ancho, mandar, 'Mandar la tarea', async () => {
        const radio = page.getByRole('radio', { checked: true }).first()
        await expect(radio).toBeVisible({ timeout: 30_000 })
        await enfocadoEs(page, radio)
      })
    })

    test('LS22 · «Mandar» en una materia sin alumnos: el foco inicial va a «Mandar la tarea»', async ({ page }) => {
      await entrarComo(page, DOCENTE)
      await saltearPrimeraVez(page)
      await page.goto('/teacher?seccion=tareas')
      // Geografía (las tareas E2E) no tiene alumnos: no se dibuja «A quién» y no hay radios.
      // Hay una por cada corrida de docente-e-invitado y la más nueva puede ser de una corrida que falló antes de armar la tarea: se prueba con cada una hasta dar con una que tenga tareas.
      // Solo el «Mandar» de una tarjeta de Geografía: hasta que llega el filtro siguen a la vista las de las otras materias (con alumnos y radios).
      const mandar = () => page.getByRole('listitem').filter({ hasText: /E2E · Geografía/ }).getByRole('button', { name: /^Mandar (a mi curso|de nuevo)(:| ·|$)/ }).first()
      const geografias = page.getByRole('button', { name: /^E2E · Geografía/ })
      await expect(geografias.first()).toBeVisible({ timeout: 30_000 })
      const cuantas = await geografias.count()
      let conTareas = false
      for (let i = 0; i < cuantas && !conTareas; i++) {
        await geografias.nth(i).click()
        conTareas = await mandar().waitFor({ state: 'visible', timeout: 8_000 }).then(() => true, () => false)
      }
      expect(conTareas, 'una materia «E2E · Geografía» con una tarea para mandar').toBe(true)
      await probar(page, 'mandar-sin-alumnos', ancho, mandar, 'Mandar la tarea', async () => {
        await expect(page.getByText(/Todavía no tenés alumnos en esta materia|Este (curso|grupo) todavía no tiene alumnos/)).toBeVisible({ timeout: 30_000 })
        await expect(page.getByRole('radio')).toHaveCount(0)
        // Si la tarea ya se mandó en otra corrida, la acción principal se llama «Volver a mandar la tarea».
        await enfocadoEs(page, page.getByRole('button', { name: /^(Volver a m|M)andar la tarea$/ }))
      })
    })

    test('«Importar una lista»: vuelta al botón', async ({ page }) => {
      await entrarComo(page, DOCENTE)
      await saltearPrimeraVez(page)
      await page.goto(`/teacher/grupos/${GRUPO_LENGUA.id}?pestaña=alumnos`)
      const importar = () => page.getByRole('button', { name: 'Importar una lista', exact: true })
      await expect(importar()).toBeVisible({ timeout: 30_000 })
      await probar(page, 'importar', ancho, importar, /^Importar alumnos a/)
    })

    test('«Generar la tarea»: vuelta al botón', async ({ page }) => {
      await entrarComo(page, DOCENTE)
      await saltearPrimeraVez(page)
      await page.goto('/teacher?seccion=tareas')
      await page.getByRole('button', { name: 'Armar', exact: true }).click()
      await page.getByRole('button', { name: 'Elegir Lengua', exact: true }).click()
      await page.getByRole('button', { name: 'Mostrar temas' }).first().click()
      await page.getByText('Lenguas y variedades lingüísticas').click()
      const generar = () => page.getByRole('button', { name: /^Generar la tarea/ })
      await expect(generar()).toBeEnabled({ timeout: 15_000 })
      await probar(page, 'generar', ancho, generar, /./)
    })
  })
}
