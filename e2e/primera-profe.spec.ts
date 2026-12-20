import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { entrarConId, marca, MODO_PRACTICO, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { PRIMEROS_PASOS } from '../lib/textos'
import { sinPrimeraVez } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * AM11 · La primera profe, de punta a punta en el celular (390 px).
 *
 * «Docente nueva, primera vez», con la IA simulada en el navegador (USD 0): la
 * generación responde por el stream NDJSON de AM1 (contrato de
 * lib/stream-generacion.ts, una línea por evento) y, sin ese encabezado, como
 * siempre; «Rehacer» también está simulado.
 *
 *   1. registro de desarrollo (un docente nuevo, sin rol)      9. «Listo: guardar»
 *   2. «Tus primeros pasos», «0 de 5»                          10. «Mandar la tarea»
 *   3. «Mostrame dónde» del paso 1 + «Entendido»               11. la alumna (invitada) responde la tarea y practica
 *   4. la materia de ejemplo (y se borra)                      12. la ficha de la alumna
 *   5. agregar un alumno                                       13. la lista en «5 de 5»
 *   6. generar: enfoque, «+» y «Generar»                       14. «Algo no anduvo» visible y se abre
 *   7. «Revisá tu cuestionario»: llegan las preguntas
 *   8. editar una y rehacer otra
 *
 * Sobre el paso 4: la materia de ejemplo NO cuenta para «Tus primeros pasos»
 * (lib/onboarding-docente-server.ts), así que para llegar a «5 de 5» la profe,
 * después de verla, la borra y crea su materia de verdad (paso 4b).
 *
 * TOQUES de la docente (cada clic o cada campo que escribe cuenta uno; los
 * cuenta el propio spec con `toque()` y los deja en
 * docs/capturas/am11/toques.json). Estimación por tramo:
 *   rol «Soy docente» y modalidad 2 · mostrame dónde + Entendido 2 · ejemplo (abrir, elegir,
 *   borrar ×2) 4 · materia propia 11 · «+ Alumno» (abrir, nombre, agregar,
 *   cerrar) 4 · ir a materias 1 · generar (Crear cuestionario, unidad, Generar
 *   cuestionario, enfoque, «5 preguntas», «+», Generar) 7 · editar (Editar,
 *   enunciado, Aplicar) 3 · rehacer 1 · guardar 1 · asignar 1 · mandar 1 · ir a la
 *   ficha 2 · reportar 1  41 toques (medidos en la corrida).
 *
 * [BLOQUEADO EN EL CI DE GITHUB] Necesita `npm run dev:staging` (ingreso de
 * desarrollo y base de staging). Se corre a mano:
 *
 *   npx playwright test e2e/primera-profe.spec.ts
 *
 * Deja el video en docs/capturas/am11/primera-profe.webm y una captura por
 * paso en docs/capturas/am11/. Usa un docente propio y nuevo en cada corrida
 * (`stg-am11-…`, @staging.invalid) y lo borra, con todo lo que creó, al final.
 */
const DIR = carpetaDeCapturas('am11')
const VIEWPORT = { width: 390, height: 844 }
const sello = marca()
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-am11-${SUFIJO}`
const MATERIA = `E2E · AM11 Geografía ${sello}`
const ALUMNO = `E2E · Alumna AM11 ${sello}`
const CANTIDAD = 6 // «5 preguntas» y un «+»

test.use({ viewport: VIEWPORT, video: { mode: 'on', size: VIEWPORT } })

let toques = 0
async function toque(objetivo: Locator) {
  toques++
  await objetivo.click()
}
/**
 * AN3: en el inicio «Tus primeros pasos» llega plegada, con un botón que dice cuántos van. Se
 * despliega si hace falta; si la lista ya no corresponde (los cinco hechos), no hay botón y sigue.
 */
async function desplegarPrimerosPasos(page: Page) {
  const boton = page.getByRole('button', { name: /Tus primeros pasos/ })
  try {
    await boton.waitFor({ state: 'visible', timeout: 20_000 })
  } catch {
    return
  }
  if ((await boton.getAttribute('aria-expanded')) === 'false') await toque(boton)
}

async function escribir(objetivo: Locator, texto: string) {
  toques++
  await objetivo.fill(texto)
}
async function foto(page: Page, numero: number, nombre: string) {
  await page.screenshot({ path: `${DIR}/${String(numero).padStart(2, '0')}-${nombre}.png` })
}

/**
 * La generación simulada por el camino del stream (AM1): con
 * `Accept: application/x-ndjson`, líneas inicio → pregunta × N → fin; sin él,
 * `{ questions }` como siempre.
 */
async function simularGeneracionConStream(page: Page) {
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { questionCount?: number } | null
    const cantidad = Number(pedido?.questionCount) || 5
    const preguntas = preguntasSimuladas(cantidad)
    const acepta = (ruta.request().headers()['accept'] ?? '').toLowerCase()
    if (acepta.includes('application/x-ndjson')) {
      const lineas = [
        { tipo: 'inicio', total: cantidad },
        ...preguntas.map((pregunta, indice) => ({ tipo: 'pregunta', id: `q-e2e-${indice + 1}`, indice, pregunta: { ...pregunta, id: `q-e2e-${indice + 1}` } })),
        { tipo: 'fin', recibidas: cantidad, faltan: 0 },
      ]
      await ruta.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lineas.map((l) => `${JSON.stringify(l)}\n`).join('') })
      return
    }
    await ruta.fulfill({ json: { questions: preguntas } })
  })
}

/** Responde la pregunta en pantalla (primera opción) y avanza; en el celular el botón de abajo es fijo. */
async function responderEnElCelular(pagina: Page, numero: number) {
  await pagina.getByRole('radio').first().click()
  const verificar = pagina.getByRole('button', { name: /^Verificar/ })
  if (await verificar.isVisible({ timeout: 1_500 }).catch(() => false)) await verificar.click()
  const siguiente = pagina.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first()
  await expect(siguiente).toBeVisible({ timeout: 15_000 })
  console.log(`[AM11] pregunta ${numero}: botón «${await siguiente.innerText()}»`)
  await siguiente.click()
}

test.afterEach(async ({ page }) => {
  // El video se cierra con la página: se copia a su lugar de siempre.
  mkdirSync(DIR, { recursive: true })
  const video = page.video()
  await page.close()
  if (video) await video.saveAs(`${DIR}/primera-profe.webm`).catch(() => {})
})

test('AM11 · la primera profe, de punta a punta en el celular', async ({ page, browser }) => {
  test.setTimeout(600_000)
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlDeStaging()
  let invitadaId = ''
  let contextoInvitada: Awaited<ReturnType<typeof browser.newContext>> | null = null

  try {
    // ── 1 · Registro de desarrollo: una docente nueva, sin rol ──────────────
    await sql`
      INSERT INTO users (id, email, name, created_at, updated_at)
      VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba AM11', NOW(), NOW())
    `
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
      await boton.click()
    })
    await simularGeneracionConStream(page)
    await page.route('**/api/teacher/quizzes/*/regenerate-question', async (ruta) => {
      await ruta.fulfill({
        json: {
          question: {
            ...preguntasSimuladas(1)[0],
            id: 'q-e2e-rehecha',
            question: 'Pregunta rehecha por MaestrIA: ¿cuánto es 3 + 3?',
            options: ['6', '7', '8', '9'],
            correctAnswer: 0,
          },
        },
      })
    })
    await page.goto('/')
    await entrarConId(page, DOCENTE_ID)
    await page.goto('/')
    const soyDocente = page.getByRole('button', { name: /Soy docente/ })
    if (await soyDocente.isVisible({ timeout: 10_000 }).catch(() => false)) await toque(soyDocente)
    // AC1: «¿Cómo das clases?»: la docente nueva elige su modalidad antes de entrar al panel.
    const particular = page.getByRole('radio', { name: /Doy clases particulares/ })
    if (await particular.isVisible({ timeout: 15_000 }).catch(() => false)) {
      await foto(page, 0, 'como-das-clases')
      await toque(particular)
    }
    await page.waitForURL(/\/teacher/, { timeout: 60_000 })
    await foto(page, 1, 'entrada-docente-nueva')

    // ── 2 · «Tus primeros pasos», «0 de 5» ──────────────────────────────────
    // AN3: en el inicio la lista llega plegada: se despliega con su botón (se recuerda en este navegador).
    await desplegarPrimerosPasos(page)
    const lista = page.locator('[data-arranque="lista"]')
    await expect(lista).toBeVisible({ timeout: 60_000 })
    // LS103: la lista lleva su título y la barra dice cuántos van (ya no hay un «N de 5» escrito).
    await expect(lista.getByText(PRIMEROS_PASOS.titulo, { exact: true })).toBeVisible()
    await expect(lista.getByRole('progressbar', { name: PRIMEROS_PASOS.etiqueta })).toHaveAttribute('aria-valuetext', PRIMEROS_PASOS.progresoAria(0, 5))
    await foto(page, 2, 'tus-primeros-pasos-0-de-5')

    // ── 3 · «Mostrame dónde» en el paso 1: el globo y «Entendido» ──────────
    await toque(lista.getByRole('button', { name: /^Mostrame dónde: Cargá tu temario/ }))
    await page.waitForURL(/seccion=materias/)
    const globo = page.getByRole('dialog', { name: 'Guía paso a paso' })
    await expect(globo).toBeVisible()
    await foto(page, 3, 'mostrame-donde-el-globo')
    await toque(globo.getByRole('button', { name: 'Listo' }))
    await expect(globo).toBeHidden()

    // ── 4 · La materia de ejemplo (se mira y se borra) ──────────────────────
    await page.goto('/teacher')
    await toque(page.getByRole('button', { name: 'Probar con una materia de ejemplo' }))
    await toque(page.getByRole('dialog').getByRole('button', { name: 'Antropología' }))
    await page.waitForURL(/\/teacher\/grupos\/\d+/, { timeout: 60_000 })
    await expect(page.getByText('Camila Ríos').first()).toBeVisible({ timeout: 30_000 })
    await foto(page, 4, 'materia-de-ejemplo')
    await page.goto('/teacher')
    const ejemplo = page.locator('[data-materia-de-ejemplo]')
    await toque(ejemplo.getByRole('button', { name: 'Borrar el ejemplo' }))
    await toque(page.getByRole('alertdialog').getByRole('button', { name: 'Borrar el ejemplo' }))  // LS444b: la confirmación es un diálogo
    await expect(ejemplo).toHaveCount(0, { timeout: 30_000 })

    // ── 4b · La materia de verdad (la de ejemplo no cuenta para los pasos) ──
    await page.goto('/teacher?seccion=materias')
    await toque(page.getByRole('button', { name: 'Crear materia' }).first())
    const d = page.getByRole('dialog', { name: 'Crear materia' })
    await toque(d.getByRole('button', { name: /Nivel Secundario/ }))
    await toque(d.getByRole('button', { name: '2do Año' }))
    await toque(d.getByRole('button', { name: 'Continuar' }))
    await toque(d.getByRole('button', { name: 'Geografía', exact: true }))
    await escribir(d.getByRole('textbox', { name: 'Nombre de la materia' }), MATERIA)
    await toque(d.getByRole('button', { name: 'Continuar' }))
    // AS4: antes de elegir temas, la pregunta del archivo.
    await toque(d.getByRole('button', { name: 'No, elegir del plan oficial' }))
    await toque(d.getByRole('button', { name: /Sumar toda la unidad: Dimensión Ambiental/ }))
    await toque(d.getByRole('button', { name: 'Continuar' }))
    await escribir(d.getByRole('textbox', { name: 'Tu metodología de enseñanza' }), 'Clases con mapas y casos reales.')
    await toque(d.getByRole('button', { name: 'Crear materia' }))
    await expect(d).toBeHidden()
    await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible()
    await foto(page, 5, 'materia-propia')

    // ── 5 · Agregar un alumno ───────────────────────────────────────────────
    await page.goto('/teacher')
    // AQ2: a 390 px el «+ Alumno» de la barra se oculta en «Hoy»; el camino es el acceso grande.
    await toque(page.locator('[data-accesos-grandes]').getByRole('link', { name: 'Agregar alumno' }))
    const agregar = page.getByRole('dialog')
    await escribir(agregar.getByRole('textbox', { name: 'Nombre y apellido' }), ALUMNO)
    await toque(agregar.getByRole('button', { name: 'Agregar alumno', exact: true }))
    await expect(agregar.locator('input[readonly]')).toHaveValue(/\/aula\/[A-Z0-9]+/, { timeout: 30_000 })
    await foto(page, 6, 'alumno-agregado-con-su-link')
    toques++ // cerrar el diálogo
    await page.keyboard.press('Escape')

    // ── 6 · Generar: enfoque, «+» y «Generar» ───────────────────────────────
    await page.goto('/teacher?seccion=materias')
    toques++ // la sección «Materias»
    const tarjeta = page
      .locator('div')
      .filter({ has: page.getByText(MATERIA, { exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Crear cuestionario' }) })
      .last()
    await toque(tarjeta.getByRole('button', { name: 'Crear cuestionario' }))
    await toque(page.getByRole('button', { name: /Unidad 1:/ }).first())
    await toque(page.getByRole('button', { name: /^Generar cuestionario/ }))
    await toque(page.getByRole('radio', { name: MODO_PRACTICO }))
    await toque(page.getByRole('button', { name: '5 preguntas', exact: true }))
    await toque(page.getByRole('button', { name: 'Una pregunta más' }))
    await expect(page.getByRole('spinbutton', { name: 'Cantidad de preguntas' })).toHaveValue(String(CANTIDAD))
    await foto(page, 7, 'generar-enfoque-y-cantidad')
    await toque(page.getByRole('button', { name: new RegExp(`^Generar ${CANTIDAD} preguntas`) }))

    // ── 7 · Las preguntas llegan: «Revisá tu cuestionario» ──────────────────
    await expect(page.getByRole('heading', { name: `Revisá tu cuestionario (${CANTIDAD})` })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText('Pregunta de prueba 1', { exact: false }).first()).toBeVisible()
    await expect(page.getByText(`Pregunta de prueba ${CANTIDAD}`, { exact: false }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mandar la tarea', exact: true })).toHaveCount(0)
    await foto(page, 8, 'revisa-tu-cuestionario')

    // ── 8 · Editar una y rehacer otra ───────────────────────────────────────
    await toque(page.getByRole('button', { name: 'Editar la pregunta 1' }))
    await escribir(page.getByRole('textbox', { name: 'Enunciado' }), 'Pregunta editada por la profe: ¿cuánto es 2 + 2?')
    await toque(page.getByRole('button', { name: 'Aplicar cambios' }))
    await expect(page.getByText('Pregunta editada por la profe', { exact: false })).toBeVisible()
    await toque(page.getByRole('button', { name: 'Rehacer la pregunta 2' }))
    await expect(page.getByText('Pregunta rehecha por MaestrIA', { exact: false })).toBeVisible({ timeout: 30_000 })
    await foto(page, 9, 'editada-y-rehecha')

    // ── 9 · «Listo: guardar»  ·  10 · «Mandar la tarea» ──────────────────
    await toque(page.getByRole('button', { name: 'Listo: guardar' }))
    await expect(page.getByRole('button', { name: 'Mandar la tarea', exact: true })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('button', { name: 'Probarlo yo' })).toBeVisible()
    await foto(page, 10, 'guardado')
    await toque(page.getByRole('button', { name: 'Mandar la tarea', exact: true }))
    const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
    await expect(mandar).toBeVisible({ timeout: 30_000 })
    await foto(page, 11, 'asignar-a-un-grupo')
    await toque(mandar.getByRole('button', { name: 'Mandar la tarea' }))
    // AU6c: con un solo alumno en la materia (particular) dice «para <nombre>», no «en el grupo».
    await expect(page.getByRole('heading', { name: /^La tarea ya está (en el (grupo|curso)|para .+)\.$/ })).toBeVisible({ timeout: 60_000 })
    const link = await page.getByRole('dialog').getByText(/\/aula\/[A-Z0-9]+/).first().textContent()
    const codigo = link?.match(/\/aula\/([A-Z0-9]+)/)?.[1] ?? ''
    expect(codigo, 'el código del grupo').toMatch(/^[A-Z0-9]{4,}$/)
    await foto(page, 12, 'tarea-mandada-con-el-link')
    await page.keyboard.press('Escape')

    // ── 11 · La alumna entra por el código, responde y practica (sin pista: ver HALLAZGO) ─────────────────
    contextoInvitada = await browser.newContext({ viewport: VIEWPORT })
    // AZ1: la guía de la primera vez tapa «Empezar tarea»: este recorrido no la prueba.
    await sinPrimeraVez(contextoInvitada)
    const alumna = await contextoInvitada.newPage()
    await simularGeneracionConStream(alumna)
    await alumna.goto(`/aula/${codigo}`)
    // La docente ya la anotó con su nombre: al llegar toca «Soy …» (no escribe nada).
    await alumna.getByRole('button', { name: new RegExp(`^Soy ${ALUMNO}`) }).click()
    await alumna.waitForURL(/\/aulas/)
    invitadaId = ((await (await alumna.request.get('/api/student/viewer')).json()) as { id: string }).id
    await alumna.getByRole('listitem').filter({ hasText: MATERIA }).first().getByRole('button', { name: 'Empezar tarea' }).click()
    for (let i = 1; i <= CANTIDAD; i++) {
      await expect(alumna.getByText(new RegExp(`^${i}/${CANTIDAD}$`))).toBeVisible({ timeout: 30_000 })
      await responderEnElCelular(alumna, i)
    }
    await expect(alumna.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
    await alumna.screenshot({ path: `${DIR}/13-invitada-termino-la-tarea.png` })
    // La práctica extra arranca: «Practicar otra vez con preguntas nuevas».
    await alumna.getByRole('button', { name: 'Practicar otra vez con preguntas nuevas' }).click()
    await expect(alumna.getByText(/^1\/5$/)).toBeVisible({ timeout: 60_000 })
    // HALLAZGO AM11: el pedido era «la invitada responde con una pista», pero la pista es sólo para quien
    // tiene cuenta (components/quiz-pista.tsx: `status !== 'authenticated'` → null). A una invitada no se le
    // ofrece. Se deja asentado el comportamiento actual; si se decide ofrecérsela, se cambia por un clic en
    // «Pedir una pista» y la ruta simulada de `/api/quiz/pista`.
    await expect(alumna.getByRole('button', { name: 'Pedir una pista' })).toHaveCount(0)
    await alumna.screenshot({ path: `${DIR}/14-invitada-practica-sin-pista-por-no-tener-cuenta.png` })

    // ── 12 · La ficha de la alumna ──────────────────────────────────────────
    await page.goto('/teacher?seccion=alumnos&vista=alumnos')
    toques++ // la sección «Alumnos»
    await toque(page.getByText(ALUMNO).first())
    await page.waitForURL(/\/teacher\/alumnos\//, { timeout: 60_000 })
    await expect(page.getByRole('heading', { name: ALUMNO }).first()).toBeVisible()
    await expect(page.locator('main')).toContainText(MATERIA)
    await foto(page, 15, 'ficha-de-la-alumna')

    // ── 13 · «Tus primeros pasos» en 5 de 5 ─────────────────────────────────
    await expect
      .poll(
        async () => {
          const res = await page.request.get('/api/teacher/onboarding')
          const cuerpo = (await res.json().catch(() => null)) as { onboarding?: { cantidadHechos?: number } } | null
          return cuerpo?.onboarding?.cantidadHechos ?? -1
        },
        { timeout: 60_000 },
      )
      .toBe(5)
    await page.goto('/teacher')
    await desplegarPrimerosPasos(page)
    // Con los cinco hechos la lista se felicita (una vez) y se va; si todavía está, marca «5 de 5».
    await expect(page.locator('[data-arranque="listo"]').or(page.getByText('5 de 5', { exact: true }))).toBeVisible({ timeout: 60_000 })
    await foto(page, 16, 'primeros-pasos-5-de-5')

    // ── 14 · «Algo no anduvo»: visible y se abre ────────────────────────────
    const reportar = page.getByRole('button', { name: /Reportar un problema|Algo no anduvo/ }).first()
    await expect(reportar).toBeVisible()
    await foto(page, 17, 'algo-no-anduvo-visible')
    await toque(reportar)
    await expect(page.getByRole('dialog', { name: 'Reportar un problema' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Descripción del problema' })).toBeVisible()
    await foto(page, 18, 'algo-no-anduvo-abierto')

    writeFileSync(`${DIR}/toques.json`, JSON.stringify({ toquesDeLaDocente: toques }, null, 1))
    console.log(`[AM11] toques de la docente: ${toques}`)
  } finally {
    // Limpieza, aunque algo falle: la invitada, la materia (con sus grupos y tareas) y la docente.
    try {
      if (invitadaId) await page.request.delete(`/api/teacher/alumnos/${encodeURIComponent(invitadaId)}`)
    } catch {
      /* la página ya puede estar cerrada */
    }
    await contextoInvitada?.close().catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`.catch(() => {})
  }
})
