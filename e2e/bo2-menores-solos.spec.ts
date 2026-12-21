import { expect, test } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, marca, sqlDeStaging } from './ayudas'

/**
 * BO2 · Sofi (17) se prepara sola, sin declarar que es mayor de 18: ni con el
 * link de /preparar con código ni sin él. La declaración «Soy mayor de 18 o un
 * adulto responsable paga» aparece recién en el pago del pase. Datos ficticios;
 * el resumen y el checkout van simulados para no depender de Mercado Pago.
 */
// CP5 · CQ2: una alumna nueva por test (Sofía ya está en el tope de materias); se borra al final.
let SOFIA_ID = ''
const creadas: string[] = []
test.afterAll(async () => {
  for (const id of creadas) await borrarAlumnaNueva(id)
})
const UNIDADES = [{ name: 'Unidad 1: Mercados', topics: [{ name: 'Oferta y demanda' }, { name: 'Elasticidad' }] }]

const PEDIDO = { plan: 'pase_alumno', forma: 'pase', cantidad: 1 }
const resumenConPago = (materia: number) => ({
  conCheckout: true,
  cobro: { descripcion: 'Pase por materia · ficticio', montoLista: 6000, monto: 6000, dias: 0, pedido: { ...PEDIDO, materia } },
  codigo: null,
})

async function sinDeclaracion(page: import('@playwright/test').Page) {
  await expect(page.getByRole('heading', { name: 'Me preparo solo para un examen', level: 1 })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByText(/Antes de empezar/)).toHaveCount(0)
  await expect(page.getByText(/mayores? de 18/i)).toHaveCount(0)
  // Entra directo al formulario de la materia.
  await expect(page.locator('input[type="file"]')).toBeAttached()
}

for (const caso of [
  { nombre: 'sin código', entrada: '/autodidacta' },
  { nombre: 'con código del link de /preparar', entrada: '/preparar?codigo=BO2-FICTICIO' },
]) {
  test(`BO2 · Sofi (17) entra sola ${caso.nombre}: no declara nada, y al pagar el pase le aparece la declaración`, async ({ page }) => {
    test.setTimeout(120_000)
    SOFIA_ID = await alumnaNueva(page, 'bo2')
    creadas.push(SOFIA_ID)
    // Como una alumna que nunca declaró nada.
    const sql = await sqlDeStaging()
    await sql`UPDATE users SET mayor_de_18_el = NULL WHERE id = ${SOFIA_ID}`

    await page.goto(caso.entrada)
    await expect(page).toHaveURL(/\/autodidacta/)
    await sinDeclaracion(page)

    // Crea su materia sin declarar (el servidor ya no lo exige).
    const creada = await page.request.post('/api/autodidacta/materias', {
      data: { nombre: `E2E · BO2 ${marca()}`, fechaExamen: new Date(Date.now() + 12 * 86_400_000).toISOString().slice(0, 10), unidades: UNIDADES },
    })
    expect(creada.status()).toBe(200)
    const materia = Number((await creada.json()).id)
    await page.goto(`/autodidacta/${materia}`)
    await expect(page.getByRole('checkbox')).toHaveCount(0)

    // Al pagar el pase: la declaración, y el botón espera la tilde.
    let cuerpoDelCheckout: Record<string, unknown> | null = null
    await page.route('**/api/pagos/resumen', (ruta) => ruta.fulfill({ json: resumenConPago(materia) }))
    await page.route('**/api/pagos/checkout', (ruta) => {
      cuerpoDelCheckout = JSON.parse(ruta.request().postData() ?? '{}')
      return ruta.fulfill({ status: 409, json: { error: 'simulado' } })
    })
    await page.goto(`/precios/pagar?plan=pase_alumno&forma=pase&cantidad=1&materia=${materia}`)
    const declaracion = page.getByRole('checkbox', { name: 'Soy mayor de 18 o un adulto responsable paga.' })
    await expect(declaracion).toBeVisible({ timeout: 30_000 })
    const pagar = page.getByRole('button', { name: 'Pagar con Mercado Pago' })
    await expect(pagar).toBeDisabled()
    await declaracion.check()
    await expect(pagar).toBeEnabled()
    await pagar.click()
    await expect.poll(() => cuerpoDelCheckout).not.toBeNull()
    expect(cuerpoDelCheckout).toMatchObject({ plan: 'pase_alumno', declaracionAdulto: true })
  })
}
