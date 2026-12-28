import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { fechaCorta } from '../lib/pedido-de-materia'
import { temasDelPrograma } from '../lib/programas-compartidos-banco'
import { ADMIN, ADMIN_INSTITUCIONES as I, BANCO_DEL_PROGRAMA as B, PLANES_ADMIN as P, PROGRAMAS_ADMIN as PR, SALUD } from '../lib/textos'

/**
 * L39 · El admin dice qué atender (docs/tandas/tanda-l39-el-admin-dice-que-atender-2026-12-28.md): C523 a C531, a 390 y 1280.
 * Sin IA: todo sembrado por SQL, las rutas de IA cortadas y nunca se toca «Armar banco».
 *
 * Datos ficticios `eqa-l39e2e-` / @example.com, un juego por ancho; se borran en el `afterAll` y se comprueba que no queda nada.
 * El admin es `stg-admin-qa` (ADMIN_EMAILS del servidor). Sobre datos ajenos solo lee: los diálogos se cancelan.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l39-el-admin.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l39e2e-'
const SUFIJO = Date.now().toString(36)
const ADMIN_ID = process.env.BV_ADMIN_ID ?? 'stg-admin-qa'
const ANCHOS = [390, 1280] as const
const IA = /\/api\/(generate-quiz|explain-error|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/
const TEMA = 'Tema ficticio de medidas'
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1: Ficticia', topics: [{ id: 'u-1-t-1', name: TEMA }] }]
const CAPTURAS = process.env.L39_CAPTURAS
const MOTIVO_SEMBRADO = 'Está repetida'

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`) as { id: number }[]).map((x) => x.id)
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM pagos WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${inst}::int[])`
  // El banco (preguntas y lotes) cae en cascada con su programa.
  await sql`DELETE FROM programas_compartidos WHERE creado_por LIKE ${ids}`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

interface Mundo {
  p: string
  docente: string
  docenteNombre: string
  docenteMail: string
  instituto: { id: number; nombre: string; slug: string }
  otro: { id: number; nombre: string }
  propio: { id: number; slug: string; nombre: string }
  libre: { id: number; nombre: string }
  ajeno: { id: number; nombre: string }
  pedido: { id: number; nombre: string; fecha: string }
  pagoDevolver: number
  preguntas: { activas: number[]; conMotivo: number; sinMotivo: number }
}

async function sembrar(sql: Sql, w: number): Promise<Mundo> {
  const p = `${PREFIJO}${SUFIJO}-${w}`
  const docente = `${p}-doc`
  const docenteNombre = `Docente Prueba AE L39 ${w} ${SUFIJO}`
  const docenteMail = `${docente}@example.com`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${docente}, ${docenteMail}, ${docenteNombre}, 'DOCENTE', true, 'curso', NOW(), NOW())`

  const crearInstituto = async (slug: string, nombre: string, portal: boolean) =>
    Number(((await sql`INSERT INTO instituciones (nombre, slug, creada_por, portal_activo) VALUES (${nombre}, ${slug}, ${docente}, ${portal}) RETURNING id`) as { id: number }[])[0].id)
  const nombreInst = `Instituto Prueba L39 ${w} ${SUFIJO}`
  const nombreOtro = `Instituto Prueba L39 Otro ${w} ${SUFIJO}`
  const slugInst = `${p}-i`.slice(0, 40)
  const instId = await crearInstituto(slugInst, nombreInst, true)
  const otroId = await crearInstituto(`${p}-o`.slice(0, 40), nombreOtro, false)
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${instId}, ${docente}, 'docente')`

  const crearPrograma = async (clave: string, nombre: string, estado: string, institucion: number | null, perfil: unknown = null) => {
    const slug = estado === 'publicado' ? `l39${w}${clave}${SUFIJO}`.slice(0, 15) : null
    const [f] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id, perfil)
      VALUES (${slug}, ${nombre}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, ${estado}, ${docente},
              CASE WHEN ${estado}::text = 'publicado' THEN NOW() END, ${institucion}, COALESCE(${perfil === null ? null : JSON.stringify(perfil)}::jsonb, '{}'::jsonb)) RETURNING id
    `) as { id: number }[]
    return { id: Number(f.id), slug: slug ?? '', nombre }
  }
  const propio = await crearPrograma('p', `eqa-l39e2e- Propio ${w} ${SUFIJO}`, 'publicado', instId)
  const libre = await crearPrograma('l', `eqa-l39e2e- Libre ${w} ${SUFIJO}`, 'publicado', null)
  const ajeno = await crearPrograma('a', `eqa-l39e2e- Ajeno ${w} ${SUFIJO}`, 'publicado', otroId)
  const fecha = new Date().toISOString()
  const pedido = await crearPrograma('b', `eqa-l39e2e- Pedido ${w} ${SUFIJO}`, 'borrador', null, {
    pedidoDeAlumno: { fecha, anio: 2, carrera: 'Carrera Ficticia', nombre: `eqa-l39e2e- Pedido ${w} ${SUFIJO}`, invitadoId: docente },
  })

  // Un curso abierto en el programa propio y otro en el del otro instituto, para el aviso de C530.
  for (const [inst, prog] of [[instId, propio.id], [otroId, ajeno.id]] as const) {
    await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
              VALUES (${inst}, ${docente}, ${prog}, ${`Curso Ficticio L39 ${w}`}, ${createHash('sha256').update(randomBytes(32)).digest('hex')}, NOW() + INTERVAL '30 days')`
  }

  // C523: el pago para devolver es viejo y hay 11 más nuevos.
  const pago = async (estado: string, detalle: unknown, monto: number, dias: number) =>
    Number(
      (
        (await sql`INSERT INTO pagos (user_id, plan, forma, monto_lista, monto, estado, detalle, creado_el, actualizado_el)
          VALUES (${docente}, 'particular', 'mensual', ${monto}, ${monto}, ${estado}, ${JSON.stringify(detalle)}::jsonb,
                  NOW() - make_interval(days => ${dias}), NOW()) RETURNING id`) as { id: number }[]
      )[0].id,
    )
  const pagoDevolver = await pago('aprobado', { sin_persona: true, descripcion: 'eqa-l39e2e- pago ficticio' }, 12340 + (w % 7), 3)
  for (let i = 0; i < 11; i++) await pago('rechazado', { descripcion: `eqa-l39e2e- pago nuevo ${i}` }, 100 + i, 0)

  // El banco del programa propio: 3 activas, 2 retiradas (con y sin motivo) y un lote fallido.
  const [tema] = temasDelPrograma(UNIDADES)
  const pregunta = async (n: number, estado: string, motivo: string | null) => {
    const q = {
      type: 'multiple_choice',
      topic: 'u-1-t-1',
      topicName: TEMA,
      question: `Pregunta ficticia ${n} de ${w}: ¿cuánto es ${n} + ${n}?`,
      options: [String(2 * n), String(2 * n + 1), String(2 * n + 2), String(2 * n + 3)],
      correctAnswer: 0,
      explanation: 'Suma ficticia.',
    }
    const [f] = (await sql`
      INSERT INTO banco_programa_preguntas (programa_id, unidad_clave, tema_clave, tema_nombre, tipo, pregunta, huella, verificacion, origen, modelo, estado, retirada_motivo)
      VALUES (${propio.id}, ${tema.unidadClave}, ${tema.temaClave}, ${tema.temaNombre}, 'multiple_choice', ${JSON.stringify(q)}::jsonb, ${`${p}-h${n}`}, 'ok', 'lote', 'ficticio', ${estado}, ${motivo})
      RETURNING id`) as { id: number }[]
    return Number(f.id)
  }
  const activas = [await pregunta(1, 'activa', null), await pregunta(2, 'activa', null), await pregunta(3, 'activa', null)]
  const conMotivo = await pregunta(4, 'retirada', MOTIVO_SEMBRADO)
  const sinMotivo = await pregunta(5, 'retirada', null)
  await sql`INSERT INTO banco_programa_lotes (programa_id, unidad_clave, pedido_por, estimado_usd, tope_usd, gastado_usd, preguntas_nuevas, estado, empezado_el, terminado_el)
            VALUES (${propio.id}, NULL, ${docente}, 0.1, 0.5, 0, 0, 'fallido', NOW() - INTERVAL '1 hour', NOW())`

  return {
    p,
    docente,
    docenteNombre,
    docenteMail,
    instituto: { id: instId, nombre: nombreInst, slug: slugInst },
    otro: { id: otroId, nombre: nombreOtro },
    propio,
    libre,
    ajeno,
    pedido: { id: pedido.id, nombre: pedido.nombre, fecha },
    pagoDevolver,
    preguntas: { activas, conMotivo, sinMotivo },
  }
}

const contextos: BrowserContext[] = []
/** Todo lo que el navegador quiso escribir por la API, para comprobar que no se confirmó nada de más. */
const escrituras: string[] = []

async function pagina(browser: Browser, ancho: number) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(ctx)
  await ctx.route(IA, (r) => r.abort())
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  page.on('request', (r) => {
    const ruta = new URL(r.url()).pathname
    if (r.method() !== 'GET' && ruta.startsWith('/api/admin/')) escrituras.push(`${r.method()} ${ruta}`)
  })
  await entrarConId(page, ADMIN_ID)
  return page
}

async function ir(page: Page, ruta: string) {
  const respuesta = await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
  expect(respuesta?.status(), ruta).toBe(200)
}

const sinDesborde = async (page: Page, donde: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `scroll horizontal en ${donde}`).toBeLessThanOrEqual(0)

const foto = async (page: Page, nombre: string) => {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/l39qa-${nombre}.png`, fullPage: true })
}

/** Esc cierra el diálogo y el foco vuelve al botón que lo abrió (C529). */
async function escDevuelveElFoco(page: Page, boton: Locator) {
  const dialogo = page.getByRole('alertdialog')
  await expect(dialogo).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialogo).toHaveCount(0)
  await expect(boton).toBeFocused()
}

const usoDeIa = async (sql: Sql) => ((await sql`SELECT COUNT(*)::int AS n, COALESCE(MAX(id), 0)::int AS max FROM ai_usage_log`) as { n: number; max: number }[])[0]
let usoAntes = { n: 0, max: 0 }

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  usoAntes = await usoDeIa(sql)
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  const sql = await sqlPromesa
  const despues = await usoDeIa(sql)
  console.log(`[L39] ai_usage_log: ${usoAntes.n} (max ${usoAntes.max}) antes, ${despues.n} (max ${despues.max}) después`)
  await limpiar(sql)
  const ids = `${PREFIJO}%`
  const [q] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${ids})::int
         + (SELECT COUNT(*) FROM programas_compartidos WHERE creado_por LIKE ${ids})::int
         + (SELECT COUNT(*) FROM pagos WHERE user_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM cursos_institucion WHERE docente_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM banco_programa_preguntas WHERE huella LIKE ${ids})::int
         + (SELECT COUNT(*) FROM banco_programa_lotes WHERE pedido_por LIKE ${ids})::int
         + (SELECT COUNT(*) FROM miembros_institucion WHERE user_id LIKE ${ids})::int AS n
  `) as { n: number }[]
  console.log(`[L39] filas ${PREFIJO} que quedan: ${q.n}`)
  console.log(`[L39] escrituras a /api/admin desde el navegador: ${JSON.stringify(escrituras)}`)
  expect(q.n, 'no quedan filas de prueba').toBe(0)
  expect(despues, 'sin IA').toEqual(usoAntes)
})

for (const ancho of ANCHOS) {
  test.describe(`L39 a ${ancho}`, () => {
    test.describe.configure({ mode: 'default' })
    let m: Mundo

    test.beforeAll(async () => {
      m = await sembrar(await sqlPromesa, ancho)
    })
    // Cada ancho se lleva lo suyo: los conteos del otro no arrastran datos.
    test.afterAll(async () => {
      await limpiar(await sqlPromesa)
    })

    test(`C523 · ${ancho} · el pago sin persona está en «Para devolver» aunque haya 11 más nuevos, en Salud y en la campanita`, async ({ browser }) => {
      const page = await pagina(browser, ancho)
      await ir(page, '/admin/planes')
      const seccion = contenido(page).locator('section[aria-labelledby="para-devolver"]')
      const fila = seccion.locator('li').filter({ hasText: SALUD.pagos.fila(m.pagoDevolver, '') })
      await expect(fila).toBeVisible()
      await expect(seccion.getByRole('heading', { name: SALUD.pagos.paraDevolver, level: 2, exact: true })).toBeVisible()
      await expect(seccion.getByText(SALUD.pagos.paraDevolverDetalle)).toBeVisible()
      // No depende de los últimos pagos: ahí ya no está.
      await expect(contenido(page).locator(`[data-pago="${m.pagoDevolver}"]`)).toHaveCount(0)
      // Arriba de todo: antes que la garantía y los pagos recientes.
      const y = async (l: Locator) => (await l.boundingBox())!.y
      expect(await y(seccion)).toBeLessThan(await y(contenido(page).locator('[data-garantia]')))
      expect(await y(seccion)).toBeLessThan(await y(contenido(page).locator('section[aria-labelledby="pagos-recientes"]')))
      await sinDesborde(page, 'Planes')
      await foto(page, `c523-planes-${ancho}`)

      await ir(page, '/admin/salud')
      await expect(contenido(page).locator('[data-pagos-para-devolver]')).toContainText(SALUD.pagos.fila(m.pagoDevolver, ''))

      const avisos = await page.request.get('/api/teacher/avisos', { timeout: 120_000 })
      console.log(`[L39] C523 ${ancho}: /api/teacher/avisos ${avisos.status()}`)
      if (avisos.ok()) expect(await avisos.text(), 'la alerta llega a la campanita').toContain(`alerta-devolver|${m.pagoDevolver}`)
    })

    test(`C524 · ${ancho} · la portada abre con «Para atender» y cada cosa enlaza`, async ({ browser }) => {
      const sql = await sqlPromesa
      const page = await pagina(browser, ancho)
      await ir(page, '/admin')
      const atender = contenido(page).locator('section[aria-labelledby="admin-atender"]')
      await expect(atender.getByRole('heading', { name: ADMIN.paraAtender.titulo, level: 2, exact: true })).toBeVisible()
      await expect(atender.getByText(ADMIN.paraAtender.nada)).toHaveCount(0)
      const [n] = (await sql`
        SELECT (SELECT COUNT(*) FROM pagos WHERE detalle ->> 'sin_persona' = 'true' AND detalle ->> 'devuelto' IS DISTINCT FROM 'true')::int AS devolver,
               (SELECT COUNT(*) FROM programas_compartidos WHERE estado = 'borrador' AND jsonb_typeof(perfil -> 'pedidoDeAlumno') = 'object')::int AS pedidos,
               (SELECT COUNT(*) FROM banco_programa_lotes WHERE empezado_el > NOW() - INTERVAL '7 days'
                  AND (estado IN ('fallido', 'cortado') OR (estado = 'corriendo' AND empezado_el < NOW() - INTERVAL '15 minutes')))::int AS lotes
      `) as { devolver: number; pedidos: number; lotes: number }[]
      const devolver = atender.getByRole('link', { name: ADMIN.paraAtender.devolver(n.devolver), exact: true })
      await expect(devolver).toHaveAttribute('href', '/admin/planes#para-devolver')
      await expect(atender.getByRole('link', { name: ADMIN.paraAtender.pedidos(n.pedidos), exact: true })).toHaveAttribute('href', '/admin/programas')
      await expect(atender.getByRole('link', { name: ADMIN.paraAtender.lotes(n.lotes), exact: true })).toHaveAttribute('href', /^\/admin\/programas/)
      // Antes que los números del día.
      expect((await atender.boundingBox())!.y).toBeLessThan((await contenido(page).locator('section[aria-labelledby="admin-hoy"]').boundingBox())!.y)
      // C528: la tarjeta de Programas cuenta los pedidos.
      const tarjeta = contenido(page).locator('a[href="/admin/programas"]').filter({ hasText: ADMIN.secciones.programas })
      await expect(tarjeta.last()).toContainText(ADMIN.paraAtender.pedidos(n.pedidos))
      await sinDesborde(page, 'portada')
      await foto(page, `c524-portada-${ancho}`)
      console.log(`[L39] C524 ${ancho}: «${(await atender.innerText()).replaceAll('\n', ' | ')}»`)

      await devolver.click()
      await page.waitForURL(/\/admin\/planes#para-devolver$/, { timeout: 120_000 })
      await expect(page.getByRole('heading', { name: SALUD.pagos.paraDevolver, level: 2, exact: true })).toBeInViewport()
    })

    test(`C525 · ${ancho} · el lote fallido se ve en el programa, con ancla al banco, y en Salud`, async ({ browser }) => {
      const page = await pagina(browser, ancho)
      await ir(page, `/admin/programas/${m.propio.slug}`)
      const banco = contenido(page).locator('[data-banco-del-programa]')
      await expect(banco, 'hace falta MAESTRIA_BANCO_DEL_PROGRAMA=1').toBeAttached()
      const linea = banco.locator('[data-unidad="1"] [data-ultimo-lote]')
      await expect(linea).toContainText(B.ultimoLote.revisar)
      await expect(linea).toHaveClass(/text-flojo/)
      const color = await linea.evaluate((e) => getComputedStyle(e).color)
      const suave = await banco.locator('[data-unidad="1"] p').first().evaluate((e) => getComputedStyle(e).color)
      expect(color, 'no es el gris de siempre').not.toBe(suave)
      const ancla = contenido(page).getByRole('link', { name: PR.editor.irAlBanco, exact: true })
      await expect(ancla).toHaveAttribute('href', '#banco-de-preguntas')
      await expect(banco.getByRole('heading', { level: 2 })).not.toBeInViewport()
      await ancla.click()
      await expect(banco.getByRole('heading', { level: 2 })).toBeInViewport()
      // C531: el aviso del armado apagado nombra la variable (en :3100 no está el tope).
      const sinTope = await banco.getByText(B.sinTope).count()
      console.log(`[L39] C531 ${ancho}: aviso del armado apagado visible: ${sinTope}`)
      if (sinTope) await expect(banco.getByRole('button', { name: B.armar })).toHaveCount(0)
      await sinDesborde(page, 'programa')
      await foto(page, `c525-programa-${ancho}`)

      await ir(page, '/admin/salud')
      const lotes = contenido(page).locator('section[aria-labelledby="salud-lotes"]')
      await expect(lotes.getByRole('heading', { name: SALUD.lotes.titulo })).toBeVisible()
      expect(Number(await lotes.getAttribute('data-lotes-sin-terminar'))).toBeGreaterThanOrEqual(1)
      const enlace = lotes.getByRole('link', { name: SALUD.lotes.ver(m.propio.nombre), exact: true })
      // L39-d: el enlace cae en el banco.
      await expect(enlace).toHaveAttribute('href', `/admin/programas/${m.propio.slug}#banco-de-preguntas`)
      await sinDesborde(page, 'Salud')
      await foto(page, `c525-salud-${ancho}`)
    })

    test(`C526 · ${ancho} · sin generaciones, Salud no nombra la migración 049`, async ({ browser }) => {
      const sql = await sqlPromesa
      const [g] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE endpoint IN ('quiz_generation', 'autodidacta') AND created_at > NOW() - INTERVAL '24 hours'`) as { n: number }[]
      const page = await pagina(browser, ancho)
      await ir(page, '/admin/salud')
      // Con la 049 corrida el aviso no sale nunca, haya o no generaciones.
      await expect(contenido(page).getByText(SALUD.generaciones.sinDescarte)).toHaveCount(0)
      test.skip(g.n > 0, `hay ${g.n} generaciones en las últimas 24 h: el caso de 0 no se puede ver sin tocar datos ajenos`)
      await expect(contenido(page).getByText(SALUD.generaciones.sinGeneraciones, { exact: true })).toBeVisible()
      await foto(page, `c526-${ancho}`)
    })

    test(`C527 y C529 · ${ancho} · las retiradas dicen su motivo; retirar pide motivo y el foco vuelve`, async ({ browser }) => {
      const sql = await sqlPromesa
      const page = await pagina(browser, ancho)
      await ir(page, `/admin/programas/${m.propio.slug}`)
      const banco = contenido(page).locator('[data-banco-del-programa]')
      const retiradas = banco.locator('[data-retiradas]')
      await retiradas.locator('summary').click()
      await expect(banco.locator(`[data-pregunta="${m.preguntas.conMotivo}"]`)).toContainText(B.retiradas.motivo(MOTIVO_SEMBRADO))
      await expect(banco.locator(`[data-pregunta="${m.preguntas.sinMotivo}"]`)).toContainText(B.retiradas.sinMotivo)
      await foto(page, `c527-retiradas-${ancho}`)

      await banco.locator('[data-tema] details:not([data-retiradas]) > summary').click()
      const fila = banco.locator(`[data-pregunta="${m.preguntas.activas[0]}"]`)
      const retirar = fila.getByRole('button', { name: /^Retirar/ })
      await retirar.click()
      const dialogo = page.getByRole('alertdialog')
      for (const motivo of Object.values(B.varias.motivos)) await expect(dialogo.getByLabel(motivo, { exact: true })).toBeVisible()
      const antes = escrituras.length
      await dialogo.getByRole('button', { name: B.retirar.confirmar, exact: true }).click()
      await expect(dialogo.getByText(B.varias.faltaMotivo)).toBeVisible()
      expect(escrituras.length, 'sin motivo no viaja el pedido').toBe(antes)
      await sinDesborde(page, 'diálogo de retirar')
      await foto(page, `c527-dialogo-${ancho}`)
      await escDevuelveElFoco(page, retirar)

      // Cancelar también devuelve el foco.
      await retirar.click()
      await dialogo.getByRole('button', { name: B.retirar.cancelar, exact: true }).click()
      await expect(dialogo).toHaveCount(0)
      await expect(retirar).toBeFocused()

      // La tanda: Esc vuelve a «Retirar N».
      await banco.locator(`[data-pregunta="${m.preguntas.activas[1]}"]`).getByRole('checkbox').check()
      const varias = banco.getByRole('button', { name: B.varias.retirar(1), exact: true })
      await varias.click()
      await escDevuelveElFoco(page, varias)

      // Una propia se retira de verdad, con «Otro»: queda el texto y se lee.
      await retirar.click()
      await dialogo.getByLabel(B.varias.motivos.otro, { exact: true }).check()
      await dialogo.getByLabel(B.varias.detalleOtro, { exact: true }).fill('Motivo ficticio L39')
      await dialogo.getByRole('button', { name: B.retirar.confirmar, exact: true }).click()
      await expect(dialogo).toHaveCount(0)
      await expect(banco.locator(`[data-tema]`).first()).toBeFocused()
      const [q] = (await sql`SELECT estado, retirada_motivo FROM banco_programa_preguntas WHERE id = ${m.preguntas.activas[0]}`) as { estado: string; retirada_motivo: string | null }[]
      expect(q.estado).toBe('retirada')
      console.log(`[L39] C527 ${ancho}: guardado «${q.retirada_motivo}»`)
      expect(q.retirada_motivo).toContain('Motivo ficticio L39')
      await expect(banco.locator(`[data-retiradas] [data-pregunta="${m.preguntas.activas[0]}"]`)).toContainText('Motivo ficticio L39')
    })

    test(`C528 · ${ancho} · el pedido del alumno: su sección en la lista y la línea en el detalle`, async ({ browser }) => {
      const page = await pagina(browser, ancho)
      await ir(page, '/admin/programas')
      const pedidos = contenido(page).locator('section[aria-labelledby="pedidos-de-materia"]')
      await expect(pedidos.getByRole('heading', { name: PR.lista.pedidos, level: 2, exact: true })).toBeVisible()
      const fila = pedidos.locator(`[data-programa="${m.pedido.id}"]`)
      await expect(fila).toContainText(m.pedido.nombre)
      await expect(fila).toContainText(PR.lista.pedido(fechaCorta(m.pedido.fecha), 2))
      await expect(contenido(page).locator(`section[aria-labelledby="lista-programas"] [data-programa="${m.pedido.id}"]`)).toHaveCount(0)
      expect((await pedidos.boundingBox())!.y).toBeLessThan((await contenido(page).locator('section[aria-labelledby="subir-programas"]').boundingBox())!.y)
      await sinDesborde(page, 'lista de programas')
      await foto(page, `c528-lista-${ancho}`)
      await fila.getByRole('link').click()
      await expect(contenido(page).getByText(PR.editor.pedidoDeAlumno(fechaCorta(m.pedido.fecha), 2), { exact: true })).toBeVisible({ timeout: 90_000 })
      await sinDesborde(page, 'detalle del pedido')
      await foto(page, `c528-detalle-${ancho}`)
    })

    test(`C530 y C529 · ${ancho} · asignar programas: dos grupos, búsqueda, el instituto nombrado y el foco`, async ({ browser }) => {
      const page = await pagina(browser, ancho)
      await ir(page, `/admin/instituciones/${m.instituto.id}`)
      const c = contenido(page)
      const deEste = c.getByRole('group', { name: I.asignar.deEste, exact: true })
      const paraSumar = c.getByRole('group', { name: I.asignar.paraSumar, exact: true })
      const casilla = (g: Locator, nombre: string) => g.locator('label').filter({ hasText: nombre }).getByRole('checkbox')
      await expect(casilla(deEste, m.propio.nombre)).toBeChecked()
      await expect(casilla(paraSumar, m.libre.nombre)).toBeVisible()
      const otros = paraSumar.locator('details')
      await expect(otros).not.toHaveAttribute('open', '')
      await expect(casilla(otros, m.ajeno.nombre)).toBeHidden()
      await sinDesborde(page, 'instituto')
      await foto(page, `c530-grupos-${ancho}`)

      const buscar = c.getByLabel(I.asignar.buscar, { exact: true })
      await buscar.fill(`ajeno ${ancho} ${SUFIJO}`)
      await expect(casilla(otros, m.ajeno.nombre)).toBeVisible()
      await expect(c.locator('label').filter({ hasText: m.libre.nombre })).toHaveCount(0)
      await expect(c.locator('label').filter({ hasText: m.propio.nombre })).toHaveCount(0)
      await buscar.fill('zzz-nada-l39')
      await expect(c.getByText(I.asignar.sinResultados, { exact: true })).toBeVisible()
      await buscar.fill('')
      await expect(casilla(deEste, m.propio.nombre)).toBeChecked()

      const guardar = c.getByRole('button', { name: I.asignar.guardar, exact: true })
      const dialogo = page.getByRole('alertdialog')
      // Quitar el propio: nombra este instituto.
      await casilla(deEste, m.propio.nombre).uncheck()
      await guardar.click()
      await expect(dialogo).toContainText(I.confirmar.cursos(1, 1, m.instituto.nombre))
      await foto(page, `c530-quitar-${ancho}`)
      await escDevuelveElFoco(page, guardar)
      await casilla(deEste, m.propio.nombre).check()

      // Traer el del otro: nombra el otro.
      await otros.locator('summary').click()
      await casilla(otros, m.ajeno.nombre).check()
      await guardar.click()
      await expect(dialogo).toContainText(I.confirmar.cursos(1, 1, m.otro.nombre))
      await expect(dialogo).not.toContainText(`«${m.instituto.nombre}» armados`)
      await sinDesborde(page, 'diálogo de programas')
      await foto(page, `c530-traer-${ancho}`)
      await dialogo.getByRole('button', { name: I.confirmar.cancelar, exact: true }).click()
      await expect(dialogo).toHaveCount(0)
      await expect(guardar).toBeFocused()

      // C529: apagar el portal y cambiar el link.
      const apagar = c.getByRole('button', { name: I.llave.apagar, exact: true })
      await apagar.click()
      await escDevuelveElFoco(page, apagar)
      await c.locator('input[id$="-slug"]').fill(`${m.instituto.slug.slice(0, 34)}-x`)
      const guardarDatos = c.getByRole('button', { name: I.datos.guardar, exact: true })
      await guardarDatos.click()
      await escDevuelveElFoco(page, guardarDatos)

      const sql = await sqlPromesa
      const [f] = (await sql`SELECT slug, portal_activo, (SELECT institucion_id FROM programas_compartidos WHERE id = ${m.ajeno.id}) AS ajeno,
        (SELECT COUNT(*)::int FROM programas_compartidos WHERE institucion_id = ${m.instituto.id}) AS propios FROM instituciones WHERE id = ${m.instituto.id}`) as { slug: string; portal_activo: boolean; ajeno: number; propios: number }[]
      expect(f, 'no se guardó nada').toEqual({ slug: m.instituto.slug, portal_activo: true, ajeno: m.otro.id, propios: 1 })
    })

    test(`C531 y C529 · ${ancho} · Planes: buscador, formulario plegado y confirmación antes de acreditar`, async ({ browser }) => {
      const sql = await sqlPromesa
      const page = await pagina(browser, ancho)
      let posts = 0
      await page.route('**/api/admin/planes', (r) => {
        posts++
        return r.abort()
      })
      await ir(page, '/admin/planes')
      const c = contenido(page)
      await expect(c.locator('select'), 'ningún formulario abierto').toHaveCount(0)
      const buscador = c.getByLabel(P.buscar, { exact: true })
      const tarjeta = c.locator('li').filter({ has: page.getByText(m.docenteMail, { exact: true }) })
      // L39-d: cada botón dice de quién es («Acreditar un pago de …»).
      const formularios = c.getByRole('button', { name: new RegExp(`^${P.abrirFormulario} de `) })
      await expect(tarjeta).toBeVisible()
      const todos = await formularios.count()

      // L39-d: se filtra en el navegador, sin mandar nada, y el mail no queda en la URL.
      const urlLimpia = () => expect(decodeURIComponent(page.url()), 'lo buscado no queda en la URL').toMatch(/\/admin\/planes(#[\w-]*)?$/)
      await buscador.fill(m.docenteNombre.toUpperCase())
      await expect(formularios).toHaveCount(1)
      await expect(tarjeta).toBeVisible()
      urlLimpia()
      await buscador.fill(m.docenteMail)
      await buscador.press('Enter')
      await expect(formularios).toHaveCount(1)
      await expect(tarjeta).toBeVisible()
      await page.waitForTimeout(1_000)
      urlLimpia()
      await buscador.fill('zzz-nadie-l39')
      await expect(c.getByText(P.sinResultados('zzz-nadie-l39'), { exact: true })).toBeVisible()
      await expect(formularios).toHaveCount(0)
      await foto(page, `c531-sin-resultados-${ancho}`)
      await buscador.fill('')
      await expect(formularios).toHaveCount(todos)
      await buscador.fill(m.docenteMail)
      await expect(formularios).toHaveCount(1)
      urlLimpia()
      await sinDesborde(page, 'Planes filtrado')

      const abrir = tarjeta.getByRole('button', { name: new RegExp(`^${P.abrirFormulario} de `) })
      await expect(abrir).toHaveAttribute('aria-expanded', 'false')
      await abrir.click()
      await expect(abrir).toHaveAttribute('aria-expanded', 'true')
      await tarjeta.locator('input[maxlength="300"]').fill('pago ficticio L39')
      const acreditar = tarjeta.getByRole('button', { name: 'Acreditar', exact: true })
      await acreditar.click()
      const dialogo = page.getByRole('alertdialog')
      await expect(dialogo).toContainText(P.confirmar.titulo(m.docenteNombre))
      await expect(dialogo).toContainText(P.confirmar.detalle(P.confirmar.planParticular('1 bloque'), P.confirmar.hastaDias(30), 'pago ficticio L39'))
      await sinDesborde(page, 'diálogo de acreditar')
      await foto(page, `c531-confirmar-${ancho}`)
      await escDevuelveElFoco(page, acreditar)
      await acreditar.click()
      await dialogo.getByRole('button', { name: P.confirmar.no, exact: true }).click()
      await expect(dialogo).toHaveCount(0)
      await expect(acreditar).toBeFocused()
      expect(posts, 'no se acreditó nada').toBe(0)
      const [u] = (await sql`SELECT plan_vence_el, plan_notas FROM users WHERE id = ${m.docente}`) as { plan_vence_el: string | null; plan_notas: string | null }[]
      expect(u).toEqual({ plan_vence_el: null, plan_notas: null })

      // C531: «1 vence» en singular, si hoy hay exactamente uno.
      await ir(page, '/admin')
      const texto = await c.innerText()
      console.log(`[L39] C531 ${ancho}: «${texto.match(/\d+ en prueba · [^\n]+/)?.[0]}»; tope: «${texto.match(/[^\n]*tope diario[^\n]*/i)?.[0] ?? 'sin la sección'}»`)
      expect(texto).not.toMatch(/(^|\D)1 vencen/)
    })
  })
}
