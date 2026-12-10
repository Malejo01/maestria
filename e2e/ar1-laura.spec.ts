import { expect, test, type Browser } from '@playwright/test'
import { MODO_PRACTICO, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, guardarVideo, idDelInvitado, PREFIJO, sinPrimeraVez, simularGeneracionConStream } from './ar1-ayudas'

/**
 * AR1 · Laura, profe de secundaria con 3 cursos y 90 alumnos, en la compu (1280 × 800),
 * de punta a punta con la IA simulada (USD 0):
 *
 *   1. importa 30 alumnos pegando una lista (docente de plan pago nivel 5, tope de 150: con el nivel 3 del seed, 15 alumnos, no entran los 30)
 *   2. genera una tarea y se la manda al curso
 *   3. dos alumnos la hacen (otros contextos de navegador); los otros 28 no
 *   4. «Quién falta (28)» → «Recordarle a todos»: el mensaje de WhatsApp nombra a los que faltan
 *
 * [BLOQUEADO EN EL CI DE GITHUB salvo que exista DATABASE_URL_STAGING_CI] Necesita `npm run dev:staging`:
 *
 *   npx playwright test e2e/ar1-laura.spec.ts
 *
 * Docente nuevo en cada corrida (`stg-ar1-laura-…`, @staging.invalid) con plan pago nivel 5 (el
 * `--plan-pago` del seed deja el nivel 3, de 15 alumnos); se borra con todo lo que creó. Video en
 * docs/capturas/ar1/laura.webm.
 */
const VIEWPORT = { width: 1280, height: 800 }
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ar1-laura-${SUFIJO}`
const MATERIA = `${PREFIJO} Matemática 3.º B ${SUFIJO}`
const CURSO = `${PREFIJO} 3.º B ${SUFIJO}`
const CANTIDAD = 5
const BASE = process.env.E2E_BASE ?? 'http://localhost:3000'

/** Treinta nombres distintos (el primero de cada uno es el que sale en el mensaje del recordatorio). */
const PRIMEROS = [
  'Abel', 'Berta', 'Camilo', 'Delfina', 'Ezequiel', 'Fabiana', 'Gael', 'Hilda', 'Ian', 'Jazmín',
  'Kevin', 'Lara', 'Mateo', 'Noelia', 'Oscar', 'Paula', 'Quique', 'Rosario', 'Santino', 'Tamara',
  'Uriel', 'Valentina', 'Wanda', 'Ximena', 'Yago', 'Zoe', 'Aníbal', 'Brenda', 'Cirilo', 'Dalila',
]
const ALUMNOS = PRIMEROS.map((p) => `${p} Prueba AR1`)

test.use({ viewport: VIEWPORT, video: { mode: 'on', size: VIEWPORT } })
test.afterEach(async ({ page }) => {
  await guardarVideo(page, 'laura')
})

/** Entra al curso por el código, como lo hace «Soy …» (POST de unirse), sin abrir un navegador por alumno. */
async function entrarAlCurso(codigo: string, nombre: string) {
  const res = await fetch(`${BASE}/api/classrooms/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: codigo, displayName: nombre }),
  })
  expect(res.ok, `${nombre}: ${res.status} ${await res.text()}`).toBe(true)
}

/** Un alumno invitado entra al curso por el link, toca su nombre y hace la tarea completa. */
async function alumnoHaceLaTarea(browser: Browser, codigo: string, nombre: string, invitados: string[]) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await sinPrimeraVez(contexto)
  try {
    const pagina = await contexto.newPage()
    await pagina.goto(`/aula/${codigo}`)
    await pagina.getByRole('button', { name: new RegExp(`^Soy ${nombre}`) }).click()
    await pagina.waitForURL(/\/aulas/)
    invitados.push(await idDelInvitado(pagina))
    await pagina.getByRole('listitem').filter({ hasText: MATERIA }).first().getByRole('button', { name: 'Empezar tarea' }).click()
    for (let i = 1; i <= CANTIDAD; i++) {
      await expect(pagina.getByText(new RegExp(`^${i}/${CANTIDAD}$`))).toBeVisible({ timeout: 30_000 })
      await pagina.getByRole('radio').first().click()
      const verificar = pagina.getByRole('button', { name: /^Verificar/ })
      if (await verificar.isVisible({ timeout: 1_500 }).catch(() => false)) await verificar.click()
      const siguiente = pagina.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first()
      await expect(siguiente).toBeVisible({ timeout: 15_000 })
      await siguiente.click()
    }
    await expect(pagina.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  } finally {
    await contexto.close()
  }
}

test('AR1 · Laura: 30 alumnos, una tarea para el curso, quién falta y el recordatorio', async ({ page, browser }) => {
  test.setTimeout(600_000)
  const sql = await sqlDeStaging()
  const invitados: string[] = []

  try {
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba AR1 Laura', modalidad: 'curso', planPago: true, nivelPlan: 5 })
    await simularGeneracionConStream(page)
    await entrarDocente(page, DOCENTE_ID)

    // Su materia y su curso (por la API: no es lo que se prueba acá).
    const materia = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: MATERIA,
        units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: [{ id: 't1', name: 'Fracciones equivalentes' }, { id: 't2', name: 'Suma de fracciones' }] }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
        nivel: 'Secundario',
        grado: '3er Año',
        createdFrom: 'manual',
      },
    })
    expect(materia.ok(), await materia.text()).toBe(true)
    const programaId = ((await materia.json()) as { program: { id: number } }).program.id
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: CURSO } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom

    // ── 1 · Importar 30 alumnos pegando la lista ────────────────────────────
    await page.goto(`/teacher/grupos/${grupoId}`)
    await page.getByRole('button', { name: 'Importar una lista' }).first().click()
    const importar = page.getByRole('dialog')
    await expect(importar).toBeVisible()
    await importar.getByRole('textbox', { name: 'Pegá la lista' }).fill(ALUMNOS.join('\n'))
    await expect(importar.getByText('Se crean 30 alumnos.')).toBeVisible({ timeout: 30_000 })
    await importar.getByRole('button', { name: 'Importar 30 alumnos' }).click()
    await expect(importar.getByText('Se crearon 30 alumnos.')).toBeVisible({ timeout: 60_000 })
    await importar.getByRole('button', { name: 'Listo', exact: true }).click()
    await expect(importar).toBeHidden()
    // Los importados son invitaciones: aparecen en «Mis alumnos» (el grupo cuenta a los que ya entraron).
    await page.goto('/teacher?seccion=alumnos&vista=alumnos')
    await expect(page.getByText(ALUMNOS[0]).first()).toBeVisible({ timeout: 60_000 })

    // Entran al curso por el link (por la API, sin abrir 28 ventanas): «Quién falta» cuenta a los que ya entraron.
    for (const nombre of ALUMNOS.slice(2)) {
      await entrarAlCurso(codigo, nombre)
    }

    // ── 2 · Una tarea para el curso: generar, revisar, guardar y mandar ─────
    await page.goto('/teacher?seccion=materias')
    const tarjeta = page
      .locator('div')
      .filter({ has: page.getByText(MATERIA, { exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Crear cuestionario' }) })
      .last()
    await tarjeta.getByRole('button', { name: 'Crear cuestionario' }).click()
    await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
    await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
    await page.getByRole('radio', { name: MODO_PRACTICO }).click()
    await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill(String(CANTIDAD))
    await page.getByRole('button', { name: new RegExp(`^Generar ${CANTIDAD} preguntas`) }).click()
    await expect(page.getByRole('heading', { name: `Revisá tu cuestionario (${CANTIDAD})` })).toBeVisible({ timeout: 60_000 })
    await page.getByRole('button', { name: 'Listo: guardar' }).click()
    await page.getByRole('button', { name: 'Mandar la tarea', exact: true }).click({ timeout: 60_000 })
    const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
    await expect(mandar).toBeVisible({ timeout: 30_000 })
    await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
    await expect(page.getByText(/^La tarea ya está en el (grupo|curso)\.$/)).toBeVisible({ timeout: 60_000 })
    await page.keyboard.press('Escape')

    // ── 3 · Dos alumnos la hacen; los otros 28, no ──────────────────────────
    await alumnoHaceLaTarea(browser, codigo, ALUMNOS[0], invitados)
    await alumnoHaceLaTarea(browser, codigo, ALUMNOS[1], invitados)

    // ── 4 · «Quién falta» y «Recordarle a todos» ────────────────────────────
    await page.goto(`/teacher/grupos/${grupoId}`)
    await page.getByRole('link', { name: /^Tareas \(/ }).click()
    const faltan = page.getByRole('button', { name: /^Quién falta \(\d+\)/ }).first()
    await expect(faltan).toBeVisible({ timeout: 60_000 })
    await expect(faltan).toHaveText('Quién falta (28)')
    await faltan.click()
    // Los 28 que faltan están en la lista; los dos que la hicieron, no.
    const filas = page.locator('ul').filter({ hasText: ALUMNOS[2] }).last()
    await expect(filas.getByText(ALUMNOS[2])).toBeVisible({ timeout: 30_000 })
    await expect(filas.getByText(ALUMNOS[29])).toBeVisible()
    await expect(filas.getByText(ALUMNOS[0])).toHaveCount(0)
    await expect(filas.getByText(ALUMNOS[1])).toHaveCount(0)

    const recordar = page.getByRole('link', { name: /^Recordarle a todos/ })
    await expect(recordar).toBeVisible()
    const href = (await recordar.getAttribute('href')) ?? ''
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/)
    const mensaje = decodeURIComponent(href.replace(/^https:\/\/wa\.me\/\?text=/, ''))
    // Saluda al grupo, nombra la tarea y lista a los que faltan por su primer nombre (hasta 12 y «y N más»).
    expect(mensaje).toContain('Hola, les recuerdo la tarea de')
    // La lista sale en el orden del curso (alfabético): hasta 12 primeros nombres y «y 16 más» (28 - 12).
    const lista = mensaje.match(/Todavía no la hicieron: (.+) y 16 más\./)?.[1] ?? ''
    expect(lista, `el mensaje: ${mensaje}`).not.toBe('')
    const nombres = lista.split(', ')
    expect(nombres).toHaveLength(12)
    const faltantes = PRIMEROS.slice(2)
    for (const nombre of nombres) expect(faltantes, `«${nombre}» no debería estar en el recordatorio`).toContain(nombre)
    expect(mensaje).toMatch(/\/aula\/[A-Z0-9]+/)
    expect(mensaje).toContain(codigo)
    // Los que ya la hicieron no están en el recordatorio.
    expect(mensaje).not.toContain('Abel')
    expect(mensaje).not.toContain('Berta')
  } finally {
    await borrarTodo(sql, DOCENTE_ID, invitados)
  }
})
