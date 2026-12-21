import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging, capturaCompleta } from './ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BR7 · El recorrido de ux-ui de la tanda BR, SIN IA y con datos sembrados por SQL (prefijo `stg-br7-`).
 *
 *   Admin (1280 y 390): /admin/programas (lista), el editor de un borrador, el editor de uno publicado con su link,
 *     «Alumnos y números» (/admin/programas/<clave>/alumnos) y /admin/opiniones.
 *   Agus (390 y 320): la página del link sin sesión, «¿Cuándo rendís?» con la casilla y su descripción, su materia con
 *     «Compartir con tu profe» y la encuesta (sembrada: 2 prácticas), y el post-examen de otra alumna (examen vencido).
 *
 * En cada pantalla, en claro y oscuro: foto (docs/capturas/br7/), axe (WCAG 2.1 A y AA + buenas prácticas) y desborde
 * horizontal. No falla por hallazgos: los junta en docs/capturas/br7/hallazgos.json con prioridad
 * (P1: axe crítico o serio · P2: axe moderado o desborde · P3: axe leve) más las notas a mano.
 *
 * Nada llega a generar: se abortan (y se anotan) todos los POST que haga el navegador a /api/ y el spec falla si alguno
 * pasa o si aparece el botón «Verificar» (empezar a rendir). Con las migraciones 071 y 072 en staging; sin ellas se salta.
 *
 *   BR1_ADMIN_ID=<id> npx playwright test e2e/br7-recorrido.spec.ts --workers=1 --project=escritorio --output=<carpeta>
 *     (BR1_ADMIN_ID: un usuario de staging cuyo email esté en ADMIN_EMAILS del dev server; sin él se salta la parte de admin.
 *      scripts/qa/admin-de-prueba-staging.ts arma uno.)
 *   Necesita `npm run dev:staging` en :3000. Todo se borra al final.
 */
const SUFIJO = Date.now().toString(36)
const PREF = `stg-br7-${SUFIJO}`
const ADMIN_ID = process.env.BR1_ADMIN_ID ?? ''
const DIR = carpetaDeCapturas('br7')
const MODOS = ['claro', 'oscuro'] as const
const SLUG = { publicado: `stgbr7p${SUFIJO}`.slice(0, 15), archivado: `stgbr7a${SUFIJO}`.slice(0, 15) }
const MATERIA = 'Didáctica General Ficticia BR7'
const CARRERA = 'Profesorado Ficticio de Primaria'
const TEMARIO = [
  { id: 'u-1', name: 'Unidad 1: El aula', topics: [{ id: 'u-1-t-1', name: 'El vínculo pedagógico' }, { id: 'u-1-t-2', name: 'La planificación' }] },
  { id: 'u-2', name: 'Unidad 2: Evaluar', topics: [{ id: 'u-2-t-1', name: 'Criterios de evaluación' }, { id: 'u-2-t-2', name: 'Rúbricas' }] },
]
const AGUS = `${PREF}-agus`
const AGUS_NUEVA = `${PREF}-agus0`
const LUZ = `${PREF}-luz`
const OTRAS = [`${PREF}-o1`, `${PREF}-o2`, `${PREF}-o3`]
const COMENTARIO = `Más ejemplos resueltos ${SUFIJO}`

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
type Prioridad = 'P1' | 'P2' | 'P3'
interface Hallazgo { pantalla: string; ancho: number; modo: string; prioridad: Prioridad; tipo: string; detalle: string }
const hallazgos: Hallazgo[] = []
const notas: string[] = []
const postsAbortados: string[] = []
let sql: Sql
let hayMigraciones = false
let programaPublicado = 0
let programaBorrador = 0
let materiaAgus = 0
let materiaLuz = 0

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

/** Foto, axe y desborde de la pantalla tal como está, en los dos modos, a cada ancho. `preparar` deja el estado a mirar. */
async function ver(page: Page, nombre: string, anchos: readonly number[], preparar?: () => Promise<void>) {
  for (const ancho of anchos) {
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

/** Ningún POST del navegador a /api/ sale: es lo que impediría que algo genere con IA. */
async function sinEscrituras(page: Page) {
  await page.route('**/api/**', async (ruta) => {
    const pedido = ruta.request()
    if (pedido.method() === 'GET' || pedido.method() === 'HEAD') return ruta.continue()
    postsAbortados.push(`${pedido.method()} ${new URL(pedido.url()).pathname}`)
    return ruta.abort('blockedbyclient')
  })
}

async function alumna(id: string, nombre: string) {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'particular', NOW(), NOW())`
}

async function materiaDe(id: string, comparte: boolean, practicas: number, diasAlExamen: number): Promise<number> {
  const [m] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen,
                                  programa_compartido_id, compartir_con_profe, compartido_en, created_at, updated_at)
    VALUES (${id}, ${MATERIA}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(TEMARIO)}::jsonb, 'Superior', 'upload', 'active', TRUE,
            CURRENT_DATE + ${diasAlExamen}::int, ${programaPublicado}, ${comparte}, ${comparte ? new Date().toISOString() : null}, NOW(), NOW())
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
  for (const [estado, slug, nombre] of [['publicado', SLUG.publicado, MATERIA], ['archivado', SLUG.archivado, `${MATERIA} (archivada)`], ['borrador', null, `${MATERIA} (borrador)`]] as const) {
    const [p] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el)
      VALUES (${slug}, ${nombre}, ${CARRERA}, 2, 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, ${estado}, ${PREF}, ${estado === 'borrador' ? null : new Date().toISOString()})
      RETURNING id
    `) as { id: number }[]
    if (estado === 'publicado') programaPublicado = Number(p.id)
    if (estado === 'borrador') programaBorrador = Number(p.id)
  }
  await alumna(AGUS, 'Agus Ficticia BR7')
  await alumna(AGUS_NUEVA, 'Agus Nueva BR7')
  await alumna(LUZ, 'Luz Ficticia BR7')
  materiaAgus = await materiaDe(AGUS, true, 2, 20)
  materiaLuz = await materiaDe(LUZ, false, 3, -2)
  for (const [i, id] of OTRAS.entries()) {
    await alumna(id, `Otra ${i + 1} Ficticia BR7`)
    await materiaDe(id, i === 0, i === 0 ? 2 : 0, 25)
  }
  // Opiniones: una con comentario de quien comparte (Agus), una sin consentimiento (Luz), una solo con puntaje.
  await sql`INSERT INTO opiniones_materia (user_id, materia_id, momento, puntaje, recomendaria, comentario) VALUES (${LUZ}, ${materiaLuz}, 'segunda_practica', 2, 'no', ${`Comentario reservado ${SUFIJO}`})`
  const [otra] = (await sql`SELECT id FROM teacher_programs WHERE user_id = ${OTRAS[0]}`) as { id: number }[]
  await sql`INSERT INTO opiniones_materia (user_id, materia_id, momento, puntaje, recomendaria, comentario) VALUES (${OTRAS[0]}, ${otra.id}, 'segunda_practica', 5, 'si', ${COMENTARIO})`
  await sql`INSERT INTO opiniones_materia (user_id, materia_id, momento, puntaje) VALUES (${OTRAS[1]}, ${(await sql`SELECT id FROM teacher_programs WHERE user_id = ${OTRAS[1]}`)[0].id}, 'post_examen', 3)`
})

test.afterAll(async () => {
  writeFileSync(`${DIR}/hallazgos.json`, JSON.stringify({ hallazgos, notas, postsAbortados }, null, 2))
  console.log(`[BR7] ${hallazgos.length} hallazgos (P1 ${hallazgos.filter((h) => h.prioridad === 'P1').length}, P2 ${hallazgos.filter((h) => h.prioridad === 'P2').length}, P3 ${hallazgos.filter((h) => h.prioridad === 'P3').length})`)
  for (const h of hallazgos) console.log(`[BR7] ${h.prioridad} ${h.pantalla} ${h.ancho} ${h.modo} · ${h.tipo} · ${h.detalle}`)
  for (const n of notas) console.log(`[BR7-NOTA] ${n}`)
  if (!sql) return
  const patron = `${PREF}-%`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${patron}`.catch(() => {})
  await sql`DELETE FROM users WHERE id LIKE ${patron}`.catch(() => {})
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch(() => {})
})

test.beforeEach(() => {
  test.skip(!hayMigraciones, 'Faltan las migraciones 071 y 072 en staging')
})

test('BR7 · admin: programas, editor, alumnos y números, opiniones (1280 y 390)', async ({ page }) => {
  test.skip(!ADMIN_ID, 'Falta BR1_ADMIN_ID (un usuario de staging con email en ADMIN_EMAILS del dev server)')
  test.setTimeout(600_000)
  await sinEscrituras(page)
  await entrarConId(page, ADMIN_ID)
  const anchos = [1280, 390] as const
  const abrir = async (ruta: string, esperar: string | RegExp) => {
    await page.goto(ruta)
    await expect(page.getByRole('heading', { name: esperar }).first()).toBeVisible({ timeout: 60_000 })
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
  }

  await abrir('/admin/programas', /Programas/)
  await ver(page, 'admin-programas-lista', anchos)
  await abrir(`/admin/programas/${programaBorrador}`, /.+/)
  await ver(page, 'admin-editor-borrador', anchos)
  await abrir(`/admin/programas/${SLUG.publicado}`, /.+/)
  await ver(page, 'admin-editor-publicado-con-link', anchos)
  await abrir(`/admin/programas/${SLUG.publicado}/alumnos`, 'Cómo les va a los alumnos')
  await ver(page, 'admin-alumnos-y-numeros', anchos)
  await abrir('/admin/opiniones', /Opiniones/)
  await ver(page, 'admin-opiniones', anchos)
})

test('BR7 · Agus sin sesión: la página del link (390 y 320)', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto = await browser.newContext({ baseURL: BASE, locale: 'es-AR' })
  const page = await contexto.newPage()
  try {
    await sinEscrituras(page)
    await page.goto(`/preparar?programa=${SLUG.publicado}&codigo=NOVALE-27`)
    await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })
    await ver(page, 'agus-link-sin-sesion', [390, 320])
    await page.goto(`/preparar?programa=${SLUG.archivado}`)
    await expect(page.getByRole('heading', { name: /ya no está activo/, level: 1 })).toBeVisible({ timeout: 60_000 })
    await ver(page, 'agus-link-inactivo', [390, 320])
  } finally {
    await contexto.close()
  }
})

test('BR7 · Agus con sesión y sin materia: «¿Cuándo rendís?» y la casilla con su descripción (390 y 320)', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto = await browser.newContext({ baseURL: BASE, locale: 'es-AR' })
  const page = await contexto.newPage()
  try {
    await sinEscrituras(page)
    await entrarConId(page, AGUS_NUEVA)
    await page.goto(`/preparar?programa=${SLUG.publicado}&codigo=NOVALE-27`)
    await expect(page.getByText('¿Cuándo rendís?')).toBeVisible({ timeout: 60_000 })
    const casilla = page.getByRole('checkbox', { name: /Compartir mi progreso con el profe que me pasó este link/ })
    await expect(casilla).not.toBeChecked()
    // La casilla se describe (aria-describedby) con lo que el profe ve y con la ayuda.
    const descripcion = await casilla.evaluate((el) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' '))
    notas.push(`Casilla: descripción asociada = «${descripcion.trim()}»`)
    if (!/tu nombre/.test(descripcion)) hallazgos.push({ pantalla: 'agus-cuando-rendis', ancho: 0, modo: '-', prioridad: 'P2', tipo: 'casilla sin descripción', detalle: 'aria-describedby no trae lo que ve el profe' })
    await ver(page, 'agus-cuando-rendis', [390, 320])
    // Con fecha elegida y la casilla marcada (sin enviar: «Empezar» crearía la materia).
    await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10))
    await casilla.check()
    await ver(page, 'agus-cuando-rendis-con-fecha-y-casilla', [390, 320])
  } finally {
    await contexto.close()
  }
})

test('BR7 · Agus con su materia: «Compartir con tu profe» y la encuesta (390 y 320)', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto: BrowserContext = await browser.newContext({ baseURL: BASE, locale: 'es-AR' })
  const page = await contexto.newPage()
  try {
    await sinEscrituras(page)
    await entrarConId(page, AGUS)
    await page.goto(`/autodidacta/${materiaAgus}`)
    // BR8: quien ya contestó ve una línea con «Cambiar»; se mira así y, abierta, con el control completo.
    const titulo = page.getByRole('heading', { name: 'Compartir con tu profe' })
    const unaLinea = page.locator('[data-compartir-en-una-linea]')
    await expect(titulo.or(unaLinea)).toBeVisible({ timeout: 60_000 })
    await ver(page, 'agus-su-materia-compartir', [390, 320])
    if (await unaLinea.isVisible()) {
      await unaLinea.getByRole('button', { name: 'Cambiar', exact: true }).click()
      await expect(titulo).toBeVisible()
      await ver(page, 'agus-su-materia-compartir-abierto', [390, 320])
    }
    const encuesta = page.locator('[data-encuesta="segunda_practica"]')
    if (await encuesta.isVisible().catch(() => false)) {
      await encuesta.scrollIntoViewIfNeeded()
      await ver(page, 'agus-encuesta-segunda-practica', [390, 320])
      // Con las respuestas puestas, sin enviar (el POST se aborta de todas formas).
      await encuesta.getByRole('button', { name: '4 de 5' }).click()
      await encuesta.getByLabel('¿Qué cambiarías? (opcional)', { exact: true }).fill('Más ejemplos resueltos de rúbricas.')
      await ver(page, 'agus-encuesta-con-respuestas', [390, 320])
    } else {
      hallazgos.push({ pantalla: 'agus-su-materia', ancho: 0, modo: '-', prioridad: 'P2', tipo: 'encuesta ausente', detalle: 'Con 2 prácticas sembradas no apareció la encuesta de la segunda práctica' })
    }
    // El post-examen de otra alumna (examen vencido hace 2 días, 3 prácticas).
    await entrarConId(page, LUZ)
    await page.goto(`/autodidacta/${materiaLuz}`)
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    const post = page.locator('[data-encuesta="post_examen"]')
    notas.push(`Luz (examen vencido): tarjeta post-examen visible = ${await post.locator('h2').count()}`)
    await ver(page, 'agus-post-examen', [390, 320])
  } finally {
    await contexto.close()
  }
})

test('BR7 · el recorrido no generó ni escribió nada desde el navegador', () => {
  // `POST /api/student/contexto` lo manda solo la barra del alumno para recordar qué tiene (una cookie de contexto): no genera ni escribe
  // nada de la persona. Se aborta igual y queda en `postsAbortados`; todo lo demás sí hace fallar el recorrido.
  const inofensivos = new Set(['POST /api/student/contexto'])
  const raros = postsAbortados.filter((p) => !inofensivos.has(p))
  expect(raros, `POST que el navegador intentó mandar: ${raros.join(', ')}`).toEqual([])
})
