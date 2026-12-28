import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { abrirElPracticar, entrarConId, IA_REAL, simularGeneracion, sqlDeStaging, capturaCompleta } from './ayudas'
import { guardarMedidas, hastaLaPrimeraPregunta, responderConDevolucion, segundos, vigilar } from './bp-ayudas'
import { ALUMNOS_DEL_PROGRAMA, AUTODIDACTA, COMPARTIR_PROGRESO, ENCUESTA, PREPARAR, PROGRAMAS_ADMIN, TRABAJO_PRACTICO } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

const PREPARAR_PROGRAMA = PREPARAR.programa

/**
 * BP / BR5 · Recorrido de BR: programas compartidos por link (BR1 admin, BR2 entrar por el link, BR3 compartir, BR4 encuesta; todos en loop4).
 * Los textos salen de `lib/textos.ts`. Plan: docs/tandas/tanda-br-2026-12-11.md, BR5.
 *
 *   BP_BR_ADMIN_ID=<id de un usuario de staging cuyo email esté en ADMIN_EMAILS del dev server> \
 *   npx playwright test e2e/bp-br.spec.ts --workers=1 --reporter=line          (el diagnóstico, la práctica y el TP con IA simulada; la lectura de los 3 programas la hace el servidor de :3000)
 *   BP_IA_REAL=1 BP_BR_ADMIN_ID=… npx playwright test e2e/bp-br.spec.ts …     (todo real: lectura de los 3 programas, diagnósticos, práctica y TP; el gasto queda en docs/capturas/bp/br5-gasto/medidas.json, sacado de ai_usage_log, y en docs/capturas/br5/gasto.json)
 *
 * Sin `BP_BR_ADMIN_ID` todo se saltea: la app no tiene ingreso de admin de prueba y no se toca `.env*` (igual que `aw4-hitos`).
 * Datos: solo los programas ficticios de `qa-fixtures/programas-terciario/`; lo cargado se borra al final (tabla de programas compartidos
 * de la migración 071) por el nombre del archivo.
 * Capturas: `docs/capturas/br5/`.
 */
const ADMIN_ID = process.env.BP_BR_ADMIN_ID ?? ''
/** Tope duro de BR5 (USD, medido en ai_usage_log): antes de cada test se mira lo gastado y, si pasó, se corta. */
const TOPE_USD = 2
const DIR = carpetaDeCapturas('br5')
const T0 = new Date()
const SUFIJO = Date.now().toString(36)
const AGUS_ID = `stg-br5-agus-${SUFIJO}`
const OTRA_ID = `stg-br5-otra-${SUFIJO}`
const AGUS = 'Agus Prueba BR5'
const OTRA = 'Segunda Prueba BR5'
const CODIGO = 'INSTITUTO-BR5'
const COMENTARIO = `Más ejemplos resueltos ${SUFIJO}`
const PROGRAMAS = [
  'qa-fixtures/programas-terciario/didactica-de-la-matematica.pdf',
  'qa-fixtures/programas-terciario/psicologia-educacional.docx',
  'qa-fixtures/programas-terciario/alfabetizacion-inicial.pdf',
]
const ARCHIVOS = PROGRAMAS.map((p) => p.split('/').at(-1)!)
const MOVIL = { width: 390, height: 844 }

test.describe.configure({ mode: 'serial' })
test.skip(!ADMIN_ID, 'BP_BR_ADMIN_ID sin definir: hace falta una cuenta de ADMIN_EMAILS que exista en staging (p. ej. stg-admin-qa)')

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql
/** Lo que deja el tramo de Mauro y usan los demás. */
let linkPublicado = '' // «/preparar?programa=<slug>&codigo=INSTITUTO-BR5»
let slugPublicado = ''
let slugArchivado = ''
const gasto: Record<string, unknown> = {}

/** Sin IA real: las unidades y temas de un .md ficticio («### Unidad N: …» y sus viñetas, hasta 5 por unidad), como los dejaría la lectura. */
function temarioDelFixture(archivo: string): { nombre: string; temario: { id: string; name: string; topics: { id: string; name: string }[] }[] } {
  const md = archivo.replace(/\.(pdf|docx)$/, '.md')
  const lineas = readFileSync(`qa-fixtures/programas-terciario/${md}`, 'utf8').split(/\r?\n/)
  const nombre = (lineas.find((l) => l.startsWith('# ')) ?? '# Programa').slice(2).trim()
  const unidades: { name: string; topics: string[] }[] = []
  for (const linea of lineas) {
    const u = /^###\s+(Unidad.*)$/.exec(linea)
    if (u) unidades.push({ name: u[1].trim(), topics: [] })
    else if (unidades.length && /^- /.test(linea) && unidades.at(-1)!.topics.length < 5) unidades.at(-1)!.topics.push(linea.slice(2).trim())
  }
  const validas = unidades.filter((u) => u.topics.length > 0)
  return { nombre, temario: validas.map((u, i) => ({ id: `u-${i + 1}`, name: u.name, topics: u.topics.map((name, j) => ({ id: `u-${i + 1}-t-${j + 1}`, name })) })) }
}

const marcaDeUnaFecha = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)

async function sembrarAlumna(id: string, nombre: string) {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, NOW(), NOW())`
}

/** Cuenta los clics de la persona (sobrevive a las navegaciones: va en sessionStorage). */
async function contarClics(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener('click', () => sessionStorage.setItem('__clics', String(Number(sessionStorage.getItem('__clics') ?? '0') + 1)), true)
  })
}
const clicsDe = (page: Page) => page.evaluate(() => Number(sessionStorage.getItem('__clics') ?? '0'))

/** Diagnóstico sin nota desde la materia recién creada, hasta ver el plan. Devuelve cuántas preguntas respondió. */
async function hacerElDiagnostico(page: Page, medidas: Record<string, unknown>, conFecha = true) {
  const t = Date.now()
  await page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }).click()
  medidas.segundosHastaLaPrimeraPreguntaDelDiagnostico = await hastaLaPrimeraPregunta(page, t)
  medidas.preguntasDelDiagnostico = await responderConDevolucion(page, 30) // BW4: el diagnóstico corrige y explica en cada pregunta
  await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()
  // El plan día por día necesita fecha de examen: quien eligió «No sé todavía» vuelve a la materia, sin ese bloque.
  if (conFecha) await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 60_000 })
  // Quien no marcó nada no «contestó»: ve el control completo, con «No» elegido.
  else await expect(page.getByRole('heading', { name: COMPARTIR_PROGRESO.titulo })).toBeVisible({ timeout: 60_000 })
}

/** Sin IA real: el TP por consignas también va simulado. Al corregir guarda el resultado, como el servidor real (es la 2.ª práctica de la encuesta). */
async function simularElTrabajoPractico(page: Page) {
  await page.route('**/api/autodidacta/*/trabajo-practico', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { accion?: string; temas?: string[]; consignas?: { id: string; tema: string }[] }
    if (pedido.accion === 'generar') {
      const consignas = (pedido.temas ?? []).slice(0, 3).map((tema, i) => ({ id: `c${i + 1}`, tema, tipo: 'explicar', enunciado: `Consigna ficticia ${i + 1}: explicá «${tema}».`, guia: 'Guía ficticia.', criterios: ['Nombra el concepto', 'Da un ejemplo'] }))
      return ruta.fulfill({ json: { consignas, firma: 'firma-ficticia-br5', emitidoEn: Date.now() } })
    }
    const correcciones = (pedido.consignas ?? []).map((c) => ({ consignaId: c.id, tema: c.tema, nivel: 'logrado', bien: 'Bien ficticio.', falto: 'Faltó ficticio.', sugerencia: 'Sugerencia ficticia.' }))
    const porTema = correcciones.map((c) => ({ tema: c.tema, correctas: 2, total: 2 }))
    const materia = new URL(ruta.request().url()).pathname.split('/')[3]
    const guardado = await page.request.post(`/api/autodidacta/${materia}/resultados`, { data: { tipo: 'practica', porTema, nota: null } })
    expect(guardado.ok(), 'no se pudo guardar el resultado del TP simulado').toBe(true)
    await ruta.fulfill({ json: { correcciones, porTema } })
  })
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await sembrarAlumna(AGUS_ID, AGUS)
  await sembrarAlumna(OTRA_ID, OTRA)
})

test.beforeEach(async () => {
  const [fila] = (await sql`
    SELECT COALESCE(SUM(estimated_cost_usd), 0)::float AS usd FROM ai_usage_log
    WHERE created_at >= ${T0.toISOString()} AND user_id IN (${ADMIN_ID}, ${AGUS_ID}, ${OTRA_ID})
  `.catch(() => [{ usd: 0 }])) as { usd: number }[]
  expect(fila.usd, `BR5 lleva USD ${fila.usd.toFixed(4)}: pasó el tope de ${TOPE_USD}, se corta`).toBeLessThan(TOPE_USD)
})

test.afterAll(async () => {
  if (!sql) return
  // El gasto sale de ai_usage_log ANTES de borrar a las alumnas (el log cae con ellas). Informe: docs/capturas/bp/br5-gasto/medidas.json.
  const filas = (await sql`
    SELECT user_id, endpoint, model, COUNT(*)::int AS llamadas, COALESCE(SUM(estimated_cost_usd), 0)::float AS usd
    FROM ai_usage_log
    WHERE created_at >= ${T0.toISOString()} AND user_id IN (${ADMIN_ID}, ${AGUS_ID}, ${OTRA_ID})
    GROUP BY user_id, endpoint, model ORDER BY user_id, usd DESC
  `.catch(() => [])) as { user_id: string; endpoint: string; model: string; llamadas: number; usd: number }[]
  const personas = (id: string) => (id === ADMIN_ID ? 'Mauro (admin)' : id === AGUS_ID ? 'Agus' : 'Segunda alumna')
  gasto.iaReal = IA_REAL
  gasto.porPersona = filas.map((f) => ({ persona: personas(f.user_id), endpoint: f.endpoint, modelo: f.model, llamadas: f.llamadas, usd: Math.round(f.usd * 10_000) / 10_000 }))
  gasto.totalUsd = Math.round(filas.reduce((a, f) => a + f.usd, 0) * 10_000) / 10_000
  // BR5 · el detalle por llamada (modelo, tokens y USD), de la misma fuente que BO1 (ai_usage_log). Sin datos de personas: solo ids ficticios traducidos a roles.
  const llamadas = (await sql`
    SELECT user_id, endpoint, model, status, input_tokens, output_tokens, estimated_cost_usd::float AS usd, created_at
    FROM ai_usage_log
    WHERE created_at >= ${T0.toISOString()} AND user_id IN (${ADMIN_ID}, ${AGUS_ID}, ${OTRA_ID})
    ORDER BY created_at
  `.catch(() => [])) as { user_id: string; endpoint: string; model: string; status: string | null; input_tokens: number | null; output_tokens: number | null; usd: number | null; created_at: string }[]
  mkdirSync(DIR, { recursive: true })
  writeFileSync(
    `${DIR}/gasto.json`,
    JSON.stringify(
      {
        iaReal: IA_REAL,
        fuente: 'ai_usage_log (estimated_cost_usd)',
        totalUsd: gasto.totalUsd,
        topeUsd: TOPE_USD,
        soloClaude: !llamadas.some((l) => /gemini/i.test(l.model)),
        llamadasAGemini: llamadas.filter((l) => /gemini/i.test(l.model)).length,
        resumen: gasto.porPersona,
        llamadas: llamadas.map((l) => ({ persona: personas(l.user_id), endpoint: l.endpoint, modelo: l.model, estado: l.status, tokensEntrada: l.input_tokens, tokensSalida: l.output_tokens, usd: l.usd, cuando: new Date(l.created_at).toISOString() })),
      },
      null,
      2,
    ),
  )
  await sql`DELETE FROM autodidacta_resultados WHERE user_id IN (${AGUS_ID}, ${OTRA_ID})`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id IN (${AGUS_ID}, ${OTRA_ID})`.catch(() => {})
  await sql`DELETE FROM opiniones_materia WHERE user_id IN (${AGUS_ID}, ${OTRA_ID})`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id IN (${AGUS_ID}, ${OTRA_ID})`.catch(() => {})
  await sql`DELETE FROM users WHERE id IN (${AGUS_ID}, ${OTRA_ID})`.catch(() => {})
  // Lo cargado por Mauro se identifica por el archivo de origen (los tres son ficticios).
  await sql`DELETE FROM programas_compartidos WHERE archivo_nombre = ANY(${ARCHIVOS}::text[])`.catch(() => {})
})

test.describe('BR5 · Mauro (admin, 1280 × 800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('BR1 · carga 3 programas de una vez, corrige una unidad, publica y copia el link con código; archiva otro', async ({ page }) => {
    test.setTimeout(IA_REAL ? 600_000 : 180_000)
    const { consola, cincoXX } = vigilar(page)
    const medidas: Record<string, unknown> = { persona: 'Mauro (admin)', ancho: 1280, iaReal: IA_REAL }
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await entrarConId(page, ADMIN_ID)
    await page.goto('/admin/programas')
    await expect(page.getByRole('heading', { name: PROGRAMAS_ADMIN.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(PROGRAMAS_ADMIN.faltaMigracion), 'falta correr la migración 071 en staging').toHaveCount(0)
    await page.screenshot({ path: `${DIR}/01-admin-programas-1280.png` })

    // 1 · Tres archivos de una vez. La lectura es la de BK1 (IA real con BP_IA_REAL=1; si no, la que tenga el servidor de :3000).
    // Sin BP_IA_REAL la lectura se simula (USD 0): tres borradores armados desde los .md ficticios y el POST de cada archivo
    // responde con el suyo. Con BP_IA_REAL=1 la lee el servidor con la IA de verdad.
    if (!IA_REAL) {
      const ids: number[] = []
      for (const archivo of ARCHIVOS) {
        const { nombre, temario } = temarioDelFixture(archivo)
        const [fila] = (await sql`
          INSERT INTO programas_compartidos (nombre, carrera, nivel, temario, archivo_nombre, estado, creado_por)
          VALUES (${nombre}, '', 'Superior', ${JSON.stringify(temario)}::jsonb, ${archivo}, 'borrador', ${`stg-br5-${SUFIJO}`})
          RETURNING id
        `) as { id: number }[]
        ids.push(Number(fila.id))
      }
      let pedidos = 0
      await page.route('**/api/admin/programas', async (ruta) => {
        if (ruta.request().method() !== 'POST') return ruta.continue()
        const i = pedidos++
        await ruta.fulfill({ json: { resultados: [{ archivo: ARCHIVOS[i], ok: true, id: ids[i] }] } })
      })
    }
    const t = Date.now()
    await page.getByLabel(PROGRAMAS_ADMIN.subir.etiqueta).setInputFiles(PROGRAMAS)
    await page.getByRole('button', { name: PROGRAMAS_ADMIN.subir.boton }).click()
    await expect(page.getByText(PROGRAMAS_ADMIN.subir.resumen(PROGRAMAS.length, 0))).toBeVisible({ timeout: IA_REAL ? 480_000 : 120_000 })
    medidas.segundosDeLaLecturaDeLosTres = segundos(t)
    await page.screenshot({ path: `${DIR}/02-tres-programas-leidos-1280.png` })

    // Se abren por id (mientras son borrador la clave es el id): no se depende del orden de la lista.
    const filas = (await sql`SELECT id, archivo_nombre FROM programas_compartidos WHERE archivo_nombre = ANY(${ARCHIVOS}::text[]) ORDER BY id DESC`) as { id: number; archivo_nombre: string }[]
    expect(filas.length, 'los tres programas quedaron cargados').toBe(PROGRAMAS.length)
    const idDe = (archivo: string) => filas.find((f) => f.archivo_nombre === archivo)!.id

    // 2 · El primero: corrige el nombre de una unidad, guarda, publica, le suma un código y copia el link y el mensaje.
    await page.goto(`/admin/programas/${idDe(ARCHIVOS[0])}`)
    await expect(page.getByLabel(PROGRAMAS_ADMIN.editor.nombreDeUnidad(1))).toBeVisible({ timeout: 60_000 })
    await page.getByLabel(PROGRAMAS_ADMIN.editor.nombreDeUnidad(1)).fill('Unidad 1 corregida a mano')
    await page.getByRole('button', { name: PROGRAMAS_ADMIN.editor.guardar }).click()
    await expect(page.getByText(PROGRAMAS_ADMIN.editor.guardado)).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: PROGRAMAS_ADMIN.estado.publicar, exact: true }).click()
    await expect(page.getByText(PROGRAMAS_ADMIN.estado.publicado)).toBeVisible({ timeout: 30_000 })
    await page.getByLabel(PROGRAMAS_ADMIN.compartir.codigo).fill(CODIGO)
    await page.getByRole('button', { name: PROGRAMAS_ADMIN.compartir.copiarLink }).click()
    await expect(page.getByText(PROGRAMAS_ADMIN.compartir.copiado)).toBeVisible()
    const link = await page.evaluate(() => navigator.clipboard.readText())
    expect(link).toMatch(new RegExp(`/preparar\\?programa=[a-z0-9-]+&codigo=${CODIGO}$`, 'i'))
    linkPublicado = link.replace(/^https?:\/\/[^/]+/, '')
    slugPublicado = new URL(link).searchParams.get('programa')!
    medidas.linkCopiado = linkPublicado
    await page.getByRole('button', { name: PROGRAMAS_ADMIN.compartir.copiarMensaje }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(link)
    await page.screenshot({ path: `${DIR}/03-publicado-con-link-1280.png` })

    // 3 · El segundo: se publica y se archiva (para probar el link inactivo).
    await page.goto(`/admin/programas/${idDe(ARCHIVOS[1])}`)
    await page.getByRole('button', { name: PROGRAMAS_ADMIN.estado.publicar, exact: true }).click()
    await expect(page.getByText(PROGRAMAS_ADMIN.estado.publicado)).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: PROGRAMAS_ADMIN.compartir.copiarLink }).click()
    slugArchivado = new URL(await page.evaluate(() => navigator.clipboard.readText())).searchParams.get('programa')!
    await page.getByRole('button', { name: PROGRAMAS_ADMIN.estado.archivar, exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: PROGRAMAS_ADMIN.estado.archivarConfirmar, exact: true }).click()
    await expect(page.getByText(PROGRAMAS_ADMIN.estado.archivado)).toBeVisible({ timeout: 30_000 })
    await page.screenshot({ path: `${DIR}/04-archivado-1280.png` })

    medidas.erroresDeConsola = consola
    medidas.respuestas5xx = cincoXX
    guardarMedidas('br5-mauro', medidas)
    expect(cincoXX, 'respuestas 5xx').toEqual([])
  })
})

test.describe('BR5 · Agus (390 × 844)', () => {
  test.use({ viewport: MOVIL })

  test('BR2/BR3/BR4 · el link → Google → «¿Cuándo rendís?» → compartir → diagnóstico → práctica y TP → encuesta → reabre el link', async ({ page }) => {
    test.setTimeout(900_000)
    expect(linkPublicado, 'el tramo de Mauro tiene que haber publicado el link').toBeTruthy()
    await simularGeneracion(page, { diagnostico: { userId: AGUS_ID } }) // CS2: el diagnóstico trae el cobro firmado (CQ1)
    if (!IA_REAL) await simularElTrabajoPractico(page)
    await contarClics(page)
    const { consola, cincoXX } = vigilar(page)
    const medidas: Record<string, unknown> = { persona: 'Agus', ancho: MOVIL.width, iaReal: IA_REAL }
    const foto = (nombre: string) => page.screenshot({ path: `${DIR}/agus/${nombre}-390.png` })
    const t0 = Date.now()

    // 1 · El link, sin cuenta: la página del programa y «Entrá con Google».
    await page.goto(linkPublicado)
    await expect(page.locator('[data-preparar="programa-sin-cuenta"]')).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(PREPARAR_PROGRAMA.entrar).first()).toBeVisible()
    await foto('01-el-link')

    // 2 · Entra (el ingreso de desarrollo hace de Google) y vuelve al link: «¿Cuándo rendís?» y la casilla, sin marcar de antemano.
    await entrarConId(page, AGUS_ID)
    await page.goto(linkPublicado)
    const form = page.locator('[data-empezar-con-el-programa]')
    await expect(form.getByText(PREPARAR_PROGRAMA.cuando.titulo)).toBeVisible({ timeout: 60_000 })
    const casilla = form.getByRole('checkbox')
    await expect(casilla).not.toBeChecked()
    expect((await casilla.boundingBox())!.height).toBeGreaterThanOrEqual(20)
    await form.getByLabel(PREPARAR_PROGRAMA.cuando.fecha).fill(marcaDeUnaFecha(25))
    await casilla.check()
    await foto('02-cuando-rendis-y-compartir')
    const t = Date.now()
    await form.getByRole('button', { name: PREPARAR_PROGRAMA.empezar }).click()
    await page.waitForURL(/\/autodidacta\/\d+/, { timeout: 90_000 })
    const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
    medidas.segundosDelLinkALaMateria = segundos(t)
    const [fila] = (await sql`SELECT compartir_con_profe, programa_compartido_id, personal FROM teacher_programs WHERE id = ${materia} AND user_id = ${AGUS_ID}`) as { compartir_con_profe: boolean; programa_compartido_id: number | null; personal: boolean }[]
    expect(fila, 'la materia es de Agus').toBeTruthy()
    expect(fila.programa_compartido_id, 'queda enlazada al programa').not.toBeNull()
    expect(fila.compartir_con_profe, 'aceptó compartir').toBe(true)
    await expect(page.getByText(COMPARTIR_PROGRESO.lineaSi)).toBeVisible({ timeout: 60_000 })
    await foto('03-la-materia')

    // 3 · Diagnóstico sin nota (IA real con BP_IA_REAL=1).
    await hacerElDiagnostico(page, medidas)
    await foto('04-plan')

    // 4 · Práctica de hoy y un TP: son las dos prácticas que disparan la encuesta.
    let t2 = Date.now()
    await page.getByRole('button', { name: /^Práctica de hoy/ }).click()
    medidas.segundosHastaLaPrimeraPreguntaDeLaPractica = await hastaLaPrimeraPregunta(page, t2)
    medidas.preguntasDeLaPractica = await responderConDevolucion(page)
    await page.getByRole('link', { name: AUTODIDACTA.volverAMiPlan }).click()
    await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 60_000 })
    const bloque = page.locator('[data-practicar-a-medida]')
    await abrirElPracticar(page)
    await bloque.scrollIntoViewIfNeeded()
    // El servidor de desarrollo puede recompilar y reiniciar el estado del bloque: se vuelve a elegir hasta que «Empezar» aparezca.
    await expect(async () => {
      await bloque.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
      await bloque.getByRole('button', { name: AUTODIDACTA.practicar.trabajoPractico, exact: true }).click()
      await expect(bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP })).toBeVisible({ timeout: 5_000 })
    }).toPass({ timeout: 60_000 })
    t2 = Date.now()
    await bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP }).click()
    await expect(page.getByRole('heading', { name: TRABAJO_PRACTICO.titulo, level: 1 })).toBeVisible({ timeout: 180_000 })
    medidas.segundosHastaLasConsignas = segundos(t2)
    const consignas = page.getByRole('textbox', { name: /^Consigna \d+ de \d+/ })
    // BW5: las consignas van de a una, con su pestaña.
    const pestanas = page.getByRole('navigation', { name: TRABAJO_PRACTICO.navegacion }).getByRole('button')
    await expect(pestanas.first()).toBeVisible()
    const cuantas = await pestanas.count()
    for (let i = 0; i < cuantas; i++) {
      await pestanas.nth(i).click()
      await consignas.fill('Es lo que se enseña primero con situaciones concretas y después se escribe y se generaliza.')
    }
    t2 = Date.now()
    await page.getByRole('button', { name: TRABAJO_PRACTICO.entregar }).click()
    await expect(page.getByRole('heading', { name: TRABAJO_PRACTICO.devolucionTitulo })).toBeVisible({ timeout: 180_000 })
    medidas.segundosHastaLaDevolucionDelTP = segundos(t2)
    await page.getByRole('button', { name: TRABAJO_PRACTICO.volver }).click()

    // 5 · La encuesta (BR4): no bloquea, se contesta una vez y no vuelve.
    await page.goto(`/autodidacta/${materia}`)
    const encuesta = page.locator('[data-encuesta="segunda_practica"]')
    await expect(encuesta.getByRole('heading', { name: ENCUESTA.segundaPractica.titulo })).toBeVisible({ timeout: 60_000 })
    await foto('05-la-encuesta')
    await encuesta.getByRole('button', { name: '4 de 5' }).click()
    await encuesta.getByRole('button', { name: ENCUESTA.segundaPractica.opciones.si, exact: true }).click()
    await encuesta.getByLabel(ENCUESTA.segundaPractica.cambiarias).fill(COMENTARIO)
    await encuesta.getByRole('button', { name: ENCUESTA.enviar }).click()
    await expect(encuesta.getByText(ENCUESTA.gracias)).toBeVisible()
    await page.reload()
    await expect(page.getByText(COMPARTIR_PROGRESO.lineaSi)).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('heading', { name: ENCUESTA.segundaPractica.titulo })).toHaveCount(0)
    await foto('06-sin-encuesta-de-nuevo')

    // 6 · Reabre el link: cae en la MISMA materia y no se duplica (con el código del link también).
    await page.goto(linkPublicado)
    await page.waitForURL(new RegExp(`/autodidacta/${materia}(\\?|$)`), { timeout: 60_000 })
    const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ${AGUS_ID} AND programa_compartido_id IS NOT NULL`) as { n: number }[]
    expect(n, 'la materia no se duplicó').toBe(1)
    await foto('07-reabre-el-link')

    medidas.clicsDesdeElLinkHastaAhora = await clicsDe(page)
    medidas.segundosTotales = segundos(t0)
    medidas.erroresDeConsola = consola
    medidas.respuestas5xx = cincoXX
    guardarMedidas('br5-agus', medidas)
    expect(cincoXX, 'respuestas 5xx').toEqual([])
  })

  test('BR3 · la segunda alumna no marca «Compartir»: entra y hace el diagnóstico igual', async ({ page }) => {
    test.setTimeout(600_000)
    expect(linkPublicado).toBeTruthy()
    await simularGeneracion(page, { diagnostico: { userId: OTRA_ID } })
    const medidas: Record<string, unknown> = { persona: 'Segunda alumna', ancho: MOVIL.width, iaReal: IA_REAL }
    await entrarConId(page, OTRA_ID)
    await page.goto(linkPublicado)
    const form = page.locator('[data-empezar-con-el-programa]')
    await expect(form.getByText(PREPARAR_PROGRAMA.cuando.titulo)).toBeVisible({ timeout: 60_000 })
    await expect(form.getByRole('checkbox')).not.toBeChecked()
    await form.getByRole('button', { name: PREPARAR_PROGRAMA.cuando.noSe }).click()
    await page.screenshot({ path: `${DIR}/otra/01-sin-compartir-390.png` })
    await form.getByRole('button', { name: PREPARAR_PROGRAMA.empezar }).click()
    await page.waitForURL(/\/autodidacta\/\d+/, { timeout: 90_000 })
    const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
    const [fila] = (await sql`SELECT compartir_con_profe FROM teacher_programs WHERE id = ${materia} AND user_id = ${OTRA_ID}`) as { compartir_con_profe: boolean }[]
    expect(fila.compartir_con_profe, 'no aceptó compartir').toBe(false)
    await hacerElDiagnostico(page, medidas, false)
    await page.screenshot({ path: `${DIR}/otra/02-plan-390.png` })
    guardarMedidas('br5-otra', medidas)
  })
})

test.describe('BR5 · Mauro mira los números y los links inactivos', () => {
  test('el admin (1280) ve entrar a las dos, los demás números solo de Agus (BR3b) y con nombre solo a Agus; también su comentario', async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: 1280, height: 800 })
    await entrarConId(page, ADMIN_ID)
    await page.goto(`/admin/programas/${slugPublicado}/alumnos`)
    await expect(page.getByRole('heading', { name: ALUMNOS_DEL_PROGRAMA.titulo })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(ALUMNOS_DEL_PROGRAMA.entraron).locator('xpath=following-sibling::dd')).toHaveText('2')
    // BR3b: aceptó 1 de 2, así que lo demás cuenta solo a Agus y no delata a la otra alumna.
    await expect(page.getByText(ALUMNOS_DEL_PROGRAMA.aceptaronNumero).locator('xpath=following-sibling::dd')).toHaveText('1')
    await expect(page.getByText(ALUMNOS_DEL_PROGRAMA.diagnostico + ALUMNOS_DEL_PROGRAMA.soloAceptaronEtiqueta, { exact: true }).locator('xpath=following-sibling::dd')).toHaveText('1')
    await expect(page.getByText(ALUMNOS_DEL_PROGRAMA.soloAceptaron(1))).toBeVisible()
    await expect(page.getByText(AGUS)).toBeVisible()
    await expect(page.getByText(OTRA), 'quien no aceptó no aparece por nombre').toHaveCount(0)
    await capturaCompleta(page, `${DIR}/admin-alumnos-1280.png`)

    await page.goto('/admin/opiniones')
    await expect(page.locator('li', { hasText: COMENTARIO })).toContainText(AGUS)
    await capturaCompleta(page, `${DIR}/admin-opiniones-1280.png`)
  })

  test('un link archivado y un slug inventado (390, sin sesión): «Este link ya no está activo»', async ({ browser }) => {
    expect(slugArchivado).toBeTruthy()
    const contexto = await browser.newContext({ baseURL: BASE, viewport: MOVIL, locale: 'es-AR' })
    const page = await contexto.newPage()
    const { cincoXX } = vigilar(page)
    try {
      for (const [nombre, slug] of [['archivado', slugArchivado], ['inventado', 'no-existe-zzz']] as const) {
        const respuesta = await page.goto(`/preparar?programa=${slug}`)
        expect(respuesta?.status(), nombre).toBeLessThan(500)
        await expect(page.locator('[data-preparar="programa-inactivo"]')).toBeVisible({ timeout: 60_000 })
        await expect(page.getByRole('heading', { level: 1, name: PREPARAR_PROGRAMA.linkInactivo })).toBeVisible()
        await expect(page.getByText(PREPARAR_PROGRAMA.entrar)).toHaveCount(0)
        await page.screenshot({ path: `${DIR}/inactivo/${nombre}-390.png` })
      }
      expect(cincoXX, 'respuestas 5xx').toEqual([])
    } finally {
      await contexto.close()
    }
  })
})
