import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { entrarConId, marca, responderUna, simularGeneracion, sqlDeStaging, elegirYGenerar, guardarYSeguir, desplegarPrimerosPasos, esperarAltaCompleta, capturaCompleta } from './ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda AK · AK4 — recorrido de «evaluación y práctica separadas» (BORRADOR).
 *
 *   docente nuevo (grupo + materia de 2 temas) → abre la práctica de los 2 temas →
 *   una alumna con cuenta (Sofía, del seed) entra al grupo, practica 3 veces y hace
 *   1 tarea → la ficha de la alumna muestra tareas y práctica por separado (nunca
 *   un promedio mezclado) → la alumna ve «Tareas» y «Practicar» separados.
 *
 * Necesita un docente recién creado en staging:
 *   npx tsx scripts/seed-staging-docente-nuevo.ts --env=staging
 *   $env:AK4_DOCENTE_ID="aa4-docente-…"; npx playwright test e2e/ak4-recorrido.spec.ts
 * Contra `npm run dev:staging` en la dirección de E2E_BASE. La generación está simulada:
 * no gasta IA. Sin AK4_DOCENTE_ID se salta.
 *
 * LA UI DE AK1–AK2 TODAVÍA NO EXISTE: los selectores que dependen de ella están en
 * `CONFIG` (con valores provisorios). Si la pantalla no está, el test se salta
 * en vez de fallar. Cuando el programador pase los nombres reales, se completan acá.
 */
const ID = process.env.AK4_DOCENTE_ID ?? ''
const ALUMNA_ID = 'stg-demo-sofia'
const DIR = carpetaDeCapturas('ak4-recorrido')
const sello = marca()

const CONFIG = {
  /** Docente: dónde se abre la práctica del grupo y cómo se eligen los temas. */
  docente: {
    seccion: (p: Page) => p.getByTestId('temas-de-practica'),
    resumen: (p: Page) => p.getByTestId('temas-de-practica-resumen'),

    temaCasilla: (p: Page, tema: string) => p.getByRole('checkbox', { name: new RegExp(tema) }),

  },
  /** Alumno, /aulas: dos secciones separadas y el botón para practicar un tema. */
  alumno: {
    seccionTareas: (p: Page) => p.getByRole('heading', { level: 2, name: 'Tareas' }),
    seccionPracticar: (p: Page) => p.getByRole('heading', { level: 2, name: 'Practicar sin nota' }),
    practicar: (p: Page) => p.getByRole('button', { name: /^Practicar Fracciones/ }).first(),
  },
  /** Ficha del alumno (docente): rótulos de cada población. */
  ficha: {
    tarjeta: /Tareas y práctica/i,
    rotuloTareas: /Nota de tareas/i,
    rotuloPractica: /Práctica/i,
    /** Un promedio general que mezcle ambas: no debe existir. */
    promedioMezclado: /^(Promedio general|Promedio)$/i,
  },
}

test.describe.configure({ mode: 'serial' })
test.skip(!ID, 'Falta AK4_DOCENTE_ID (un docente recién creado en staging)')
test.use({ viewport: { width: 1280, height: 800 } })

test('AK4 · práctica y tarea quedan separadas de punta a punta', async ({ page, browser }) => {
  test.setTimeout(600_000)
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlDeStaging()

  // ── Docente: materia de 2 temas y su grupo (por API, sin IA) ────────────
  // Como en ac8: la portada guarda la modalidad «curso» antes de entrar.
  await page.goto('/')
  await page.locator('[data-camino="curso"]').locator('..').getByRole('link').click()
  await page.waitForURL(/\/sign-in\?.*modalidad=curso/)
  await page.waitForTimeout(500) // sin señal: la pantalla de ingreso guarda la modalidad en localStorage, sin ningún cambio visible
  await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente'))
  await entrarConId(page, ID)
  await page.goto('/teacher')
  await page.waitForURL(/\/teacher/)
  await desplegarPrimerosPasos(page) // AS: «Tus primeros pasos» llega plegado
  await esperarAltaCompleta(page)
  await expect(page.locator('[data-arranque]').first()).toBeVisible({ timeout: 60_000 })
  const materia = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: `AK4 · ${sello}`,
      units: [{ id: 'u1', name: 'Unidad 1: Números', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }] }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
      nivel: 'Secundario',
      grado: '1er Año',
      createdFrom: 'manual',
    },
  })
  expect(materia.ok(), await materia.text()).toBe(true)
  const programaId = Number((await materia.json()).program?.id)
  const grupo = await page.request.post('/api/teacher/onboarding/grupo', { data: { teacherProgramId: programaId } })
  expect(grupo.ok(), await grupo.text()).toBe(true)
  const codigo = String((await grupo.json()).grupo?.codigo ?? '')
  expect(codigo).toMatch(/^[A-Z0-9]{4,}$/)
  const [aula] = (await sql`SELECT id FROM classrooms WHERE join_code = ${codigo}`) as { id: number }[]
  const aulaId = Number(aula.id)

  // ── Docente: abre la práctica de los 2 temas (UI de AK1) ────────────────
  await page.goto(`/teacher/grupos/${aulaId}`)
  // AS/AT: la página del grupo tiene pestañas y los temas de práctica están en «Práctica». Ya no hay «Elegir temas»
  // ni «Guardar temas»: cada casilla se guarda al tocarla y un grupo nuevo trae todo el temario abierto.
  await page.getByRole('link', { name: /^Práctica/ }).first().click()
  await expect(CONFIG.docente.seccion(page)).toBeVisible({ timeout: 60_000 })
  await expect(CONFIG.docente.temaCasilla(page, 'Fracciones')).toBeChecked()
  await expect(CONFIG.docente.temaCasilla(page, 'Decimales')).toBeChecked()
  // Se cierra un tema y se vuelve a abrir: queda guardado con los 2 temas.
  await CONFIG.docente.temaCasilla(page, 'Decimales').uncheck()
  await expect(CONFIG.docente.resumen(page)).toContainText(/1 de 2 temas/, { timeout: 30_000 })
  await CONFIG.docente.temaCasilla(page, 'Decimales').check()
  // Con los 2 temas abiertos, el resumen dice «todo el temario (2 temas)» (o los nombra).
  await expect(CONFIG.docente.resumen(page)).toContainText(/2 temas|Fracciones/, { timeout: 30_000 })
  await page.screenshot({ path: `${DIR}/01-docente-practica-abierta.png` })

  // ── Alumna con cuenta: entra al grupo y practica 3 veces ────────────────
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pa = await ctx.newPage()
  try {
    await simularGeneracion(pa)
    await entrarConId(pa, ALUMNA_ID)
    const unirse = await pa.request.post('/api/classrooms/join', { data: { code: codigo } })
    expect(unirse.ok(), await unirse.text()).toBe(true)

    for (let i = 0; i < 3; i++) {
      await pa.goto('/aulas')
      await expect(CONFIG.alumno.seccionPracticar(pa)).toBeVisible({ timeout: 60_000 })
      const pedidos: string[] = []
      pa.on('request', (r) => { if (r.url().includes('/api/generate-quiz')) pedidos.push(r.postData() ?? '') })
      await CONFIG.alumno.practicar(pa).click()
      await expect(pa.getByText(/^1\/\d+$/)).toBeVisible({ timeout: 60_000 })
      for (let n = 0; n < 8; n++) {
        if (!(await pa.getByText(new RegExp(`^${n + 1}/\\d+$`)).isVisible().catch(() => false))) break
        await responderUna(pa)
      }
      await expect(pa.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
      expect(pedidos.some((p) => p.includes('practica-grupo')), 'la práctica manda origen practica-grupo').toBe(true)
    }

    // ── 1 tarea: el docente la manda por API y la alumna la hace ──────────
    // (Se arma por la UI de tareas como en e2e/af7-recorrido.spec.ts; acá se
    // reutiliza ese camino en el contexto del docente.)
    await simularGeneracion(page)
    await page.goto('/teacher?seccion=tareas&armar=1')
    await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
    await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
    await elegirYGenerar(page, 5)
    await guardarYSeguir(page, 'Mandar la tarea')
    const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
    await expect(mandar).toBeVisible({ timeout: 30_000 })
    await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
    await expect(page.getByText(/^La tarea ya está en el (grupo|curso)\.$/)).toBeVisible({ timeout: 60_000 })

    await pa.goto('/aulas')
    await expect(CONFIG.alumno.seccionTareas(pa)).toBeVisible({ timeout: 60_000 })
    await pa.getByRole('button', { name: 'Empezar tarea' }).first().click()
    await expect(pa.getByText(/^1\/\d+$/)).toBeVisible({ timeout: 60_000 })
    for (let n = 0; n < 5; n++) {
      if (!(await pa.getByText(new RegExp(`^${n + 1}/\\d+$`)).isVisible().catch(() => false))) break
      await responderUna(pa)
    }
    await expect(pa.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })

    // ── La base: 3 de práctica con assignment_id NULL, 1 de la tarea con id ─
    const intentos = (await sql`
      SELECT assignment_id FROM quiz_attempts
      WHERE user_id = ${ALUMNA_ID} AND classroom_id = ${aulaId}
      ORDER BY completed_at`) as { assignment_id: number | null }[]
    const practica = intentos.filter((i) => i.assignment_id === null)
    const tarea = intentos.filter((i) => i.assignment_id !== null)
    expect(practica, 'intentos de práctica (assignment_id NULL)').toHaveLength(3)
    expect(tarea, 'intentos de la tarea (assignment_id no NULL)').toHaveLength(1)

    // ── La alumna ve Tareas y Practicar separados ─────────────────────────
    await pa.goto('/aulas')
    const hTareas = CONFIG.alumno.seccionTareas(pa)
    const hPracticar = CONFIG.alumno.seccionPracticar(pa)
    await expect(hTareas).toBeVisible()
    await expect(hPracticar).toBeVisible()
    expect((await hTareas.boundingBox())!.y, 'son dos secciones distintas').not.toBe((await hPracticar.boundingBox())!.y)
    await capturaCompleta(pa, `${DIR}/02-alumna-tareas-y-practicar-390.png`)
  } finally {
    await ctx.close()
  }

  // ── Docente: la ficha de la alumna muestra las dos cosas por separado ───
  await page.goto(`/teacher/alumnos/${ALUMNA_ID}`)
  const cuerpo = page.locator('main')
  await expect(cuerpo.getByText(CONFIG.ficha.tarjeta).first()).toBeVisible({ timeout: 60_000 })
  await expect(cuerpo.getByText(CONFIG.ficha.rotuloTareas).first()).toBeVisible({ timeout: 60_000 })
  await expect(cuerpo.getByText(CONFIG.ficha.rotuloPractica).first()).toBeVisible()
  await expect(cuerpo.getByText(CONFIG.ficha.promedioMezclado), 'nunca un promedio que mezcle poblaciones').toHaveCount(0)
  await capturaCompleta(page, `${DIR}/03-ficha-separada-1280.png`)
})
