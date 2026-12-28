import { expect, test, type Page } from '@playwright/test'
import { MODO_PRACTICO, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, guardarVideo, idDelInvitado, PREFIJO, sinPrimeraVez, simularGeneracionConStream } from './ar1-ayudas'

/**
 * AR1 · Mónica, profe particular, en el celular (390 × 844), de punta a punta con la IA simulada (USD 0):
 *
 *   1. «Ver la demo» desde el menú de la cuenta: recorre los pasos con «Siguiente» y borra el ejemplo
 *   2. su materia (el asistente, con el plan oficial) y un alumno
 *   3. generar una tarea, revisarla, guardarla y mandarla: el link `wa.me` armado y «Copiar el mensaje»
 *   4. el alumno entra por el link en OTRO contexto de navegador y responde; Mónica lo ve
 *      «rindiendo ahora» con ✓/✗ en la fila, en vivo
 *   5. el informe a la familia: arma el link y lo abre sin sesión («Lo que viene»)
 *
 * [BLOQUEADO EN EL CI DE GITHUB salvo que exista DATABASE_URL_STAGING_CI] Necesita `npm run dev:staging`:
 *
 *   npx playwright test e2e/ar1-monica.spec.ts
 *
 * Docente nueva en cada corrida (`stg-ar1-monica-…`, @staging.invalid, plan gratis de particular); se
 * borra con todo lo que creó. Video en docs/capturas/ar1/monica.webm.
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ar1-monica-${SUFIJO}`
const MATERIA = `${PREFIJO} Geografía ${SUFIJO}`
const ALUMNO = `Julieta Prueba AR1 ${SUFIJO}`
const CANTIDAD = 5

test.use({ viewport: VIEWPORT, video: { mode: 'on', size: VIEWPORT } })
test.afterEach(async ({ page }) => {
  await guardarVideo(page, 'monica')
})

/** Responde la pregunta en pantalla: la opción `indice` (0 = la correcta de la IA simulada), verifica si hace falta y avanza. */
async function responderConOpcion(pagina: Page, numero: number, indice: number) {
  await expect(pagina.getByText(new RegExp(`^${numero}/${CANTIDAD}$`))).toBeVisible({ timeout: 30_000 })
  await pagina.getByRole('radio').nth(indice).click()
  const verificar = pagina.getByRole('button', { name: /^Verificar/ })
  if (await verificar.isVisible({ timeout: 1_500 }).catch(() => false)) await verificar.click()
  const siguiente = pagina.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first()
  await expect(siguiente).toBeVisible({ timeout: 15_000 })
  await siguiente.click()
}

test('AR1 · Mónica: demo, su materia, un alumno, WhatsApp, seguimiento en vivo e informe a la familia', async ({ page, browser }) => {
  test.setTimeout(600_000)
  const sql = await sqlDeStaging()
  let alumnoId = ''
  let contextoAlumno: Awaited<ReturnType<typeof browser.newContext>> | null = null

  try {
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba AR1 Mónica', modalidad: 'particular' })
    await simularGeneracionConStream(page)
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await entrarDocente(page, DOCENTE_ID)

    // ── 1 · «Ver la demo»: al menos tres pasos con «Siguiente» ───────────────
    // C495 · Todavía sin materia: un solo camino, sin los accesos.
    await expect(page.locator('[data-sin-materia]')).toBeVisible({ timeout: 60_000 })
    await page.getByRole('button', { name: /Abrir el menú/i }).click()
    await page.getByRole('menuitem', { name: /Ver la demo/ }).click()
    const globo = page.getByRole('dialog', { name: 'Guía paso a paso' })
    await expect(globo).toBeVisible({ timeout: 90_000 })
    await expect(globo).toContainText('Esta es una materia')
    let pasos = 1
    const textos = [await globo.innerText()]
    for (let i = 0; i < 12; i++) {
      // El último paso no tiene «Siguiente» (tiene «Listo»): se corta por el «Paso N de M», no por esperar un botón.
      const [, actual, total] = textos[textos.length - 1].match(/Paso (\d+) de (\d+)/i) ?? []
      if (actual && actual === total) break
      const siguiente = globo.getByRole('button', { name: 'Siguiente', exact: true })
      await expect(siguiente).toBeVisible({ timeout: 30_000 })
      await siguiente.click()
      pasos++
      await expect(globo).toContainText(new RegExp(`Paso ${pasos} de \\d+`), { timeout: 30_000 })
      textos.push(await globo.innerText())
    }
    // AT4: un paso muestra cómo le fue a cada alumno en cada pregunta (la fila de casillas), y nadie habla de «gastar».
    expect(textos.some((t) => t.includes('Cada cuadradito es una pregunta')), `el paso de las preguntas por alumno; pasos vistos: ${JSON.stringify(textos.map((t) => t.slice(0, 90)))}`).toBe(true)
    expect(textos.some((t) => /gastar/i.test(t))).toBe(false)
    expect(pasos, 'la demo se recorre con «Siguiente» (al menos 3 pasos)').toBeGreaterThanOrEqual(3)
    // El último paso se cierra con «Listo»; el ejemplo no cuenta para el plan y se borra con un clic.
    const listo = globo.getByRole('button', { name: 'Listo', exact: true })
    if (await listo.isVisible({ timeout: 2_000 }).catch(() => false)) await listo.click()
    await expect(globo).toBeHidden()
    await page.goto('/teacher')
    // «Tu demo está lista»: se borra con «Borrar el ejemplo» (pide confirmar con un segundo toque).
    const ejemplo = page.locator('[data-materia-de-ejemplo]')
    await expect(ejemplo).toBeVisible({ timeout: 30_000 })
    await ejemplo.getByRole('button', { name: 'Borrar el ejemplo' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar el ejemplo' }).click()  // LS444b: la confirmación es un diálogo
    await expect(ejemplo).toHaveCount(0, { timeout: 60_000 })

    // ── 2 · Su materia ───────────────────────────────────────────────────────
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
    await d.getByRole('textbox', { name: 'Tu metodología de enseñanza' }).fill('Clases con mapas y casos reales.')
    await d.getByRole('button', { name: 'Crear materia' }).click()
    await expect(d).toBeHidden()
    await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible()

    // ── 3a · Un alumno ───────────────────────────────────────────────────────
    await page.goto('/teacher')
    await page.locator('[data-accesos-grandes]').getByRole('link', { name: 'Agregar alumno' }).click()
    const agregar = page.getByRole('dialog')
    await agregar.getByRole('textbox', { name: 'Nombre y apellido' }).fill(ALUMNO)
    await agregar.getByRole('button', { name: 'Agregar alumno', exact: true }).click()
    await expect(agregar.locator('input[readonly]')).toHaveValue(/\/aula\/[A-Z0-9]+/, { timeout: 30_000 })
    await page.keyboard.press('Escape')

    // ── 3b · Generar, revisar y guardar ──────────────────────────────────────
    await page.goto('/teacher?seccion=materias')
    const tarjeta = page
      .locator('div')
      .filter({ has: page.getByText(MATERIA, { exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Crear tarea' }) })
      .last()
    await tarjeta.getByRole('button', { name: 'Crear tarea' }).click()
    await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
    await page.getByRole('button', { name: /^Generar la tarea/ }).click()
    await page.getByRole('radio', { name: MODO_PRACTICO }).click()
    await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill(String(CANTIDAD))
    await page.getByRole('button', { name: new RegExp(`^Generar ${CANTIDAD} preguntas`) }).click()
    await expect(page.getByRole('heading', { name: `Revisá y aprobá (${CANTIDAD})` })).toBeVisible({ timeout: 60_000 })
    await page.getByRole('button', { name: 'Listo: guardar' }).click()
    await expect(page.getByRole('button', { name: 'Mandar la tarea', exact: true })).toBeVisible({ timeout: 60_000 })

    // ── 3c · Mandarla por WhatsApp: el link `wa.me` armado y «Copiar el mensaje» ─
    await page.getByRole('button', { name: 'Mandar la tarea', exact: true }).click()
    const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
    await expect(mandar).toBeVisible({ timeout: 30_000 })
    await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
    await expect(page.getByRole('heading', { name: /^La tarea ya está (en el grupo|para .+)\.$/ })).toBeVisible({ timeout: 60_000 })
    const lista = page.getByRole('dialog')
    const link = await lista.locator('input[readonly]').first().inputValue()
    const codigo = link.match(/\/aula\/([A-Z0-9]+)/)?.[1] ?? ''
    expect(codigo, 'el código del grupo').toMatch(/^[A-Z0-9]{4,}$/)
    const mensaje = await lista.getByRole('textbox', { name: 'Mensaje para WhatsApp' }).inputValue()
    expect(mensaje).toContain(codigo)
    const whatsapp = lista.getByRole('link', { name: 'Abrir WhatsApp' })
    const href = (await whatsapp.getAttribute('href')) ?? ''
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/)
    // El texto que viaja en el link es el del mensaje, con el link del grupo adentro.
    expect(decodeURIComponent(href.replace(/^https:\/\/wa\.me\/\?text=/, ''))).toBe(mensaje)
    await expect(whatsapp).toHaveAttribute('target', '_blank')
    await lista.getByRole('button', { name: 'Copiar el mensaje' }).click()
    await expect(lista.getByText('Mensaje copiado').first()).toBeVisible()
    // El portapapeles de Windows devuelve los saltos de linea como CRLF: se normalizan antes de comparar.
    const copiado = (await page.evaluate(() => navigator.clipboard.readText())).replaceAll(String.fromCharCode(13), '')
    expect(copiado, 'lo copiado es el mensaje').toBe(mensaje)
    await page.keyboard.press('Escape')

    // ── 4 · El alumno entra en OTRO contexto y responde; Mónica lo ve en vivo ─
    contextoAlumno = await browser.newContext({ viewport: VIEWPORT })
    await sinPrimeraVez(contextoAlumno)
    const alumno = await contextoAlumno.newPage()
    await alumno.goto(`/aula/${codigo}`)
    // Mónica ya lo anotó con su nombre: toca «Soy …» (no escribe nada).
    await alumno.getByRole('button', { name: new RegExp(`^Soy ${ALUMNO}`) }).click()
    await alumno.waitForURL(/\/aulas/)
    alumnoId = await idDelInvitado(alumno)
    await alumno.getByRole('listitem').filter({ hasText: MATERIA }).first().getByRole('button', { name: 'Empezar tarea' }).click()
    // La 1 bien (la primera opción es la correcta), la 2 mal; se queda en la 3.
    await responderConOpcion(alumno, 1, 0)
    await responderConOpcion(alumno, 2, 1)
    await expect(alumno.getByText(new RegExp(`^3/${CANTIDAD}$`))).toBeVisible({ timeout: 30_000 })

    const clasificado = (await (await page.request.get('/api/teacher/classrooms')).json()) as { classrooms: { id: number; join_code: string }[] }
    const grupo = clasificado.classrooms.find((c) => c.join_code === codigo)
    expect(grupo, 'el grupo de la tarea').toBeTruthy()
    await page.goto(`/teacher/grupos/${grupo!.id}?pestaña=tareas`)
    const rindiendo = page.getByRole('button', { name: /^1 rindiendo ahora/ })
    await expect(rindiendo).toBeVisible({ timeout: 60_000 })
    await rindiendo.click()
    const enVivo = page.locator('[data-en-vivo]')
    await expect(enVivo).toBeVisible({ timeout: 30_000 })
    await expect(enVivo.getByText('1 alumno rindiendo ahora')).toBeVisible({ timeout: 30_000 })
    const fila = enVivo.getByRole('listitem').filter({ hasText: ALUMNO })
    await expect(fila).toBeVisible()
    await expect(fila.getByText('Rindiendo')).toBeVisible()
    await expect(fila.getByRole('button', { name: 'Pregunta 1: respondida, correcta' })).toBeVisible()
    await expect(fila.getByRole('button', { name: 'Pregunta 2: respondida, incorrecta' })).toBeVisible()
    await expect(fila.getByRole('button', { name: 'Pregunta 3: la tiene abierta' })).toBeVisible({ timeout: 30_000 })

    // Termina la tarea para que el informe tenga qué contar.
    for (let i = 3; i <= CANTIDAD; i++) await responderConOpcion(alumno, i, 0)
    await expect(alumno.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })

    // ── 5 · El informe a la familia: se arma el link y se abre sin sesión ────
    await page.goto(`/teacher/alumnos/${encodeURIComponent(alumnoId)}`)
    await page.getByRole('button', { name: 'Compartir informe' }).click()
    const informe = page.getByRole('dialog')
    await informe.getByLabel('Próximos pasos (los lee la familia)').fill('Repasar los mapas de la unidad 1.\nLeer 15 minutos por día.')
    await informe.getByRole('button', { name: 'Armar el link' }).click()
    const linkDelInforme = (await informe.locator('[data-link-del-informe] p.break-all').textContent())?.trim() ?? ''
    expect(linkDelInforme).toMatch(/\/informe\/[A-Za-z0-9_-]{43}$/)
    await expect(informe.getByRole('link', { name: 'Mandarlo por WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/)

    // La familia lo abre sin sesión, en otro contexto de navegador.
    const familia = await browser.newContext({ viewport: VIEWPORT })
    try {
      const otra = await familia.newPage()
      const respuesta = await otra.goto(new URL(linkDelInforme).pathname)
      expect(respuesta?.status()).toBe(200)
      const hoja = otra.locator('[data-informe-familia]')
      await expect(hoja).toContainText('Cómo viene Julieta')
      await expect(hoja).toContainText('Lo que viene')
      await expect(hoja).toContainText('Leer 15 minutos por día.')
      await expect(hoja).not.toContainText('@')
      expect(await otra.locator('meta[name="robots"]').getAttribute('content')).toMatch(/noindex/)
    } finally {
      await familia.close()
    }
  } finally {
    await contextoAlumno?.close().catch(() => {})
    await borrarTodo(sql, DOCENTE_ID, alumnoId ? [alumnoId] : [])
  }
})
