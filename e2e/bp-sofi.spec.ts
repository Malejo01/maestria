import { expect, test } from '@playwright/test'
import { ALUMNA, entrarComo, IA_REAL, marca, sqlDeStaging } from './ayudas'
import { guardarMedidas, hastaLaPrimeraPregunta, responderConDevolucion, responderSinDevolucion, segundos, vigilar } from './bp-ayudas'
import { AUTODIDACTA, TRABAJO_PRACTICO } from '../lib/textos'
import { carpetaDeCapturas } from './capturas'

/**
 * BP2 · Sofi (17), de punta a punta y con IA REAL (Haiku genera, Sonnet verifica). Cuesta unos USD 0,35.
 * Solo corre con `BP_IA_REAL=1` (sin la bandera se saltea: nada de gastar por error).
 *
 *   BP_IA_REAL=1 npx playwright test e2e/bp-sofi.spec.ts --workers=1 --reporter=line
 *
 *   1. «Me preparo solo» sin declarar que es mayor de 18 (BO2): no hay casilla.
 *   2. Su materia (la lectura del programa la prueba Agus; acá se crea por la API que usa la pantalla).
 *   3. Diagnóstico sin nota, práctica de hoy y un trabajo práctico, todo con la IA real.
 *   4. Llega al pago del pase y ve «Soy mayor de 18 o un adulto responsable paga» (el resumen y el checkout, simulados: no se paga).
 *
 * Datos: la alumna del seed (`stg-demo-sofia`) y una materia «E2E · BP …» que borra `limpiar-staging`.
 * Medidas, en `docs/capturas/bp/sofi/medidas.json`.
 */
const SOFIA_ID = 'stg-demo-sofia'
const VIEWPORT = { width: 390, height: 844 }
const UNIDADES = [
  { name: 'Unidad 1: La célula', topics: [{ name: 'Estructura de la célula' }, { name: 'Membrana y transporte' }, { name: 'Organelas' }] },
  { name: 'Unidad 2: Genética', topics: [{ name: 'ADN y genes' }, { name: 'Herencia mendeliana' }] },
]

test.use({ viewport: VIEWPORT, locale: 'es-AR', video: 'on' })
test.skip(!IA_REAL, 'Con IA real: correr con BP_IA_REAL=1')

test('BP · Sofi (17): sin declarar, diagnóstico sin nota, práctica, TP y la declaración al pagar (IA real)', async ({ page }) => {
  test.setTimeout(900_000)
  const t0 = Date.now()
  const { consola, cincoXX } = vigilar(page)
  const medidas: Record<string, unknown> = { persona: 'Sofi (17)', ancho: VIEWPORT.width, iaReal: true }
  const foto = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`bp/sofi/${nombre}-390.png`) })

  await entrarComo(page, ALUMNA)
  const sql = await sqlDeStaging()
  await sql`UPDATE users SET mayor_de_18_el = NULL WHERE id = ${SOFIA_ID}`

  // 1 · Entra sola: sin casilla de 18.
  await page.goto('/autodidacta')
  await expect(page.getByRole('heading', { name: AUTODIDACTA.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByText(/mayores? de 18/i)).toHaveCount(0)
  await foto('01-entrada-sin-declarar')

  // 2 · Su materia.
  const nombre = `E2E · BP Biología ${marca()}`
  const creada = await page.request.post('/api/autodidacta/materias', {
    data: { nombre, fechaExamen: new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10), unidades: UNIDADES, area: 'ciencias_naturales' },
  })
  expect(creada.status(), await creada.text()).toBe(200)
  const materia = Number((await creada.json()).id)
  await page.goto(`/autodidacta/${materia}`)
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible({ timeout: 60_000 })

  // 3a · Diagnóstico: sin nota.
  let t = Date.now()
  await page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click({ timeout: 90_000 }) // la app avisa «puede tardar hasta medio minuto»: el plazo por defecto (20 s) es menor
  medidas.segundosHastaLaPrimeraPreguntaDelDiagnostico = await hastaLaPrimeraPregunta(page, t)
  medidas.preguntasDelDiagnostico = await responderSinDevolucion(page)
  await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()
  await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 60_000 })
  expect(await page.locator('main').innerText(), 'el diagnóstico no lleva nota').not.toMatch(/\bnota\s*:?\s*\d|\b\d+\s*\/\s*10\b|\bAprobado\b/i)
  await foto('02-plan-sin-nota')

  // 3b · Práctica de hoy.
  t = Date.now()
  await page.getByRole('button', { name: /^Práctica de hoy/ }).click()
  medidas.segundosHastaLaPrimeraPreguntaDeLaPractica = await hastaLaPrimeraPregunta(page, t)
  medidas.preguntasDeLaPractica = await responderConDevolucion(page)
  await page.getByRole('link', { name: AUTODIDACTA.volverAMiPlan }).click()
  await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 60_000 })

  // 3c · Trabajo práctico de la Unidad 1. Sofía arrastra usos del seed y la práctica de arriba ya contó: se dejan en cero las prácticas
  // de ESTA materia («E2E · BP …») para no chocar con «pedí el pase» (el tope gratis se prueba en autodidacta-pase.spec.ts).
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${SOFIA_ID} AND program_id = ${materia} AND tipo = 'practica'`
  const bloque = page.locator('[data-practicar-a-medida]')
  await bloque.scrollIntoViewIfNeeded()
  await bloque.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
  await bloque.getByRole('button', { name: AUTODIDACTA.practicar.trabajoPractico, exact: true }).click()
  t = Date.now()
  await bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP }).click()
  await expect(page.getByRole('heading', { name: TRABAJO_PRACTICO.titulo, level: 2 })).toBeVisible({ timeout: 180_000 })
  medidas.segundosHastaLasConsignas = segundos(t)
  const consignas = page.getByRole('textbox', { name: /^Consigna \d+ de \d+/ })
  const cuantas = await consignas.count()
  expect(cuantas).toBeGreaterThan(0)
  for (let i = 0; i < cuantas; i++) await consignas.nth(i).fill('La célula es la unidad básica de los seres vivos: tiene membrana, citoplasma y material genético, y de ahí salen las funciones de nutrición y reproducción.')
  t = Date.now()
  await page.getByRole('button', { name: TRABAJO_PRACTICO.entregar }).click()
  await expect(page.getByRole('heading', { name: TRABAJO_PRACTICO.devolucionTitulo })).toBeVisible({ timeout: 180_000 })
  medidas.segundosHastaLaDevolucionDelTP = segundos(t)
  expect(await page.locator('section[aria-labelledby="tp-devolucion"]').innerText(), 'la devolución no lleva nota').not.toMatch(/\bnota\s*:?\s*\d|\b\d+(?:[.,]\d+)?\s*\/\s*10\b|\b\d+\s*puntos?\b/i)
  await foto('03-devolucion-del-tp')

  // 4 · Al pagar el pase: la declaración. Resumen y checkout simulados (no se paga).
  let cuerpoDelCheckout: Record<string, unknown> | null = null
  await page.route('**/api/pagos/resumen', (ruta) =>
    ruta.fulfill({
      json: { conCheckout: true, codigo: null, cobro: { descripcion: 'Pase por materia · ficticio', montoLista: 6000, monto: 6000, dias: 0, pedido: { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia } } },
    }),
  )
  await page.route('**/api/pagos/checkout', (ruta) => {
    cuerpoDelCheckout = JSON.parse(ruta.request().postData() ?? '{}')
    return ruta.fulfill({ status: 409, json: { error: 'simulado: no se paga' } })
  })
  await page.goto(`/precios/pagar?plan=pase_alumno&forma=pase&cantidad=1&materia=${materia}`)
  const declaracion = page.getByRole('checkbox', { name: 'Soy mayor de 18 o un adulto responsable paga.' })
  await expect(declaracion).toBeVisible({ timeout: 60_000 })
  const pagar = page.getByRole('button', { name: 'Pagar con Mercado Pago' })
  await expect(pagar).toBeDisabled()
  await foto('04-pago-con-la-declaracion')
  await declaracion.check()
  await expect(pagar).toBeEnabled()
  await pagar.click()
  await expect.poll(() => cuerpoDelCheckout).not.toBeNull()
  expect(cuerpoDelCheckout).toMatchObject({ plan: 'pase_alumno', declaracionAdulto: true })

  medidas.segundosTotales = segundos(t0)
  medidas.erroresDeConsola = consola
  medidas.respuestas5xx = cincoXX
  guardarMedidas('sofi', medidas)
  expect(cincoXX, 'respuestas 5xx').toEqual([])
})
