import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { alumnaConCuenta, BASE, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez } from './az-ayudas'

/**
 * LS53 · Accesibilidad (axe) del lado del alumno, sobre las pantallas que cambiaron en la tanda LS, a 390 y a 1280 px.
 *
 * Pantallas y estados (ninguno se saltea: si el estado no aparece, el test falla):
 *   - /history con sus cuatro pestañas (Lo que hice, Por tema, Errores que se repiten, Mis consejos);
 *   - /aulas con una tarjeta de tarea vencida (LS47);
 *   - /aula/ZZZ999, el grupo que no existe, con el campo para escribir otro código (LS35);
 *   - el diálogo «¿Salís del cuestionario?» abierto (LS46);
 *   - la campana de avisos abierta (LS46);
 *   - /autodidacta con «Nueva materia» y el botón propio para elegir el archivo (LS34).
 *
 * Mismas reglas que `accesibilidad.spec.ts` y `az-ayudas.ts` (WCAG 2.1 A y AA + buenas prácticas). Falla con violaciones
 * `serious` o `critical`; lo leve se anota. Cada violación sale como una línea `[LS53-AXE]` y al final hay un JSON con todo.
 *
 * Datos ficticios con el prefijo «E2E AZ» (los de `az-ayudas.ts`), creados y borrados por el spec: un docente, su materia,
 * su grupo, una tarea de 20 preguntas y una alumna con cuenta que ya entró al grupo y que hizo una vez la tarea. La IA no
 * interviene: cero llamadas.
 *
 *   npx playwright test e2e/ls53-accesibilidad-alumno.spec.ts
 *
 * Necesita `npm run dev:staging` en la dirección de E2E_BASE y `.env.staging.local`.
 */
const ANCHOS = [390, 1280] as const
const GRAVES = new Set(['critical', 'serious'])
type Hallazgo = { pantalla: string; ancho: number; impacto: string; regla: string; nodos: string[] }
const hallazgos: Hallazgo[] = []

async function auditar(page: Page, pantalla: string) {
  const ancho = page.viewportSize()?.width ?? 0
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    // El botón de Next en desarrollo no es parte de la app.
    .exclude('nextjs-portal')
    .analyze()
  const detalle = (v: (typeof violations)[number]) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 120)}`).slice(0, 4).join(' | ')}`
  for (const v of violations) {
    hallazgos.push({ pantalla, ancho, impacto: String(v.impact), regla: v.id, nodos: v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 100)}`).slice(0, 5) })
    console.log(`[LS53-AXE] ${ancho}px ${pantalla} · ${detalle(v)}`)
  }
  const leves = violations.filter((v) => !GRAVES.has(String(v.impact))).map(detalle)
  if (leves.length) test.info().annotations.push({ type: `axe leve (${ancho} ${pantalla})`, description: leves.join(' || ') })
  expect.soft(violations.filter((v) => GRAVES.has(String(v.impact))).map(detalle), `${pantalla} a ${ancho} px: violaciones serias o críticas`).toEqual([])
}

/** Abre `ruta` y la audita a 390 y a 1280. `preparar` deja la pantalla en el estado a auditar y falla si no lo logra. */
async function enAmbosAnchos(page: Page, ruta: string, pantalla: string, preparar?: (page: Page) => Promise<void>) {
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: 844 })
    await page.goto(ruta)
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    await saltearPrimeraVez(page)
    if (preparar) await preparar(page)
    // Un fundido de entrada a mitad de camino da contraste falso: sin movimiento (la app respeta `prefers-reduced-motion`)
    // y sin ninguna animación finita todavía corriendo.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity),
          ),
        { message: 'la pantalla sigue animándose', timeout: 10_000 },
      )
      .toBe(true)
    await auditar(page, pantalla)
  }
}

test.afterAll(() => {
  const graves = hallazgos.filter((h) => GRAVES.has(h.impacto))
  console.log(`[LS53-AXE] RESUMEN: ${hallazgos.length} violaciones (${graves.length} serias o críticas)`)
  console.log(`[LS53-AXE] JSON ${JSON.stringify(hallazgos)}`)
})

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

test('LS53 · las pantallas del alumno que cambiaron, a 390 y a 1280 px', async ({ browser }) => {
  test.setTimeout(900_000)
  const sql = await sqlDeStaging()
  const sufijo = Date.now().toString(36)
  const contextos: Awaited<ReturnType<typeof browser.newContext>>[] = []
  let docenteId = ''
  const alumnos: string[] = []

  try {
    // Los ids se fijan ANTES de crear: si un paso falla a mitad, `limpiar` igual borra lo que ya se creó (borrar lo que no
    // existe no hace nada). Son los mismos que arman `crearGrupoConTarea` y `alumnaConCuenta` en `az-ayudas.ts`.
    docenteId = `stg-az-docente-${sufijo}`
    alumnos.push(`stg-az-alumna-${'Lucía'.toLowerCase().replace(/\W+/g, '')}-${sufijo}`)
    const grupo = await crearGrupoConTarea(browser, sql, sufijo)
    contextos.push(grupo.docente)
    const alumna = await alumnaConCuenta(browser, sql, sufijo, 'Lucía', grupo.codigo)
    contextos.push(alumna.contexto)
    expect(alumna.id).toBe(alumnos[0])
    expect(grupo.docenteId).toBe(docenteId)
    const page = await alumna.contexto.newPage()

    // Un intento hecho en la tarea (5 de 10): que «Lo que hice» y «Por tema» tengan algo que mostrar.
    const [asignacion] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${grupo.grupoId} LIMIT 1`) as { id: number }[]
    await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${alumna.id}, ${grupo.materia}, 'practico', ARRAY['Fracciones equivalentes'], 10, 5, 5, 5, false, NOW() - INTERVAL '1 day', ${grupo.grupoId}, ${asignacion.id})
    `

    // ── /history, las cuatro pestañas ──────────────────────────────────────
    const pestanas: [string, RegExp][] = [
      ['Lo que hice', /^Lo que hice$/],
      ['Por tema', /^Por tema$/],
      ['Errores que se repiten', /^Errores que se repiten/],
      ['Mis consejos', /^Mis consejos$/],
    ]
    for (const [nombre, patron] of pestanas) {
      await enAmbosAnchos(page, '/history', `Mi progreso · pestaña «${nombre}»`, async (p) => {
        const pestana = p.getByRole('tab', { name: patron })
        await expect(pestana, `no aparece la pestaña «${nombre}»`).toBeVisible({ timeout: 20_000 })
        await pestana.click()
        await expect(pestana).toHaveAttribute('aria-selected', 'true')
      })
    }

    // ── La campana abierta ─────────────────────────────────────────────────
    await enAmbosAnchos(page, '/aulas', 'La campana de avisos abierta', async (p) => {
      const campana = p.getByRole('button', { name: /^Avisos/ }).first()
      await expect(campana, 'no aparece la campana de avisos').toBeVisible({ timeout: 20_000 })
      await campana.click()
      await expect(campana).toHaveAttribute('aria-expanded', 'true')
    })

    // ── «¿Salís del cuestionario?» (con la tarea todavía disponible) ───────
    await enAmbosAnchos(page, '/aulas', 'Cuestionario · diálogo «¿Salís del cuestionario?» abierto', async (p) => {
      await p.getByRole('listitem').filter({ hasText: grupo.materia }).first().getByRole('button', { name: /^(Empezar tarea|Hacer otro intento)(:|$)/ }).click()
      await expect(p.getByText(/^1\/20$/), 'no empezó el cuestionario').toBeVisible({ timeout: 30_000 })
      await p.getByRole('button', { name: 'Salir del cuestionario' }).first().click()
      await expect(p.getByRole('dialog', { name: '¿Salís del cuestionario?' }), 'no abrió el diálogo de salir').toBeVisible()
    })

    // ── Una tarjeta de tarea vencida (LS47) ────────────────────────────────
    await sql`UPDATE classroom_assignments SET due_at = NOW() - INTERVAL '2 days' WHERE classroom_id = ${grupo.grupoId}`
    await enAmbosAnchos(page, '/aulas', 'Mis tareas · tarjeta de tarea vencida («Se cerró el…»)', async (p) => {
      const tarjeta = p.getByRole('listitem').filter({ hasText: grupo.materia }).filter({ hasText: /Se cerró el/ }).first()
      await expect(tarjeta, 'no aparece la tarjeta con la tarea que ya se cerró («Se cerró el…»)').toBeVisible({ timeout: 20_000 })
    })

    // ── «Nueva materia» de /autodidacta, con el botón del archivo (LS34) ───
    // Sin la declaración de mayor de 18 la pantalla muestra solo esa casilla: se deja hecha para llegar al formulario.
    await sql`UPDATE users SET mayor_de_18_el = NOW() WHERE id = ${alumna.id}`
    await enAmbosAnchos(page, '/autodidacta', 'Autodidacta · Nueva materia con «Elegir el programa»', async (p) => {
      // CP5 · CD3: la alumna sin materias ve el formulario con el título «Todavía no subiste ninguna materia.»; «Nueva materia» es el título con materias ya cargadas. Se espera el formulario.
      await expect(p.locator('form[aria-labelledby="nueva-materia"]'), 'no aparece el formulario de materia nueva').toBeVisible({ timeout: 20_000 })
      const elegir = p.getByRole('button', { name: /Elegir el programa/ }).first()
      await elegir.scrollIntoViewIfNeeded()
      await expect(elegir, 'no aparece el botón «Elegir el programa»').toBeVisible()
    })

    // ── El grupo que no existe, sin sesión (LS35) ──────────────────────────
    const visitante = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
    contextos.push(visitante)
    const paginaVisitante = await visitante.newPage()
    await enAmbosAnchos(paginaVisitante, '/aula/ZZZ999', 'Grupo no encontrado · campo para escribir otro código', async (p) => {
      await expect(p.getByRole('textbox').first(), 'no aparece el campo del código').toBeVisible({ timeout: 20_000 })
    })
  } finally {
    await limpiar(sql, docenteId, alumnos, contextos)
  }
})
