import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO } from '../lib/textos'
import { BASE } from './base'

/**
 * CR2 · La sugerencia vencida se ve donde vuelve la docente del instituto (docs/tandas/tanda-cr-2026-12-21.md). Sin IA.
 *
 *   1. Una docente del Instituto Demo con dos cursos: uno con la sugerencia vencida hace 2 días y otro con una vigente
 *      (las dos por SQL, con `sugerida_el` en el pasado).
 *   2. «Hoy» dice que venció la del primero y lleva a su seguimiento, con «Sugerir temas» abierto y a la vista.
 *   3. La lista de cursos muestra las dos líneas y «Sugerir de nuevo» solo en la vencida.
 *   4. Axe sin serious ni critical, en claro y en oscuro, a 1280 y a 390.
 *
 * Requiere la migración 077 y MAESTRIA_INSTITUCIONES=1 y MAESTRIA_INSTITUCIONES_CURSOS=1 en :3100. Datos «stg-cr2-…» / @staging.invalid
 * sobre el «Instituto Demo»; todo se borra en el `afterAll`. Las capturas van a `test-results/`. No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cr2-sugerencia-vencida-en-hoy.spec.ts --workers=1
 */
const ESCRITORIO = { width: 1280, height: 800 }
const MOVIL = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cr2-docente-${SUFIJO}`
const CURSO_VENCIDO = `E2E CR2 · Vencido ${marca()}`
const CURSO_VIGENTE = `E2E CR2 · Vigente ${marca()}`
const INSTITUTO_SLUG = 'instituto-demo'
const C = CURSOS_INSTITUTO

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let docente: Page
let institucionId = 0
let programaId = 0
const ids: Record<'vencido' | 'vigente', number> = { vencido: 0, vigente: 0 }
let llamadasDeIA = 0

const foto = (nombre: string) => docente.screenshot({ path: test.info().outputPath(`${nombre}.png`), fullPage: true })

async function sinGraves() {
  // `Aparecer` hace un fundido también con movimiento reducido (saca solo el desplazamiento): «Para hoy» llega después
  // de su lectura y axe no puede medir el contraste a mitad de la opacidad. Se espera a que no quede nada a medio aparecer.
  // «Para hoy» (la fila de avisos) se monta después de que «Cursos del instituto» ya se ve: se espera a que no quede el hueco reservado y
  // a que nada esté a medio fundido, ni por estilo en línea ni por una animación o transición de CSS (`getAnimations()`).
  await docente.waitForFunction(
    () =>
      !document.querySelector('[data-reserva="para-hoy"]') &&
      [...document.querySelectorAll<HTMLElement>('[style*="opacity"]')].every((e) => Number(getComputedStyle(e).opacity) === 1) &&
      document.getAnimations().every((a) => a.playState === 'finished' || a.playState === 'idle'),
    undefined,
    { timeout: 10_000 },
  )
  await docente.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
  const { violations } = await new AxeBuilder({ page: docente }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')} :: ${v.nodes.map((n) => `${n.html.slice(0, 200)} ${[...n.any, ...n.all].map((c) => c.message).join(' / ')}`).join(' | ')}`)).toEqual([])
}

async function crear(nombre: string): Promise<number> {
  await docente.goto('/teacher/institucion/cursos')
  await expect(docente.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(nombre)
  await docente.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
  await docente.getByRole('button', { name: C.docente.crear.boton }).click()
  await expect(docente.getByRole('textbox', { name: C.docente.link.etiqueta })).toBeVisible({ timeout: 60_000 })
  const sql = await sqlPromesa
  const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${nombre}`) as { id: number }[]
  return Number(c.id)
}

/**
 * L50 · Borra lo de UNA corrida de este spec, por su docente: las materias de sus cursos (`curso_id` es RESTRICT), los cursos de sus
 * programas, la membresía, los programas y la cuenta.
 */
async function limpiarCorrida(docenteId: string) {
  const sql = await sqlPromesa
  const log = (que: string) => (e: unknown) => console.log(`[cr2-sugerencia-vencida-en-hoy] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`DELETE FROM teacher_programs WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${docenteId}
    OR programa_compartido_id IN (SELECT id FROM programas_compartidos WHERE creado_por = ${docenteId}))`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${docenteId}
    OR programa_compartido_id IN (SELECT id FROM programas_compartidos WHERE creado_por = ${docenteId})`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ${docenteId}`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${docenteId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ${docenteId}`.catch(log('usuarios'))
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  // L50: una corrida cortada a la mitad no llega al `afterAll` y deja su programa a la vista en el portal del Instituto Demo.
  // Se barre lo de corridas de hace más de una hora (la que esté en curso no se toca).
  const viejas = (await sql`SELECT id FROM users WHERE id LIKE 'stg-cr2-docente-%' AND created_at < NOW() - INTERVAL '1 hour'`) as { id: string }[]
  for (const v of viejas) await limpiarCorrida(v.id)
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const temario = [{ name: 'Unidad 1', topics: [{ id: 'cr2-t1', name: 'Límites' }, { id: 'cr2-t2', name: 'Derivadas' }] }]
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${`Docente Prueba CR2 ${SUFIJO}`}, 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  const [nuevo] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgcr2${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba CR2 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
    RETURNING id
  `) as { id: number }[]
  programaId = Number(nuevo.id)
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`

  ctx = await browser.newContext({ baseURL: BASE, viewport: ESCRITORIO, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  docente = await ctx.newPage()
  // Ninguna llamada a la IA: se ataja y se cuenta (tiene que dar 0).
  await ctx.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/, (r) => {
    llamadasDeIA++
    return r.abort()
  })
  await entrarConId(docente, DOCENTE_ID)
})

test.afterAll(async () => {
  await ctx?.close().catch(() => {})
  await limpiarCorrida(DOCENTE_ID)
})

test('1 · dos cursos: uno con la sugerencia vencida hace 2 días y otro con una vigente', async () => {
  test.setTimeout(180_000)
  ids.vencido = await crear(CURSO_VENCIDO)
  ids.vigente = await crear(CURSO_VIGENTE)
  const sql = await sqlPromesa
  const guardada = JSON.stringify({ temas: [{ id: 'cr2-t1', nombre: 'Límites' }, { id: 'cr2-t2', nombre: 'Derivadas' }] })
  await sql`UPDATE cursos_institucion SET sugerencia = ${guardada}::jsonb, sugerida_el = NOW() - INTERVAL '9 days' WHERE id = ${ids.vencido}`
  await sql`UPDATE cursos_institucion SET sugerencia = ${guardada}::jsonb, sugerida_el = NOW() - INTERVAL '2 days' WHERE id = ${ids.vigente}`
})

for (const [nombre, vp] of [['1280', ESCRITORIO], ['390', MOVIL]] as const) {
  test(`2 · «Hoy» dice que venció la sugerencia y lleva al seguimiento con «Sugerir temas» abierto (${nombre})`, async () => {
    test.setTimeout(180_000)
    await docente.setViewportSize(vp)
    await docente.goto('/teacher')
    const acceso = contenido(docente).locator('[data-acceso-cursos-del-instituto]')
    await expect(acceso).toBeVisible({ timeout: 60_000 })
    // Solo la del primero venció: la del segundo sigue vigente.
    await expect(acceso).toContainText(C.docente.enHoy.vencida(CURSO_VENCIDO))
    await expect(acceso).toHaveAttribute('href', `/teacher/institucion/seguimiento?curso=${ids.vencido}#sugerir`)
    await foto(`hoy-${nombre}`)
    await acceso.click()
    await docente.waitForURL(/\/teacher\/institucion\/seguimiento\?curso=\d+#sugerir/, { timeout: 60_000 })
    const bloque = docente.locator('#contenido #sugerir[data-sugerir-al-curso]')
    await expect(bloque).toBeVisible({ timeout: 60_000 })
    await expect(bloque.locator('details')).toHaveAttribute('open', '')
    await expect(bloque).toBeInViewport()
    await foto(`seguimiento-${nombre}`)
  })

  test(`3 · la lista de cursos muestra las dos líneas y «Sugerir de nuevo» solo en la vencida (${nombre})`, async () => {
    test.setTimeout(180_000)
    await docente.setViewportSize(vp)
    await docente.goto('/teacher/institucion/cursos')
    const vencido = contenido(docente).locator(`[data-curso="${ids.vencido}"]`)
    const vigente = contenido(docente).locator(`[data-curso="${ids.vigente}"]`)
    await expect(vencido).toBeVisible({ timeout: 60_000 })
    await expect(vencido.locator('[data-sugerencia-del-curso="vencida"]')).toContainText('Tu sugerencia de temas venció el')
    await expect(vigente.locator('[data-sugerencia-del-curso="vigente"]')).toContainText('Sugeriste temas hasta el')
    await expect(vencido.getByRole('link', { name: C.docente.sugerencia.deNuevoDe(CURSO_VENCIDO) })).toHaveAttribute('href', `/teacher/institucion/seguimiento?curso=${ids.vencido}#sugerir`)
    await expect(vigente.getByRole('link', { name: C.docente.sugerencia.deNuevo })).toHaveCount(0)
    await foto(`cursos-${nombre}`)
  })
}

test('3b · con el link por vencer, la lista avisa junto a «Nuevo link» y «Hoy» nombra el link y la sugerencia', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await sql`UPDATE cursos_institucion SET vence_el = NOW() + INTERVAL '3 days' WHERE id = ${ids.vigente}`
  for (const vp of [ESCRITORIO, MOVIL]) {
    await docente.setViewportSize(vp)
    await docente.goto('/teacher/institucion/cursos')
    const curso = contenido(docente).locator(`[data-curso="${ids.vigente}"]`)
    const linea = curso.locator('[data-link-del-curso="vencePronto"]')
    await expect(linea).toContainText('El link vence el', { timeout: 60_000 })
    await expect(linea.locator('[data-icono-link]')).toBeVisible()
    // C427: «Nuevo link» es hermano de la línea (no está en la fila de botones), sale una vez y antes avisa que mata al anterior.
    await expect(curso.locator('[data-link-del-curso] ~ [data-nuevo-link]')).toBeVisible()
    await expect(curso.locator('[data-nuevo-link]')).toHaveCount(1)
    await expect(curso.getByText(C.docente.link.aviso, { exact: true })).toHaveCount(1)
    await expect(contenido(docente).locator(`[data-curso="${ids.vencido}"] [data-link-del-curso="vigente"]`)).toBeVisible()
    await foto(`cursos-link-por-vencer-${vp.width}`)
  }
  // C423 y C427: dos cursos afectados, dos líneas y el acceso lleva a la lista.
  await docente.goto('/teacher')
  const acceso = contenido(docente).locator('[data-acceso-cursos-del-instituto]')
  await expect(acceso).toContainText(CURSO_VIGENTE, { timeout: 60_000 })
  await expect(acceso).toContainText(C.docente.enHoy.vencida(CURSO_VENCIDO))
  await expect(acceso).toHaveAttribute('href', '/teacher/institucion/cursos')
  // El seguimiento del curso también avisa antes de «Nuevo link».
  await docente.goto(`/teacher/institucion/seguimiento?curso=${ids.vigente}`)
  await expect(contenido(docente).getByText(C.docente.link.aviso, { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(contenido(docente).getByRole('button', { name: C.docente.link.nuevo })).toBeVisible()
})

for (const esquema of ['light', 'dark'] as const) {
  test(`4 · axe sin serious ni critical en «Hoy» y en la lista (${esquema})`, async () => {
    test.setTimeout(180_000)
    // Sin movimiento: la guía «primeros pasos» de «Hoy» entra con un fundido (Framer Motion) y axe, a mitad del fundido, mide contrastes mezclados con el fondo (falso rojo que cambia entre corridas).
    await docente.emulateMedia({ colorScheme: esquema, reducedMotion: 'reduce' })
    for (const ruta of ['/teacher', '/teacher/institucion/cursos']) {
      await docente.goto(ruta)
      await expect(contenido(docente).locator('[data-acceso-cursos-del-instituto], [data-cursos-del-instituto]').first()).toBeVisible({ timeout: 60_000 })
      await docente.waitForTimeout(500)
      await sinGraves()
    }
  })
}

test('5 · ninguna llamada a la IA', () => {
  expect(llamadasDeIA).toBe(0)
})
