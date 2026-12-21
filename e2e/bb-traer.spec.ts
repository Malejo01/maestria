import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { huellaDePregunta } from '../lib/banco-huella'
import { EXAMEN_VIEJO as EV, IMPORTAR_MOODLE as IM } from '../lib/textos'

/**
 * BB4 · Aceptación de la tanda BB con la IA simulada.
 *
 *  1. De un examen viejo al banco: un docente con una materia con temas sube
 *     `qa-fixtures/bb1/examen-matematica.pdf` → edita una pregunta → acepta → aparece en el banco,
 *     y la que el verificador simulado marca «mal» sale con «Para revisar».
 *  2. Moodle XML al banco: vista previa con el Cloze saltado y su motivo → confirmar → aparecen las
 *     nuevas; repetir el mismo archivo no duplica.
 *
 * La IA va simulada en el navegador (`page.route`), como el resto de los e2e: ni la lectura del examen ni
 * el verificador llaman a un modelo. Como el navegador es el que responde a `aceptar`, el spec escribe en
 * `banco_guardadas` lo que escribiría el servidor (misma huella, misma marca `revisar`); la lógica del
 * servidor (verificador, cupo, materia ajena) la cubren los tests de las rutas. La importación de Moodle
 * es la ruta REAL: no usa IA.
 *
 * Datos ficticios con el prefijo «E2E BB4», un docente nuevo (plan pago) y limpieza al final: borrar al
 * docente borra en cascada su materia y su banco.
 *
 *   npx playwright test e2e/bb-traer.spec.ts      (necesita `npm run dev:staging` en :3000)
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-bb4-${SUFIJO}`
const MATERIA = `E2E BB4 Matemática ${SUFIJO}`
const TEMA = 'Ecuaciones lineales'
const GRAVES = new Set(['critical', 'serious'])

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let materiaId = 0

async function limpiar(sql: Sql) {
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`.catch(() => {})
}

async function armar(sql: Sql) {
  await limpiar(sql)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba BB4', 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  await sql`UPDATE users SET plan_nivel = 5, plan_vence_el = NOW() + INTERVAL '90 days' WHERE id = ${DOCENTE_ID}`
  const unidades = [{ name: 'Unidad 1', topics: [{ id: 't1', name: TEMA }] }]
  const [m] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
    VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify(unidades)}::jsonb) RETURNING id
  `) as { id: number }[]
  materiaId = Number(m.id)
}

async function auditar(page: Page, ruta: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .exclude('nextjs-portal')
    .analyze()
  const detalle = (v: (typeof violations)[number]) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 120)}`).slice(0, 4).join(' | ')}`
  const leves = violations.filter((v) => !GRAVES.has(String(v.impact))).map(detalle)
  if (leves.length) test.info().annotations.push({ type: `axe leve (${ruta})`, description: leves.join(' || ') })
  expect.soft(violations.filter((v) => GRAVES.has(String(v.impact))).map(detalle), `${ruta} a 390 px: violaciones serias o críticas`).toEqual([])
}

async function entrar(page: Page) {
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
    await boton.click()
  })
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
}

test.beforeAll(async () => {
  await armar(await sqlDeStaging())
})
test.afterAll(async () => {
  await limpiar(await sqlDeStaging())
})

test('BB4 · un examen viejo (PDF) → editar → aceptar → al banco, con la marca del verificador', async ({ page }) => {
  test.setTimeout(180_000)
  const sql = await sqlDeStaging()
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)

  // La IA simulada: lo que «leyó» del examen-matematica.pdf (qa-fixtures/bb1/esperadas.json). El sufijo evita choques entre corridas.
  const enunciado = (n: number, t: string) => `${t} [${SUFIJO}-${n}]`
  const candidata = (numero: number, pregunta: Record<string, unknown>, revisar: string[] = []) => ({
    numero,
    tema: TEMA,
    revisar,
    pregunta: { explanation: '', topic: TEMA, topicName: TEMA, ...pregunta },
  })
  const candidatas = [
    candidata(1, { type: 'multiple_choice', question: enunciado(1, 'Resolvé: 2x + 6 = 14. ¿Cuánto vale x?'), options: ['2', '4', '8', '10'], correctAnswer: 1 }),
    candidata(2, { type: 'true_false', question: enunciado(2, 'La ecuación x + 3 = 3 + x tiene infinitas soluciones.'), correctAnswer: true }),
    candidata(3, { type: 'numeric', question: enunciado(3, 'Calculá el valor de x en 5x = 45.'), correctAnswer: 9 }),
  ]
  let pedidoDeLectura: { cuerpo: string; url: string } | null = null
  await page.route('**/api/teacher/banco/examen-viejo/leer', async (ruta) => {
    pedidoDeLectura = { url: ruta.request().url(), cuerpo: (ruta.request().postDataBuffer() ?? Buffer.alloc(0)).toString('latin1') }
    await ruta.fulfill({ json: { candidatas, salteadas: [{ numero: 4, motivo: EV.salteadas.otroTipo }], temas: [TEMA] } })
  })
  // El verificador simulado dice «mal» de la pregunta 2 y «ok» del resto; el guardado es el del servidor.
  let aceptadas: Record<string, unknown>[] = []
  await page.route('**/api/teacher/banco/examen-viejo/aceptar', async (ruta) => {
    const cuerpo = ruta.request().postDataJSON() as { materiaId: number; preguntas: Record<string, unknown>[] }
    aceptadas = cuerpo.preguntas
    const resultados = []
    for (const p of cuerpo.preguntas) {
      const mal = String(p.question).includes(`[${SUFIJO}-2]`)
      const guardada = mal ? { ...p, revisar: { motivo: 'verificador_dice_mal' } } : p
      await sql`
        INSERT INTO banco_guardadas (teacher_id, huella, pregunta, tipo, materia_id, materia, tema)
        VALUES (${DOCENTE_ID}, ${huellaDePregunta(p)}, ${JSON.stringify(guardada)}::jsonb, ${String(p.type)}, ${cuerpo.materiaId}, ${MATERIA}, ${String(p.topicName ?? '')})
      `
      resultados.push({ estado: 'guardada', yaEstaba: false, verificacion: mal ? 'mal' : 'ok', revisar: mal })
    }
    await ruta.fulfill({ json: { resultados } })
  })

  // Desde el banco, el botón lleva a la pantalla.
  await page.goto('/teacher/banco')
  await page.getByRole('link', { name: EV.boton }).click()
  await expect(page).toHaveURL(/\/teacher\/banco\/traer/)
  await expect(page.getByRole('heading', { level: 1, name: EV.titulo })).toBeVisible()
  await expect(page.getByRole('combobox', { name: EV.materia, exact: true }).locator('option', { hasText: MATERIA })).toHaveCount(1, { timeout: 30_000 })
  await auditar(page, '/teacher/banco/traer (inicio)')

  // Sube el PDF de verdad (el archivo ficticio del repo) y elige la materia.
  await page.getByRole('combobox', { name: EV.materia, exact: true }).selectOption(String(materiaId))
  await page.getByLabel(EV.archivo, { exact: true }).setInputFiles('qa-fixtures/bb1/examen-matematica.pdf')
  await page.getByRole('button', { name: EV.leer }).click()
  await expect(page.locator('[data-candidata]')).toHaveCount(3, { timeout: 30_000 })
  expect(pedidoDeLectura!.cuerpo).toContain('examen-matematica.pdf')
  expect(pedidoDeLectura!.cuerpo).toContain(String(materiaId))
  await expect(page.locator('[data-salteada]')).toContainText(EV.salteadas.otroTipo)
  await auditar(page, '/teacher/banco/traer (revisión)')

  // Edita el enunciado de la primera y acepta las tres.
  const editado = enunciado(1, 'Resolvé 2x + 6 = 14 y decí cuánto vale x.')
  await page.locator('[data-candidata="1"]').getByLabel(/^Enunciado(\s|$)/).fill(editado)
  await page.getByRole('button', { name: EV.aceptar(3) }).click()
  await expect(page.locator('[data-listo]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-listo]')).toContainText(EV.resultado.guardadas(3))
  await expect(page.locator('[data-listo] [data-para-revisar]')).toContainText(EV.resultado.paraRevisar(1))
  expect(aceptadas.map((p) => p.question)).toContain(editado)
  expect(aceptadas.every((p) => p.topicName === TEMA)).toBe(true)

  // Aparecen en el banco; la que dijo «mal» lleva la marca y las otras no.
  await page.getByRole('link', { name: EV.resultado.verBanco }).click()
  await expect(page).toHaveURL(/\/teacher\/banco$/)
  await page.getByRole('searchbox', { name: 'Buscar en el texto' }).fill(`[${SUFIJO}-`)
  await expect(page.locator('[data-pregunta-del-banco]')).toHaveCount(3, { timeout: 30_000 })
  await expect(page.locator('[data-pregunta-del-banco]', { hasText: editado })).toHaveCount(1)
  await expect(page.locator('[data-para-revisar]')).toHaveCount(1)
  await expect(page.locator('[data-pregunta-del-banco]', { hasText: `[${SUFIJO}-2]` }).locator('[data-para-revisar]')).toContainText(EV.marca.paraRevisar)
})

test('BB4 · Moodle XML al banco: vista previa con el Cloze y su motivo, confirmar, y repetir no duplica', async ({ page }) => {
  test.setTimeout(180_000)
  const sql = await sqlDeStaging()
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<quiz>
  <question type="category"><category><text>$course$/top/E2E BB4</text></category></question>
  <question type="multichoice">
    <name><text>Par ${SUFIJO}</text></name>
    <questiontext format="html"><text>&lt;p&gt;¿Cuál de estos números es par? [${SUFIJO}-m1]&lt;/p&gt;</text></questiontext>
    <generalfeedback format="html"><text>Los pares terminan en 0, 2, 4, 6 u 8.</text></generalfeedback>
    <single>true</single>
    <answer fraction="0" format="html"><text>3</text></answer>
    <answer fraction="100" format="html"><text>8</text></answer>
    <answer fraction="0" format="html"><text>7</text></answer>
  </question>
  <question type="truefalse">
    <name><text>Suma ${SUFIJO}</text></name>
    <questiontext format="html"><text>&lt;p&gt;2 + 2 es 4. [${SUFIJO}-m2]&lt;/p&gt;</text></questiontext>
    <answer fraction="100"><text>true</text></answer>
    <answer fraction="0"><text>false</text></answer>
  </question>
  <question type="multianswer">
    <name><text>Cloze ${SUFIJO}</text></name>
    <questiontext format="html"><text>&lt;p&gt;La capital es {1:SHORTANSWER:=Lima} [${SUFIJO}-m3]&lt;/p&gt;</text></questiontext>
  </question>
</quiz>`
  const archivo = { name: 'moodle-e2e-bb4.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) }

  await page.goto('/teacher/importar')
  const campo = page.getByLabel(IM.archivo, { exact: true })
  await expect(page.getByRole('combobox', { name: IM.materia, exact: true }).locator('option', { hasText: MATERIA })).toHaveCount(1, { timeout: 30_000 })
  await page.getByRole('combobox', { name: IM.materia, exact: true }).selectOption(String(materiaId))
  await expect(page.getByRole('radio', { name: new RegExp(IM.destino.banco) })).toBeChecked({ timeout: 30_000 })
  await auditar(page, '/teacher/importar (inicio)')

  // Vista previa: dos entran y el Cloze se saltea, con su motivo.
  await campo.setInputFiles(archivo)
  await expect(page.locator('[data-importable]')).toHaveCount(2)
  await expect(page.locator('[data-salteada]')).toHaveCount(1)
  await expect(page.locator('[data-salteada]')).toContainText('Cloze')
  await expect(page.locator('[data-salteada]')).toContainText('no se importa')
  await expect(page.locator('[data-vista-banco]')).toContainText(IM.banco.resumen(2, 0, 0), { timeout: 30_000 })
  await auditar(page, '/teacher/importar (vista previa)')

  // Confirmar: quedan 2 en el banco.
  await page.getByRole('button', { name: IM.banco.guardar(2) }).click()
  await expect(page.locator('[data-importado-banco]')).toContainText(IM.banco.listo(2, 0), { timeout: 30_000 })
  const contar = async () => Number(((await sql`SELECT COUNT(*)::int AS n FROM banco_guardadas WHERE teacher_id = ${DOCENTE_ID} AND pregunta ->> 'question' LIKE ${`%[${SUFIJO}-m%`}`) as { n: number }[])[0].n)
  expect(await contar()).toBe(2)
  await page.getByRole('link', { name: IM.verBanco }).click()
  await page.getByRole('searchbox', { name: 'Buscar en el texto' }).fill(`[${SUFIJO}-m`)
  await expect(page.locator('[data-pregunta-del-banco]')).toHaveCount(2, { timeout: 30_000 })

  // Repetir el mismo archivo: ya las tiene, no se duplican.
  await page.goto('/teacher/importar')
  await page.getByRole('combobox', { name: IM.materia, exact: true }).selectOption(String(materiaId))
  await page.getByLabel(IM.archivo, { exact: true }).setInputFiles(archivo)
  await expect(page.locator('[data-vista-banco]')).toContainText(IM.banco.resumen(0, 2, 0), { timeout: 30_000 })
  await expect(page.locator('[data-vista-banco]')).toContainText(IM.banco.nadaNuevo)
  await expect(page.locator('[data-repetida]')).toHaveCount(2)
  await expect(page.getByRole('button', { name: IM.banco.guardar(0) })).toBeDisabled()
  expect(await contar()).toBe(2)
})
