import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { capturaCompleta, entrarConId, sqlDeStaging } from './ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BR15 · Las capturas «después» de la tanda BR con el código nuevo (BR8 a BR12 y BR9 a BR11), en OSCURO y CLARO, a 390 y 1280,
 * SIN IA y con datos sembrados por SQL (prefijo `stg-br15-`, borrados al final). Cubre también lo que faltaba de oscuro de br1, br2 y br3.
 *
 *   Admin: la lista de /admin/programas con un programa de cada estado (y los alumnos que entraron), el editor de uno publicado
 *     (el link arriba), el diálogo de «Archivar» abierto (solo, y con un cambio sin guardar).
 *   Alumno: la página del link sin sesión (con código) y con sesión («¿Cuándo rendís?»), el link inactivo y el de un programa que no existe,
 *     y la materia (compartir en una línea con «Sí» y con «No», el control abierto con «Cambiar» y «Dejarlo así», y el control completo
 *     de quien nunca contestó).
 *
 * Cada pantalla: foto (docs/capturas/br15/), axe (WCAG 2.1 A y AA + buenas prácticas) y desborde horizontal. No falla por hallazgos:
 * los junta en docs/capturas/br15/hallazgos.json con prioridad (P1: axe crítico o serio · P2: axe moderado o desborde · P3: axe leve).
 * Se abortan (y se anotan) todos los POST/PUT/PATCH del navegador a /api/ y el spec falla si alguno es de los que escriben o generan.
 * Necesita las migraciones 071 y 072 en staging (sin ellas se salta) y `npm run dev:staging` en :3000 con BR8 a BR12 y BR9 a BR11.
 *
 *   BR1_ADMIN_ID=<id> npx playwright test e2e/br15-oscuro.spec.ts --workers=1 --project=escritorio --output=<carpeta>
 */
const SUFIJO = Date.now().toString(36)
const PREF = `stg-br15-${SUFIJO}`
const ADMIN_ID = process.env.BR1_ADMIN_ID ?? ''
const DIR = carpetaDeCapturas('br15')
const MODOS = ['oscuro', 'claro'] as const
const ANCHOS = [1280, 390] as const
const SLUG = { publicado: `stgbr15p${SUFIJO}`.slice(0, 15), archivado: `stgbr15a${SUFIJO}`.slice(0, 15), inexistente: 'zzzzzzz' }
const MATERIA = 'Didáctica General Ficticia BR15'
const CARRERA = 'Profesorado Ficticio de Primaria'
const TEMARIO = [
  { id: 'u-1', name: 'Unidad 1: El aula', topics: [{ id: 'u-1-t-1', name: 'El vínculo pedagógico' }, { id: 'u-1-t-2', name: 'La planificación' }] },
  { id: 'u-2', name: 'Unidad 2: Evaluar', topics: [{ id: 'u-2-t-1', name: 'Criterios de evaluación' }, { id: 'u-2-t-2', name: 'Rúbricas' }] },
]
const AGUS = `${PREF}-agus` // contestó «Sí»
const AGUS_NO = `${PREF}-agusno` // contestó «No»
const AGUS_SIN = `${PREF}-agussin` // nunca contestó
const AGUS_NUEVA = `${PREF}-agus0` // sin materia: entra por el link
const OTRAS = [`${PREF}-o1`, `${PREF}-o2`]

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
type Prioridad = 'P1' | 'P2' | 'P3'
interface Hallazgo { pantalla: string; ancho: number; modo: string; prioridad: Prioridad; tipo: string; detalle: string }
type Consentimiento = 'si' | 'no' | 'sin'
const hallazgos: Hallazgo[] = []
const notas: string[] = []
const escriturasAbortadas: string[] = []
let sql: Sql
let hayMigraciones = false
const ids = { publicado: 0, borrador: 0, archivado: 0 }
const materias: Record<string, number> = {}

mkdirSync(DIR, { recursive: true })
test.describe.configure({ mode: 'serial' })

const PRIORIDAD_AXE: Record<string, Prioridad> = { critical: 'P1', serious: 'P1', moderate: 'P2', minor: 'P3' }

async function ponerModo(page: Page, modo: (typeof MODOS)[number]) {
  await page.evaluate((m) => {
    try {
      localStorage.setItem('maestria-tema', m)
    } catch {
      /* sin storage */
    }
    document.documentElement.setAttribute('data-theme', m)
  }, modo)
  await page.waitForTimeout(250)
}

/** Foto, axe y desborde de la pantalla tal como está, en los dos modos, a cada ancho. `preparar` deja el estado a mirar (se repite a cada ancho). */
async function ver(page: Page, nombre: string, preparar?: () => Promise<void>) {
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: ancho >= 1000 ? 800 : 844 })
    await page.waitForTimeout(300)
    if (preparar) await preparar()
    expect(await page.getByRole('button', { name: /^Verificar/ }).count(), `${nombre}: empezó a rendir (gasta IA)`).toBe(0)
    for (const modo of MODOS) {
      await ponerModo(page, modo)
      await capturaCompleta(page, `${DIR}/${nombre}-${ancho}-${modo}.png`)
      const d = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
      if (d.sw > d.cw + 1) hallazgos.push({ pantalla: nombre, ancho, modo, prioridad: 'P2', tipo: 'desborde horizontal', detalle: `scrollWidth ${d.sw} > ${d.cw}` })
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('nextjs-portal').analyze()
      for (const v of violations) {
        hallazgos.push({
          pantalla: nombre,
          ancho,
          modo,
          prioridad: PRIORIDAD_AXE[String(v.impact)] ?? 'P3',
          tipo: `axe ${v.impact}`,
          detalle: `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 100)}`).slice(0, 3).join(' | ')}`,
        })
      }
    }
  }
}

/** Ninguna escritura del navegador a /api/ sale: es lo que impediría que algo genere con IA o cambie datos sembrados. */
async function sinEscrituras(page: Page) {
  await page.route('**/api/**', async (ruta) => {
    const pedido = ruta.request()
    if (pedido.method() === 'GET' || pedido.method() === 'HEAD') return ruta.continue()
    escriturasAbortadas.push(`${pedido.method()} ${new URL(pedido.url()).pathname}`)
    return ruta.abort('blockedbyclient')
  })
}

async function alumna(id: string, nombre: string) {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'particular', NOW(), NOW())`
}

/** `consentimiento`: «si» (marcó compartir), «no» (compartió y retiró) o «sin» (nunca contestó: ni fecha de compartir ni de retiro). */
async function materiaDe(id: string, consentimiento: Consentimiento, practicas: number, diasAlExamen: number): Promise<number> {
  const comparte = consentimiento === 'si'
  const [m] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen,
                                  programa_compartido_id, compartir_con_profe, compartido_en, retirado_en, created_at, updated_at)
    VALUES (${id}, ${MATERIA}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(TEMARIO)}::jsonb, 'Superior', 'upload', 'active', TRUE,
            CURRENT_DATE + ${diasAlExamen}::int, ${ids.publicado}, ${comparte},
            ${consentimiento === 'sin' ? null : new Date(Date.now() - 86_400_000).toISOString()},
            ${consentimiento === 'no' ? new Date().toISOString() : null}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  const porTema = JSON.stringify([{ tema: 'El vínculo pedagógico', correctas: 3, total: 4 }, { tema: 'Rúbricas', correctas: 0, total: 3 }])
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${id}, ${m.id}, 'diagnostico', ${porTema}::jsonb)`
  for (let i = 0; i < practicas; i++) await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${id}, ${m.id}, 'practica', ${porTema}::jsonb)`
  return Number(m.id)
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  const tablas = (await sql`SELECT to_regclass('public.programas_compartidos') AS a, to_regclass('public.opiniones_materia') AS b`) as { a: string | null; b: string | null }[]
  hayMigraciones = Boolean(tablas[0]?.a && tablas[0]?.b)
  if (!hayMigraciones) return
  // Un programa de cada estado: la lista los distingue por palabra, ícono y forma del borde.
  for (const [estado, slug, nombre] of [['publicado', SLUG.publicado, MATERIA], ['archivado', SLUG.archivado, `${MATERIA} (archivada)`], ['borrador', null, `${MATERIA} (borrador)`]] as const) {
    const [p] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el)
      VALUES (${slug}, ${nombre}, ${CARRERA}, 2, 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, ${estado}, ${PREF}, ${estado === 'borrador' ? null : new Date().toISOString()})
      RETURNING id
    `) as { id: number }[]
    ids[estado] = Number(p.id)
  }
  for (const [id, nombre] of [[AGUS, 'Agus Ficticia BR15'], [AGUS_NO, 'Agus No Ficticia BR15'], [AGUS_SIN, 'Agus Sin Ficticia BR15'], [AGUS_NUEVA, 'Agus Nueva BR15']] as const) await alumna(id, nombre)
  materias[AGUS] = await materiaDe(AGUS, 'si', 2, 20)
  materias[AGUS_NO] = await materiaDe(AGUS_NO, 'no', 1, 20)
  materias[AGUS_SIN] = await materiaDe(AGUS_SIN, 'sin', 0, 20)
  for (const [i, id] of OTRAS.entries()) {
    await alumna(id, `Otra ${i + 1} Ficticia BR15`)
    await materiaDe(id, i === 0 ? 'si' : 'sin', 1, 25)
  }
})

test.afterAll(async () => {
  writeFileSync(`${DIR}/hallazgos.json`, JSON.stringify({ hallazgos, notas, escriturasAbortadas }, null, 2))
  console.log(`[BR15] ${hallazgos.length} hallazgos (P1 ${hallazgos.filter((h) => h.prioridad === 'P1').length}, P2 ${hallazgos.filter((h) => h.prioridad === 'P2').length}, P3 ${hallazgos.filter((h) => h.prioridad === 'P3').length})`)
  for (const h of hallazgos) console.log(`[BR15] ${h.prioridad} ${h.pantalla} ${h.ancho} ${h.modo} · ${h.tipo} · ${h.detalle}`)
  for (const n of notas) console.log(`[BR15-NOTA] ${n}`)
  if (!sql) return
  const patron = `${PREF}-%`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${patron}`.catch(() => {})
  await sql`DELETE FROM users WHERE id LIKE ${patron}`.catch(() => {})
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch(() => {})
})

test.beforeEach(() => {
  test.skip(!hayMigraciones, 'Faltan las migraciones 071 y 072 en staging')
})

test('BR15 · admin: la lista con un programa de cada estado y el editor publicado con el diálogo de «Archivar»', async ({ page }) => {
  test.skip(!ADMIN_ID, 'Falta BR1_ADMIN_ID (un usuario de staging con email en ADMIN_EMAILS del dev server)')
  test.setTimeout(600_000)
  await sinEscrituras(page)
  await entrarConId(page, ADMIN_ID)
  const abrir = async (ruta: string, esperar: string | RegExp) => {
    await page.goto(ruta)
    await expect(page.getByRole('heading', { name: esperar }).first()).toBeVisible({ timeout: 60_000 })
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
  }

  await abrir('/admin/programas', /Programas/)
  // Los tres estados con su palabra: la lista de BR11d los distingue por forma y palabra, no solo por color.
  for (const estado of ['Publicado', 'Borrador', 'Archivado']) {
    if ((await page.getByText(estado, { exact: true }).count()) === 0) hallazgos.push({ pantalla: 'admin-programas-lista', ancho: 0, modo: '-', prioridad: 'P2', tipo: 'estado ausente', detalle: `No se ve la palabra «${estado}»` })
  }
  notas.push(`Lista: «N alumnos entraron» visible = ${await page.getByText(/alumnos? entr(ó|aron)/).count()}`)
  await ver(page, 'admin-programas-lista')

  await abrir(`/admin/programas/${SLUG.publicado}`, /.+/)
  await ver(page, 'admin-editor-publicado-link-arriba')

  const dialogo = page.getByRole('alertdialog')
  const abrirElDialogo = async () => {
    if ((await dialogo.count()) === 0) await page.getByRole('button', { name: 'Archivar', exact: true }).click()
    await expect(dialogo).toBeVisible()
  }
  await ver(page, 'admin-editor-archivar-dialogo', abrirElDialogo)
  await page.keyboard.press('Escape')
  await expect(dialogo).toHaveCount(0)

  // Con un cambio escrito y sin guardar: el diálogo lo dice (BR11b). No se guarda nada: las escrituras se abortan.
  await page.getByRole('textbox', { name: 'Tema 1 de la unidad 1' }).fill('Tema corregido sin guardar')
  await ver(page, 'admin-editor-archivar-dialogo-sin-guardar', abrirElDialogo)
  notas.push(`Diálogo con cambios sin guardar: aviso visible = ${await dialogo.getByText(/cambios sin guardar/).count()}`)
  await page.keyboard.press('Escape')
})

test('BR15 · el link sin sesión: con código, inactivo y de un programa que no existe', async ({ browser }) => {
  test.setTimeout(300_000)
  const contexto = await browser.newContext({ baseURL: BASE, locale: 'es-AR' })
  const page = await contexto.newPage()
  try {
    await sinEscrituras(page)
    await page.goto(`/preparar?programa=${SLUG.publicado}&codigo=NOVALE-27`)
    await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })
    await ver(page, 'preparar-sin-sesion')
    await page.goto(`/preparar?programa=${SLUG.archivado}`)
    await expect(page.getByRole('heading', { name: /ya no está activo/, level: 1 })).toBeVisible({ timeout: 60_000 })
    await ver(page, 'preparar-link-inactivo')
    await page.goto(`/preparar?programa=${SLUG.inexistente}`)
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    await ver(page, 'preparar-link-inexistente')
  } finally {
    await contexto.close()
  }
})

test('BR15 · el link con sesión y sin materia: «¿Cuándo rendís?», con la casilla marcada', async ({ browser }) => {
  test.setTimeout(300_000)
  const contexto = await browser.newContext({ baseURL: BASE, locale: 'es-AR' })
  const page = await contexto.newPage()
  try {
    await sinEscrituras(page)
    await entrarConId(page, AGUS_NUEVA)
    await page.goto(`/preparar?programa=${SLUG.publicado}&codigo=NOVALE-27`)
    await expect(page.getByText('¿Cuándo rendís?')).toBeVisible({ timeout: 60_000 })
    await ver(page, 'preparar-con-sesion')
    await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10))
    await page.getByRole('checkbox', { name: /Compartir mi progreso con el profe que me pasó este link/ }).check()
    await ver(page, 'preparar-con-sesion-fecha-y-casilla')
  } finally {
    await contexto.close()
  }
})

test('BR15 · la materia del alumno: compartir en una línea («Sí» y «No»), abierto con «Dejarlo así» y completo para quien nunca contestó', async ({ browser }) => {
  test.setTimeout(480_000)
  const contexto = await browser.newContext({ baseURL: BASE, locale: 'es-AR' })
  const page = await contexto.newPage()
  try {
    await sinEscrituras(page)
    const abrirMateria = async (id: string) => {
      await entrarConId(page, id)
      await page.goto(`/autodidacta/${materias[id]}`)
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    }

    await abrirMateria(AGUS)
    notas.push(`GET compartir (Agus) = ${JSON.stringify(await page.evaluate(async (id) => (await fetch(`/api/autodidacta/${id}/compartir`)).json(), materias[AGUS]))}`)
    await expect(page.locator('[data-compartir-en-una-linea]')).toBeVisible({ timeout: 60_000 })
    // BR8: la práctica de hoy va ANTES de «Compartir con tu profe» (quien llega a la materia viene a practicar).
    const orden = await page.evaluate(() => {
      const practica = document.querySelector('[data-practica-de-hoy]')
      const compartir = document.querySelector('[data-compartir-con-profe]')
      if (!practica || !compartir) return { practica: !!practica, compartir: !!compartir, practicaPrimero: false }
      return { practica: true, compartir: true, practicaPrimero: Boolean(practica.compareDocumentPosition(compartir) & Node.DOCUMENT_POSITION_FOLLOWING) }
    })
    notas.push(`Orden BR8 (práctica de hoy antes de «Compartir con tu profe»): ${JSON.stringify(orden)}`)
    expect(orden, 'BR8: la práctica va antes de «Compartir con tu profe»').toEqual({ practica: true, compartir: true, practicaPrimero: true })
    await ver(page, 'agus-materia-compartir-una-linea-si')

    const cambiar = page.getByRole('button', { name: 'Cambiar', exact: true })
    const dejarlo = page.getByRole('button', { name: 'Dejarlo así' })
    await ver(page, 'agus-materia-compartir-abierto-dejarlo-asi', async () => {
      if ((await dejarlo.count()) === 0) await cambiar.click()
      await expect(dejarlo).toBeVisible()
    })
    await dejarlo.click()
    notas.push(`«Dejarlo así» devuelve la línea = ${await page.locator('[data-compartir-en-una-linea]').count()}; foco en «Cambiar» = ${await cambiar.evaluate((el) => el === document.activeElement)}`)

    await abrirMateria(AGUS_NO)
    await expect(page.locator('[data-compartir-en-una-linea]')).toBeVisible({ timeout: 60_000 })
    await ver(page, 'agus-materia-compartir-una-linea-no')

    await abrirMateria(AGUS_SIN)
    await expect(page.getByRole('heading', { name: 'Compartir con tu profe' })).toBeVisible({ timeout: 60_000 })
    notas.push(`Quien nunca contestó: ve la línea = ${await page.locator('[data-compartir-en-una-linea]').count()} (debería ser 0) y «Dejarlo así» = ${await dejarlo.count()} (debería ser 0)`)
    await ver(page, 'agus-materia-compartir-completo-sin-contestar')
  } finally {
    await contexto.close()
  }
})

test('BR15 · el recorrido no escribió ni generó nada desde el navegador', () => {
  // `POST /api/student/contexto` lo manda solo la barra del alumno (recuerda qué tiene en una cookie): no genera ni escribe datos de la persona.
  const inofensivos = new Set(['POST /api/student/contexto'])
  const raros = escriturasAbortadas.filter((p) => !inofensivos.has(p))
  expect(raros, `Escrituras que el navegador intentó mandar: ${raros.join(', ')}`).toEqual([])
})
