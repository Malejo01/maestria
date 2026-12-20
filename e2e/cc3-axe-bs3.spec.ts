import AxeBuilder from '@axe-core/playwright'
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { capturaCompleta, entrarConId, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * CC3 · axe en las pantallas de BS3 (claro/oscuro × 390/1280). Sin IA, solo lectura (GET), sin crear datos.
 * Usa usuarios del seed de staging (los mismos de qa-l6pre-bs3). Falla con `serious`/`critical`; las `moderate`/`minor` se listan
 * como anotación y por consola. CC3_DIR cambia la carpeta de capturas (default docs/capturas/cc3).

 * /preparar va sin sesión: con cuenta redirige a /autodidacta (BI4, a propósito). reducedMotion: 'reduce' (la app lo respeta con
 * useReducedMotion) evita medir un fundido a mitad de camino: el contraste que cuenta es el del estado final.
 *   BV_ADMIN_ID: id del admin de staging (default stg-admin-qa).
 */
const DIR = process.env.CC3_DIR ?? carpetaDeCapturas('cc3')
mkdirSync(DIR, { recursive: true })
const ADMIN = process.env.BV_ADMIN_ID ?? 'stg-admin-qa'
const PANTALLAS: { nombre: string; ruta: string; usuario: string | null }[] = [
  { nombre: 'sign-in-dev', ruta: '/sign-in/dev', usuario: null },
  { nombre: 'profes', ruta: '/profes', usuario: null },
  { nombre: 'precios', ruta: '/precios', usuario: null },
  { nombre: 'probar', ruta: '/probar', usuario: null },
  { nombre: 'autodidacta', ruta: '/autodidacta', usuario: 'stg-demo-sofia' },
  { nombre: 'preparar', ruta: '/preparar', usuario: null },
  { nombre: 'history', ruta: '/history', usuario: 'stg-demo-sofia' },
  { nombre: 'admin-embudo', ruta: '/admin/embudo', usuario: ADMIN },
  { nombre: 'admin-instituciones', ruta: '/admin/instituciones', usuario: ADMIN },
  { nombre: 'ficha-alumno', ruta: '/teacher/alumnos/stg-demo-sofia', usuario: 'stg-user-0008' },
]
const ANCHOS = [390, 1280]
const TEMAS = ['claro', 'oscuro'] as const

async function modo(page: Page, m: 'claro' | 'oscuro') {
  await page.evaluate((x) => {
    try { localStorage.setItem('maestria-tema', x) } catch {}
    document.documentElement.setAttribute('data-theme', x)
  }, m)
  await page.waitForTimeout(300)
}

for (const p of PANTALLAS) {
  test(`axe · ${p.nombre}`, async ({ browser }, info) => {
    test.setTimeout(240_000)
    const ctx = await browser.newContext({ locale: 'es-AR', reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    // Solo lectura: cualquier escritura se aborta.
    await page.route('**/api/**', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort('blockedbyclient')))
    if (p.usuario) await entrarConId(page, p.usuario)
    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: ancho > 1000 ? 800 : 844 })
      const res = await page.goto(p.ruta, { waitUntil: 'load' })
      await page.waitForTimeout(1500)
      const etiqueta0 = `${p.nombre} ${ancho}`
      expect.soft(res?.status() ?? 0, `${etiqueta0}: estado HTTP`).toBeLessThan(400)
      expect.soft(new URL(page.url()).pathname, `${etiqueta0}: no redirigió`).toBe(new URL(p.ruta, 'http://x').pathname)
      for (const tema of TEMAS) {
        await modo(page, tema)
        await capturaCompleta(page, `${DIR}/${p.nombre}-${tema}-${ancho}.png`).catch(() => {})
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
          .exclude('nextjs-portal')
          .analyze()
        const etiqueta = `${p.nombre} · ${tema} · ${ancho}`
        const resumen = (v: (typeof violations)[number]) =>
          `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${(n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 110).replace(/\s+/g, ' ')}`).join(' | ')}`
        const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        const resto = violations.filter((v) => !(v.impact === 'serious' || v.impact === 'critical'))
        for (const v of resto) {
          const linea = `${etiqueta}: ${resumen(v)}`
          console.log(`[axe ${v.impact}] ${linea}`)
          info.annotations.push({ type: `axe-${v.impact}`, description: linea })
        }
        for (const v of graves) console.log(`[axe ${v.impact}] ${etiqueta}: ${resumen(v)}`)
        expect.soft(graves.map(resumen), `${etiqueta}: violaciones serious/critical`).toEqual([])
      }
    }
    await ctx.close()
  })
}

/**
 * CH6 · «Mis tareas» de una docente con tareas guardadas, en oscuro elegido con el botón del tema (como lo haría una persona),
 * en las dos pestañas (la activa y la inactiva) a 390 y 1280. La docente se siembra (`stg-ch6-`) y se limpia en `afterAll`.
 * Falla con `serious`/`critical` (incluye `color-contrast`).
 */
const DOCENTE_CH6 = `stg-ch6-${Date.now().toString(36)}`

test.describe('axe · Mis tareas (CH6)', () => {
  test.afterAll(async () => {
    const sql = await sqlDeStaging()
    await sql`DELETE FROM teacher_quizzes WHERE user_id = ${DOCENTE_CH6}`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_CH6}`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${DOCENTE_CH6}`.catch(() => {})
  })

  test('axe · mis-tareas oscuro', async ({ browser }, info) => {
    test.setTimeout(240_000)
    const sql = await sqlDeStaging()
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
      VALUES (${DOCENTE_CH6}, ${`${DOCENTE_CH6}@staging.invalid`}, 'Docente Prueba CH6', 'DOCENTE', true, 'curso', NOW(), NOW())
    `
    const ctx = await browser.newContext({ locale: 'es-AR', reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await entrarConId(page, DOCENTE_CH6)
    const materia = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: 'stg-ch6 Historia',
        units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Revolución de Mayo' }] }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos.' },
        nivel: 'Secundario',
        grado: '3er Año',
        createdFrom: 'manual',
      },
    })
    expect(materia.ok(), await materia.text()).toBe(true)
    const programaId = ((await materia.json()) as { program: { id: number } }).program.id
    const preguntas = preguntasSimuladas(2)
    for (const titulo of ['Tarea uno de CH6', 'Tarea dos de CH6']) {
      const q = await page.request.post('/api/teacher/quizzes', {
        data: {
          teacherProgramId: programaId, title: titulo, subjectName: 'stg-ch6 Historia', mode: 'practico', status: 'saved',
          selectedTopics: [{ id: 't1', name: 'Revolución de Mayo' }], questionCount: preguntas.length, questions: preguntas,
        },
      })
      expect(q.ok(), await q.text()).toBe(true)
    }

    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: ancho > 1000 ? 800 : 844 })
      await page.goto('/teacher?seccion=tareas', { waitUntil: 'load' })
      await expect(page.getByRole('heading', { name: 'Mis tareas' })).toBeVisible({ timeout: 30_000 })
      await page.evaluate(() => { try { localStorage.removeItem('maestria-tema') } catch {} ; document.documentElement.removeAttribute('data-theme') })
      await page.reload({ waitUntil: 'load' })
      await expect(page.getByRole('heading', { name: 'Mis tareas' })).toBeVisible({ timeout: 30_000 })
      // El tema se elige con el botón, no con el atributo.
      await page.getByRole('button', { name: 'Cambiar a modo oscuro' }).first().click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro')
      // Las tareas llegan después del esqueleto: se mide con la lista dibujada.
      await expect(page.getByRole('heading', { name: 'Tarea uno de CH6' })).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(400)
      for (const pestana of [/^Listas para mandar/, /^Las que probé yo/]) {
        await page.getByRole('tab', { name: pestana }).click()
        await page.waitForTimeout(300)
        const etiqueta = `mis-tareas · oscuro · ${ancho} · ${String(pestana)}`
        await capturaCompleta(page, `${DIR}/mis-tareas-oscuro-${ancho}-${pestana.source.includes('Listas') ? 'guardadas' : 'probadas'}.png`).catch(() => {})
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
          .exclude('nextjs-portal')
          .analyze()
        const resumen = (v: (typeof violations)[number]) =>
          `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} :: ${(n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 140).replace(/\s+/g, ' ')}`).join(' | ')}`
        for (const v of violations) console.log(`[axe ${v.impact}] ${etiqueta}: ${resumen(v)}`)
        const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        expect.soft(graves.map(resumen), `${etiqueta}: violaciones serious/critical`).toEqual([])
        info.annotations.push({ type: 'axe', description: `${etiqueta}: ${violations.length} violaciones` })
      }
    }
    await ctx.close()
  })
})
