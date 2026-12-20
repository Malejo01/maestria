import { expect, test } from '@playwright/test'
import { contestarPreguntaDelArchivo, IA_REAL, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, PREFIJO, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { contestar, guardarGasto, guardarMedidas, partesDelDiagnostico, hastaLaPrimeraPregunta, responderSinDevolucion, segundos, vigilar } from './bp-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BP2 · Martín (1280), profe de nivel superior, con IA REAL. `ar1-martin` simula la lectura del temario, la generación del
 * diagnóstico y la práctica, así que BP1 no lo vuelve real: este spec repite su recorrido sin ninguna simulación.
 * Cuesta unos USD 0,15. Solo corre con `BP_IA_REAL=1`.
 *
 *   BP_IA_REAL=1 npx playwright test e2e/bp-martin.spec.ts --workers=1 --reporter=line
 *
 *   1. sube el temario en PDF (lectura real del fixture ficticio `qa-fixtures/programas-terciario/didactica-de-la-matematica.pdf`)
 *   2. arma un diagnóstico integral (generación real) y lo aprueba
 *   3. una alumna lo rinde en otro contexto; Martín la ve «rindiendo ahora» en vivo
 *   4. ella termina, Martín lo cierra, ella ve «bien / a reforzar» sin nota
 *   5. «Practicar lo que me falta» (si hay algo flojo): práctica real
 *
 * Como la IA es real, las respuestas de la alumna no son «las del tema bien y el flojo»: se contesta la primera opción y se
 * comprueba la forma del resultado (sin nota), no qué temas salen. Docente `stg-bp-martin-<sufijo>`, con plan pago; se borra
 * con todo lo que creó. Medidas: `docs/capturas/bp/martin/medidas.json`.
 */
const VIEWPORT = { width: 1280, height: 800 }
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-bp-martin-${SUFIJO}`
const MATERIA = `${PREFIJO} BP Didáctica de la Matemática ${SUFIJO}`
const CURSO = `${PREFIJO} BP Comisión A ${SUFIJO}`
const PDF = 'qa-fixtures/programas-terciario/didactica-de-la-matematica.pdf'
const ALUMNA = 'Lucía Prueba BP'
const OTROS = ['Mariano Prueba BP', 'Nadia Prueba BP']

test.use({ viewport: VIEWPORT, video: { mode: 'on', size: VIEWPORT } })
test.skip(!IA_REAL, 'Con IA real: correr con BP_IA_REAL=1')

test('BP · Martín (1280): temario, diagnóstico, en vivo, cierre, resultado y práctica (IA real)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  const sql = await sqlDeStaging()
  const { consola, cincoXX } = vigilar(page)
  const medidas: Record<string, unknown> = { persona: 'Martín', ancho: VIEWPORT.width, iaReal: true }
  const foto = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`bp/martin/${nombre}-1280.png`) })
  const t0 = Date.now()

  try {
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba BP Martín', modalidad: 'curso', planPago: true, nivelPlan: 3 })
    await entrarDocente(page, DOCENTE_ID)

    // ── 1 · El temario, desde un PDF: la lectura es real ────────────────────
    await page.goto('/teacher?seccion=materias')
    await page.locator('[data-recorrido="temario"]').first().click()
    const wizard = page.getByRole('dialog', { name: 'Crear materia' })
    await expect(wizard).toBeVisible()
    await wizard.getByRole('button', { name: /Nivel Superior/ }).click()
    const anio = wizard.getByRole('textbox', { name: 'Año o grado' })
    if (await anio.isVisible({ timeout: 5_000 }).catch(() => false)) await anio.fill('2do Año')
    else await wizard.getByRole('button', { name: /^1er/ }).first().click()
    await wizard.getByRole('button', { name: 'Continuar' }).click()
    await wizard.getByRole('textbox', { name: 'Nombre de la materia' }).fill(MATERIA)
    await wizard.getByRole('button', { name: 'Continuar' }).click()
    await contestarPreguntaDelArchivo(wizard, 'archivo')
    if (!(await wizard.locator('#program-file').count())) {
      await wizard.getByRole('button', { name: /Agregar temas personalizados/ }).click().catch(() => undefined)
      await wizard.getByRole('button', { name: /Importar desde un archivo/ }).click()
    }
    await wizard.locator('#program-file').setInputFiles(PDF)
    let t = Date.now()
    await wizard.getByRole('button', { name: 'Leer el archivo' }).click()
    await expect(wizard.getByText(/^Listo: \d+ unidades?/)).toBeVisible({ timeout: 240_000 })
    medidas.segundosDeLaLecturaDelTemario = segundos(t)
    for (let i = 0; i < 6; i++) {
      const crear = wizard.getByRole('button', { name: 'Crear materia' })
      if (await crear.isVisible().catch(() => false)) {
        const carrera = wizard.getByRole('textbox', { name: /Carrera/ })
        if ((await carrera.isVisible().catch(() => false)) && !(await carrera.inputValue())) await carrera.fill('Profesorado de Educación Primaria')
        const metodologia = wizard.getByRole('textbox', { name: 'Tu metodología de enseñanza' })
        if (await metodologia.isVisible().catch(() => false)) await metodologia.fill('Clases teóricas y guías de ejercicios.')
        await crear.click()
        break
      }
      const nombreTarde = wizard.getByRole('textbox', { name: 'Nombre de la materia' })
      if ((await nombreTarde.isVisible().catch(() => false)) && !(await nombreTarde.inputValue())) await nombreTarde.fill(MATERIA)
      await wizard.getByRole('button', { name: 'Continuar' }).click()
      await page.waitForTimeout(500)
    }
    await expect(wizard).toBeHidden({ timeout: 60_000 })
    await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible({ timeout: 30_000 })
    await foto('01-materia-creada')

    // Su curso y sus alumnos (por la API: no es lo que se prueba acá).
    const programas = (await (await page.request.get('/api/teacher/programs')).json()) as { programs: { id: number; subject_name?: string; subjectName?: string }[] }
    const programa = programas.programs.find((p) => (p.subjectName ?? p.subject_name) === MATERIA)
    expect(programa, 'la materia recién creada').toBeTruthy()
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programa!.id, name: CURSO } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
    for (const otro of OTROS) {
      const res = await fetch(`${BASE}/api/classrooms/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: codigo, displayName: otro }) })
      expect(res.ok, `${otro}: ${res.status} ${await res.text()}`).toBe(true)
    }

    // ── 2 · El diagnóstico integral: generación real, y aprobar ─────────────
    await page.goto(`/teacher/grupos/${grupoId}?pestaña=diagnosticos`)
    await page.getByRole('button', { name: 'Armar diagnóstico', exact: true }).first().click()
    const armar = page.getByRole('dialog', { name: 'Armar diagnóstico' })
    await armar.getByRole('radio', { name: /Integral/ }).check()
    t = Date.now()
    await armar.getByRole('button', { name: 'Generar', exact: true }).click()
    // LS254 · Falla rápido: si la pantalla muestra el error de la generación, no se espera el tope de 480 s.
    const listo = armar.getByText(/^Listo\. Quedaron armados/)
    // LS409 · El diálogo dice «Un cuestionario no se pudo generar.» (o «N cuestionarios no se pudieron generar.»): ése es el fallo.
    const fallo = armar.getByText(/^(Un cuestionario no se pudo generar|\d+ cuestionarios no se pudieron generar)\./)
    await expect(listo.or(fallo)).toBeVisible({ timeout: 480_000 })
    expect(await fallo.isVisible(), 'el diagnóstico no se armó: la pantalla dijo que no se pudo generar').toBe(false)
    medidas.segundosDeLaGeneracionDelDiagnostico = segundos(t)
    // LS426 · Cuántas preguntas salieron y en cuántas llamadas se armaron (LS409), de la base (solo lectura).
    medidas.diagnostico = await partesDelDiagnostico(sql, DOCENTE_ID)
    await armar.getByRole('button', { name: 'Cerrar', exact: true }).click()
    await expect(armar).toBeHidden()
    await expect(page.getByText(/sin aprobar: todavía no le llegó a nadie/)).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: /^Revisá y aprobá/ }).first().click()
    const revisar = page.getByRole('dialog').filter({ hasText: 'Leé las preguntas' })
    await expect(revisar).toBeVisible({ timeout: 30_000 })
    // LS427 · El revisor se carga aparte: la captura espera a que se vayan el cartel de carga y aparezcan las preguntas.
    await expect(revisar.getByText('Cargando la pantalla…')).toBeHidden({ timeout: 30_000 })
    await expect(revisar.getByRole('button', { name: /Aprobar todas y mandar/ })).toBeVisible({ timeout: 30_000 })
    await foto('02-revisar-el-diagnostico')
    await revisar.getByRole('button', { name: /Aprobar todas y mandar/ }).click()
    await revisar.getByRole('button', { name: /^Aprobar las \d+ y mandar/ }).click()
    await expect(page.getByRole('button', { name: /^Cerrar diagnóstico/ }).first()).toBeVisible({ timeout: 60_000 })

    // ── 3 · Lucía lo rinde en otro contexto; Martín la ve «rindiendo ahora» ──
    const contextoAlumna = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await sinPrimeraVez(contextoAlumna)
    try {
      const alumna = await contextoAlumna.newPage()
      const unido = await contextoAlumna.request.post('/api/classrooms/join', { data: { code: codigo, displayName: ALUMNA } })
      expect(unido.ok(), await unido.text()).toBe(true)
      await alumna.goto('/aulas')
      await esperarHidratacion(alumna)
      await alumna.getByRole('button', { name: /^Empezar el diagnóstico/ }).first().click()
      await alumna.getByRole('button', { name: /^Empezar$/ }).click({ timeout: 5_000 }).catch(() => undefined)
      await hastaLaPrimeraPregunta(alumna, Date.now())
      // Responde la primera (sin verla corregida) y se queda en la segunda.
      await contestar(alumna)
      await alumna.getByRole('button', { name: /^(Siguiente|Terminar)/ }).first().click()

      await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas`)
      const rindiendo = page.getByRole('button', { name: /^1 rindiendo ahora/ })
      await expect(rindiendo).toBeVisible({ timeout: 60_000 })
      const listaEnVivo = page.waitForResponse((r) => /\/api\/teacher\/classrooms\/\d+\/assignments\/\d+\/en-vivo/.test(r.url()) && r.status() === 200, { timeout: 60_000 })
      await rindiendo.click()
      await listaEnVivo
      const enVivo = page.locator('[data-en-vivo]')
      await expect(enVivo.getByText('1 alumno rindiendo ahora')).toBeVisible({ timeout: 30_000 })
      await expect(enVivo.getByRole('listitem').filter({ hasText: ALUMNA }).getByText('Rindiendo')).toBeVisible()
      await foto('03-en-vivo')

      // ── 4 · Lucía termina; Martín cierra; ella ve «bien / a reforzar», sin nota ──
      await responderSinDevolucion(alumna, 40)
      await expect(alumna.getByText('Listo, gracias')).toBeVisible({ timeout: 60_000 })
      await page.goto(`/teacher/grupos/${grupoId}?pestaña=diagnosticos`)
      await page.getByRole('button', { name: 'Cerrar diagnóstico', exact: true }).first().click()
      await page.getByRole('button', { name: 'Sí, cerrarlo' }).click()
      await expect(page.getByText('Cerrado', { exact: true }).first()).toBeVisible({ timeout: 60_000 })

      await alumna.goto('/aulas')
      const resultado = alumna.locator('[data-resultado-diagnostico]')
      await expect(resultado).toBeVisible({ timeout: 60_000 })
      await expect(resultado.getByText('Cómo te fue en el diagnóstico')).toBeVisible()
      await expect(resultado.getByText('No es una nota: es por dónde seguir.')).toBeVisible()
      expect(await resultado.innerText(), 'ni un número: ni nota ni porcentaje').not.toMatch(/\d/)
      await alumna.screenshot({ path: carpetaDeCapturas('bp/martin/04-resultado-de-la-alumna-390.png') })

      // ── 5 · «Practicar lo que me falta» (si algo quedó flojo): práctica real ──
      const practicar = resultado.getByRole('button', { name: 'Practicar lo que me falta' })
      if (await practicar.isVisible().catch(() => false)) {
        t = Date.now()
        await practicar.click()
        medidas.segundosHastaLaPrimeraPreguntaDeLaPractica = await hastaLaPrimeraPregunta(alumna, t)
      } else {
        medidas.practicarLoQueMeFalta = 'no apareció: nada quedó flojo con esas respuestas'
      }
    } finally {
      await contextoAlumna.close()
    }

    medidas.segundosTotales = segundos(t0)
    medidas.erroresDeConsola = consola
    medidas.respuestas5xx = cincoXX
    guardarMedidas('martin', medidas)
    expect(cincoXX, 'respuestas 5xx').toEqual([])
  } finally {
    // LS426 · El gasto sale de ai_usage_log ANTES de borrar al docente (el log cae con él): docs/capturas/bp/martin/gasto.json.
    medidas.gasto = await guardarGasto(sql, 'martin', 'stg-bp-martin-', DOCENTE_ID, 0.4)
    guardarMedidas('martin', medidas)
    await borrarTodo(sql, DOCENTE_ID)
  }
})
