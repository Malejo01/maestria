import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * CG5 · «Así te ve tu docente» de punta a punta (docs/tandas/tanda-cg-2026-12-20.md). Sin IA. Patrón de BZ4 (e2e/bz-seguimiento.spec.ts).
 *
 *   1. La docente crea un curso y lee el link del DOM.
 *   2. La alumna se suma y, SIN compartir, ve «Así te ve tu docente» a la vista (CH2), antes de la casilla: «Ahora no ve nada» y «0 prácticas · Sin actividad».
 *   3. Se siembra un resultado por SQL (una práctica con temas) y la alumna comparte: su vista previa dice «Esto es lo que tu docente ve de vos».
 *   4. La fila de la vista previa y la fila de la docente en el seguimiento dicen lo mismo (nombre, «N prácticas · tramo», chips y temas).
 *
 * Datos «stg-cg5-…» / @staging.invalid, sobre el «Instituto Demo» de staging; todo se borra en el `afterAll`. No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cg5-como-te-ve.spec.ts --workers=1
 */
const DOCENTE_VP = { width: 1366, height: 800 }
const ALUMNA_VP = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('cg5-e2e')
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cg5-docente-${SUFIJO}`
const ALUMNA_ID = `stg-cg5-alumna-${SUFIJO}`
const DOCENTE_NOMBRE = `Docente Prueba CG5 ${SUFIJO}`
const ALUMNA_NOMBRE = `Alumna Prueba CG5 ${SUFIJO}`
const CURSO = `E2E CG5 · Análisis I ${marca()}`
const INSTITUTO_SLUG = 'instituto-demo'

const C = CURSOS_INSTITUTO
const V = CURSOS_INSTITUTO.consentimiento.comoTeVe
const S = SEGUIMIENTO_CURSO

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctxDocente: BrowserContext
let ctxAlumna: BrowserContext
let docente: Page
let alumna: Page
let institucionId = 0
let programaId = 0
let programaCreado = false
let temas: string[] = []
let miembroCreado = false
let cursoId = 0
let urlDeLink: URL
let materia = 0

const contexto = (browser: import('@playwright/test').Browser, viewport: { width: number; height: number }) =>
  browser.newContext({ baseURL: BASE, viewport, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
const foto = (p: Page, nombre: string) => p.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: true })

/** Lo que dice una fila, sin espacios de más: nombre, «N prácticas · tramo» y los chips. */

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [existente] = (await sql`
    SELECT id, temario FROM programas_compartidos
    WHERE institucion_id = ${institucionId} AND nivel = 'Superior' AND estado = 'publicado' ORDER BY (nombre = 'Análisis Matemático I') DESC, id LIMIT 1
  `) as { id: number; temario: { topics?: { name?: string }[] }[] }[]
  let temario = existente?.temario
  if (existente) programaId = Number(existente.id)
  else {
    temario = [{ topics: [{ name: 'Límites' }, { name: 'Derivadas' }] }]
    const [nuevo] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
      VALUES (${`stgcg5${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba CG5 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
      RETURNING id
    `) as { id: number }[]
    programaId = Number(nuevo.id)
    programaCreado = true
  }
  temas = (Array.isArray(temario) ? temario : []).flatMap((u) => (u.topics ?? []).map((t) => t.name ?? '')).filter(Boolean)

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, ${ALUMNA_NOMBRE}, 'ALUMNO', true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true

  ctxDocente = await contexto(browser, DOCENTE_VP)
  ctxAlumna = await contexto(browser, ALUMNA_VP)
  for (const c of [ctxDocente, ctxAlumna]) await sinPrimeraVez(c)
  docente = await ctxDocente.newPage()
  alumna = await ctxAlumna.newPage()
  await entrarConId(docente, DOCENTE_ID)
  await entrarConId(alumna, ALUMNA_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const c of [ctxDocente, ctxAlumna]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[cg5-como-te-ve] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNA_ID}`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNA_ID}`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO}`.catch(log('cursos'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  if (programaCreado) await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ALUMNA_ID]})`.catch(log('usuarios'))
})

test('1 · la docente crea el curso y la alumna se suma', async () => {
  test.setTimeout(120_000)
  await docente.goto('/teacher/institucion/cursos')
  await expect(docente.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await docente.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
  await docente.getByRole('button', { name: C.docente.crear.boton }).click()
  const campo = docente.getByRole('textbox', { name: C.docente.link.etiqueta })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  urlDeLink = new URL(await campo.inputValue())
  const sql = await sqlPromesa
  const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  cursoId = Number(c.id)

  await alumna.goto(urlDeLink.pathname)
  await alumna.getByRole('button', { name: C.sumarse.boton }).click()
  await alumna.waitForURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  materia = Number(new URL(alumna.url()).pathname.split('/').pop())
  await expect(alumna.getByRole('checkbox', { name: C.consentimiento.casilla })).not.toBeChecked({ timeout: 60_000 })
})

test('2 · sin compartir, la alumna ve «Ahora no ve nada» y «0 prácticas · Sin actividad»', async () => {
  test.setTimeout(120_000)
  await alumna.goto(`/autodidacta/${materia}`)
  // CH2 · Recién sumada: la fila está a la vista, sin abrir nada y sin reintentos de clic, antes de la casilla.
  const fila = alumna.locator('[data-fila-como-te-ve]')
  await expect(fila).toBeVisible({ timeout: 60_000 })
  await expect(alumna.locator('details[data-como-te-ve]')).toHaveCount(0)
  await expect(alumna.getByRole('group', { name: V.titulo })).toBeVisible()
  const yFila = (await fila.boundingBox())!.y
  const yCasilla = (await alumna.getByRole('checkbox', { name: C.consentimiento.casilla }).boundingBox())!.y
  expect(yFila, 'la fila va antes de la casilla').toBeLessThan(yCasilla)
  await expect(alumna.getByText(V.noComparte)).toBeVisible()
  await expect(fila).toContainText(ALUMNA_NOMBRE)
  await expect(fila).toContainText(S.practicasYTramo(0, S.tramos.sin_actividad))
  await foto(alumna, '01-alumna-vista-previa-sin-compartir-390')
  // Nada de otros alumnos ni de la fecha, y no se vende como anónimo.
  const texto = (await alumna.locator('main').innerText()).toLowerCase()
  expect(texto).not.toMatch(/anónim|\d+ comparten/)

  const api = await alumna.request.get(`/api/autodidacta/${materia}/curso`)
  const cuerpo = await api.json()
  expect(cuerpo.compartir).toBe(false)
  expect(cuerpo.comoTeVe).toMatchObject({ nombre: ALUMNA_NOMBRE, practicas: 0, tramo: 'sin_actividad' })

  // La docente, mientras tanto, no la ve.
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(0), { timeout: 60_000 })
  await expect(docente.getByText(ALUMNA_NOMBRE)).toHaveCount(0)
})

test('3 · con un resultado y compartiendo, su vista previa y la fila de la docente dicen lo mismo', async () => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  const por = JSON.stringify(temas.slice(0, 3).map((tema, i) => ({ tema, correctas: i === 0 ? 3 : 0, total: 3 })))
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNA_ID}, ${materia}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`

  await alumna.goto(`/autodidacta/${materia}`)
  const casilla = alumna.getByRole('checkbox', { name: C.consentimiento.casilla })
  await expect(casilla).toBeVisible({ timeout: 60_000 })
  // CH8a · Marcar no mueve la pantalla: la casilla queda donde estaba (< 40 px), la fila sigue a la vista y no hay nada que abrir.
  await casilla.scrollIntoViewIfNeeded()
  const yAntes = (await casilla.boundingBox())!.y
  await casilla.click()
  await expect(casilla).toBeChecked({ timeout: 30_000 })
  await expect(alumna.getByText(C.consentimiento.avisoSiConFila)).toBeVisible()
  const yDespues = (await casilla.boundingBox())!.y
  expect(Math.abs(yDespues - yAntes), 'la casilla no salta al marcar').toBeLessThan(40)
  await expect(alumna.locator('details[data-como-te-ve]')).toHaveCount(0)
  await expect(alumna.getByText(V.siComparte)).toBeVisible()
  const suya = alumna.locator('[data-fila-como-te-ve]')
  await expect(suya).toContainText(S.practicasYTramo(1, S.tramos.esta_semana))
  // Se abren todas las unidades para comparar los temas.
  for (const d of await suya.locator('details[data-unidad]').all()) await d.locator('summary').click()
  await foto(alumna, '02-alumna-vista-previa-compartiendo-390')

  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(1), { timeout: 60_000 })
  const deLaDocente = docente.locator(`[data-alumno="${materia}"]:visible`)
  await expect(deLaDocente.getByRole('rowheader', { name: ALUMNA_NOMBRE })).toBeVisible()
  // En la tabla de 1366 las prácticas y el tramo van en celdas separadas (sin « · »): mismo dato, otra forma.
  for (const parte of S.practicasYTramo(1, S.tramos.esta_semana).split(' · ')) await expect(deLaDocente).toContainText(parte)
  // CG7a: tabla y tarjeta están en el DOM y el CSS deja una sola a la vista; «Ver temas» se abre con un solo clic.
  await deLaDocente.getByRole('button', { name: S.verTemas }).click()
  await expect(deLaDocente.locator('details[data-unidad] summary:visible').first()).toBeVisible()
  await foto(docente, '03-docente-su-fila-1366')

  // Mismo dato, dos pantallas: los mismos textos de nivel, de tema y de unidad.
  // Solo los chips de la fila (`[data-chips]`): los resúmenes de las unidades abiertas dependen de qué ya se desplegó.
  const piezas = async (l: import('@playwright/test').Locator) => (await l.locator('[data-chips]:visible').first().innerText()).replace(/\s+/g, ' ').trim()
  expect(await piezas(suya), 'los tres chips').toMatch(/^\d+ bien \d+ regular \d+ flojos?$/)
  await expect(deLaDocente.locator('[data-chips]:visible').first()).toHaveText(/./)
  expect(await piezas(deLaDocente)).toEqual(await piezas(suya))
  const unidades = async (l: import('@playwright/test').Locator) => (await l.locator('details[data-unidad] summary:visible').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim())
  expect(await unidades(deLaDocente)).toEqual(await unidades(suya))
  for (const tema of temas.slice(0, 3)) {
    await expect(suya).toContainText(tema)
  }
  const api = await alumna.request.get(`/api/autodidacta/${materia}/curso`)
  const cuerpo = await api.json()
  expect(cuerpo.compartir).toBe(true)
  expect(cuerpo.comoTeVe.practicas).toBe(1)
  expect(cuerpo.comoTeVe.tramo).toBe('esta_semana')
})
