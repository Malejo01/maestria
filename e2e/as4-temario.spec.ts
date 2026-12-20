import { expect, test } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { WIZARD_TEMARIO } from '../lib/textos'
import { borrarTodo, crearDocente, entrarDocente } from './ar1-ayudas'

/**
 * AS4 · El temario al crear una materia, en el celular (390 × 844):
 *
 *   «Crear materia» → ... → paso del temario con «¿Tenés tu programa en un archivo?» →
 *   «No, elegir del plan oficial» → se eligen temas SIN la lista de materias (ya se eligió una) →
 *   último paso sin metodología → «Crear materia» habilitado → la materia queda creada.
 *
 * Necesita `npm run dev:staging` en la dirección de E2E_BASE:
 *
 *   npx playwright test e2e/as4-temario.spec.ts
 *
 * Docente nuevo en cada corrida (`stg-as4-…`, @staging.invalid); se borra con su materia. Sin IA.
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-as4-${SUFIJO}`
const MATERIA = `${'E2E AS4'} Geografía ${SUFIJO}`

test.use({ viewport: { width: 390, height: 844 } })

test('AS4 · la pregunta del archivo, el plan oficial sin chips de materias y la metodología opcional', async ({ page }) => {
  test.setTimeout(180_000)
  const sql = await sqlDeStaging()
  try {
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba AS4', modalidad: 'particular' })
    await entrarDocente(page, DOCENTE_ID)

    await page.goto('/teacher?seccion=materias')
    await page.getByRole('button', { name: 'Crear materia' }).first().click()
    const d = page.getByRole('dialog', { name: 'Crear materia' })
    await expect(d).toBeVisible()
    await d.getByRole('button', { name: /Nivel Secundario/ }).click()
    await d.getByRole('button', { name: '2do Año' }).click()
    await d.getByRole('button', { name: 'Continuar' }).click()
    await d.getByRole('button', { name: 'Geografía', exact: true }).click()
    await d.getByRole('textbox', { name: 'Nombre de la materia' }).fill(MATERIA)
    await d.getByRole('button', { name: 'Continuar' }).click()

    // La pregunta, con sus dos caminos, sin la lista de materias ni el plan todavía.
    await expect(d.getByText('¿Tenés tu programa en un archivo?')).toBeVisible()
    await expect(d.getByRole('button', { name: /^Sí, subirlo \(PDF, Word o foto\)/ })).toBeVisible()
    const no = d.getByRole('button', { name: 'No, elegir del plan oficial' })
    await expect(no).toBeVisible()
    // AS8b: escribir a mano es un link chico (no un acordeón), y el pie pide elegir una opción.
    await expect(d.getByRole('button', { name: 'O escribir los temas a mano' })).toBeVisible()
    await expect(d.getByRole('button', { name: /Agregar temas personalizados/ })).toHaveCount(0)
    await expect(d.getByText('Elegí una opción para seguir.')).toBeVisible()

    // «No»: el plan oficial, sin repetir los chips de materias (Geografía ya está elegida) y con las salidas.
    await no.click()
    const crearUnidad = d.getByRole('button', { name: /Sumar toda la unidad: Dimensión Ambiental/ })
    await expect(crearUnidad).toBeVisible({ timeout: 30_000 })
    await expect(d.getByRole('button', { name: 'Geografía', exact: true })).toHaveCount(0)
    await expect(d.getByRole('button', { name: '← Cambiar: subir un archivo' })).toBeVisible()
    // AS8b: los ejes arrancan plegados, con el título y «(N temas)».
    await expect(d.getByRole('button', { name: /^Dimensión Ambiental.*\(3 temas\)/ })).toHaveAttribute('aria-expanded', 'false')
    await crearUnidad.click()
    await expect(d.getByText(WIZARD_TEMARIO.tuTemario(1, 3), { exact: true })).toBeVisible()
    await d.getByRole('button', { name: 'Continuar' }).click()

    // Último paso: la metodología es opcional, se deja vacía.
    const metodologia = d.getByRole('textbox', { name: 'Tu metodología de enseñanza (opcional)' })
    await expect(metodologia).toBeVisible()
    await expect(metodologia).toHaveValue('')
    const crear = d.getByRole('button', { name: 'Crear materia' })
    await expect(crear).toBeEnabled()
    await crear.click()
    await expect(d).toBeHidden({ timeout: 30_000 })
    await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible()
  } finally {
    await borrarTodo(sql, DOCENTE_ID)
  }
})
