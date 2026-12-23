import { expect, test } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, contenido, marca, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { AUTODIDACTA, TRABAJO_PRACTICO as T } from '../lib/textos'

/**
 * BW5 · El trabajo práctico por consignas. La IA está atajada con `page.route` (no gasta): las consignas y la corrección son ficticias.
 * Recorre, a 390 y a 1280: navegación con teclado entre consignas, entregar incompleto (marca, enfoca la primera, no corrige),
 * borrador guardado y recuperado al recargar, y la entrega completa.
 *
 *   npx playwright test e2e/bw5-tp-por-consignas.spec.ts --reporter=line   (con `npm run dev:staging`)
 */
const UNIDADES = [{ name: 'Unidad 1: Los números', topics: [{ name: 'Fracciones' }, { name: 'Proporcionalidad' }] }]
const CONSIGNAS = ['Fracciones', 'Proporcionalidad'].map((tema, i) => ({
  id: `c${i + 1}`,
  tema,
  tipo: 'explicar',
  enunciado: `Consigna ficticia ${i + 1}: explicá «${tema}» con tus palabras.`,
  guia: 'Guía ficticia.',
  criterios: ['Nombra el concepto', 'Da un ejemplo'],
}))
const RESPUESTA = 'Respuesta ficticia con bastante detalle y un ejemplo de aula.'

// Una alumna nueva por corrida (Sofía ya está en el tope de materias y no dibuja el formulario); se borra al final.
let alumna = ''
const alumnas: string[] = []
test.afterAll(async () => {
  for (const id of alumnas) await borrarAlumnaNueva(id)
})

for (const ancho of [390, 1280]) {
  test(`BW5 · el TP por consignas a ${ancho} px (IA simulada)`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 900 })
    const corregir: number[] = []
    let generar = 0
    alumna = await alumnaNueva(page, `bw5-${ancho}`)
    alumnas.push(alumna)
    await simularGeneracion(page)
    await page.route('**/api/curriculum/parse-program', (r) => r.fulfill({ json: { units: UNIDADES, area: 'matematica', areaConfianza: 0.9, extractionMethod: 'ai' } }))
    await page.route('**/api/autodidacta/*/trabajo-practico', async (ruta) => {
      const pedido = ruta.request().postDataJSON() as { accion?: string }
      if (pedido.accion === 'generar') {
        generar += 1
        return ruta.fulfill({ json: { consignas: CONSIGNAS, firma: 'firma-ficticia-bw5', emitidoEn: Date.now() } })
      }
      corregir.push(1)
      return ruta.fulfill({
        json: {
          correcciones: CONSIGNAS.map((c) => ({ consignaId: c.id, tema: c.tema, nivel: 'logrado', bien: 'Bien.', falto: 'Nada.', sugerencia: 'Seguí así.' })),
          porTema: [],
        },
      })
    })

    await page.goto('/practicar')
    await page.getByRole('link', { name: new RegExp(AUTODIDACTA.entradaPracticar.titulo) }).click()
    await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })
    await page.getByLabel('Nombre de la materia', { exact: true }).fill(`E2E · BW5 ${ancho} ${marca()}`)
    await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
    await page.getByRole('button', { name: 'Crear mi materia' }).click()
    await expect(page).toHaveURL(/autodidacta\/\d+/, { timeout: 30_000 })
    const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
    const sql = await sqlDeStaging()
    await sql`UPDATE teacher_programs SET pase_hasta = CURRENT_DATE + 30 WHERE id = ${materia} AND user_id = ${alumna} AND personal = TRUE`
    await page.reload()
    await esperarHidratacion(page)

    // La práctica a medida aparece después del diagnóstico (BW4: se corrige y explica en cada pregunta).
    await page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }).click()
    for (let i = 0; i < 5; i++) await responderUna(page)
    await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()
    await esperarHidratacion(page)
    const abrirElTrabajo = async () => {
      const bloque = contenido(page).locator('[data-practicar-a-medida]')
      // La práctica a medida puede venir plegada (mismo gesto que cq3): se abre si hace falta.
      const plegado = contenido(page).locator('[data-practicar-plegado]')
      if ((await plegado.count()) > 0 && (await plegado.getAttribute('open')) === null) await plegado.locator('summary').click()
      await bloque.scrollIntoViewIfNeeded()
      await bloque.getByRole('button', { name: AUTODIDACTA.practicar.trabajoPractico, exact: true }).click()
      // BW2: hay que tildar al menos un tema antes de empezar.
      await bloque.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
      await bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP }).click()
      await expect(page.getByRole('heading', { name: T.titulo, level: 1 })).toBeVisible({ timeout: 30_000 })
    }
    await abrirElTrabajo()

    const nav = page.getByRole('navigation', { name: T.navegacion })
    const boton = (n: number, estado: string) => nav.getByRole('button', { name: T.pestanaConEstado(n, estado) })
    await expect(boton(1, T.estado.sinEmpezar)).toHaveAttribute('aria-current', 'step')
    await expect(page.getByText(T.minimo(5, 0)).first()).toBeVisible()

    // Con teclado: se escribe en la 1, se pasa a la 2 con «Siguiente» y se vuelve con «Anterior».
    await page.getByRole('textbox').fill('tres palabras nomás')
    await expect(page.getByText(T.minimo(5, 3)).first()).toBeVisible()
    await expect(boton(1, T.estado.empezada)).toBeVisible()
    await page.getByRole('button', { name: T.siguiente }).focus()
    await page.keyboard.press('Enter')
    await expect(boton(2, T.estado.sinEmpezar)).toHaveAttribute('aria-current', 'step')
    await page.getByRole('button', { name: T.anterior }).focus()
    await page.keyboard.press('Enter')
    await expect(boton(1, T.estado.empezada)).toHaveAttribute('aria-current', 'step')
    await boton(2, T.estado.sinEmpezar).focus()
    await expect(boton(2, T.estado.sinEmpezar)).toBeFocused()

    // Entregar incompleto: marca cuáles faltan, mueve el foco a la primera y no corrige.
    await page.getByRole('button', { name: T.entregar }).click()
    await expect(page.getByText(T.faltanConsignas([1, 2]))).toBeVisible()
    await expect(page.getByRole('textbox')).toBeFocused()
    await expect(boton(1, T.faltaEnPestana)).toHaveAttribute('aria-current', 'step')
    expect(corregir).toHaveLength(0)

    // Borrador: se guarda a mano, y al recargar se sigue donde estaba, sin armar otra vez.
    await page.getByRole('textbox').fill(RESPUESTA)
    await page.getByRole('button', { name: T.guardarBorrador }).click()
    await expect(page.getByText(T.guardadoRecien)).toBeVisible()
    // Recargar vuelve a la materia. Con sesión, el trabajo a medias se guarda por persona (CQ3, 7 días) y la materia ofrece seguirlo: «Seguir donde estaba»
    // abre en la primera consigna sin terminar (la 2), con lo escrito en la 1.
    await page.reload()
    await esperarHidratacion(page)
    const capa = page.getByRole('dialog', { name: T.empezado.titulo })
    await expect(capa).toBeVisible({ timeout: 60_000 })
    await capa.getByRole('button', { name: T.empezado.seguir }).click()
    await expect(page.getByText(T.borradorRecuperado)).toBeVisible({ timeout: 30_000 })
    await expect(boton(2, T.estado.sinEmpezar)).toHaveAttribute('aria-current', 'step')
    await expect(page.getByRole('textbox', { includeHidden: true }).first()).toHaveValue(RESPUESTA)
    expect(generar, 'recuperar el borrador no arma consignas nuevas').toBe(1)

    // Completa la 2 y entrega.
    await boton(2, T.estado.sinEmpezar).click()
    await page.getByRole('textbox').fill(RESPUESTA)
    await page.getByRole('button', { name: T.entregar }).click()
    await expect(page.getByRole('heading', { name: T.devolucionTitulo })).toBeVisible({ timeout: 30_000 })
    expect(corregir).toHaveLength(1)
  })
}
