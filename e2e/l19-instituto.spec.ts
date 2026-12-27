import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { ADMIN_INSTITUCIONES, INGRESO, PEDIR_MATERIA, PORTAL, PORTAL_VUELTA, PROGRAMAS_ADMIN } from '../lib/textos'
import { sinPrimeraVez } from './ar1-ayudas'
import { contenido, entrarConId } from './ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { llegarA, tarjeta, volverA } from './portal-ayudas'

/**
 * L19 · El portal y el admin del instituto (docs/tandas/tanda-l19-instituto-2026-12-27.md, C399–C405), a 390 y 1280. Sin IA.
 *
 *   a. Abrir una materia: «Abriendo…», `aria-busy`, «Volver» y las demás deshabilitadas; el error sale en su fila.
 *      En «Pedí tu materia», un 429 de `/entrar` muestra el tope de la entrada y no «Ya pediste 3 materias hoy».
 *   b. Con `/api/auth/providers` cortado, «Ya tengo cuenta» y «Guardá tu materia» avisan sin red y la URL no cambia.
 *   c. El editor del instituto: resumen, «Abrir el portal» y los avisos de programas dentro de su sección.
 *   d. El programa y la lista dicen en qué portal está.
 *   axe: sin violaciones serias ni críticas en la portada y en el editor.
 *
 * Exige el servidor de staging con MAESTRIA_PORTAL_INSTITUCION=1, ADMIN_EMAILS=stg-admin-qa@staging.invalid y el Instituto Demo.
 * No lee la base ni `.env*`. Deja en staging un invitado «eqa-l19 …» con una materia del portal (sin borrado por la app).
 * El PUT de los programas va INTERCEPTADO: no reescribe las asignaciones del Instituto Demo, que es compartido.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l19-instituto.spec.ts --workers=1
 */
const SLUG = 'instituto-demo'
const INSTITUTO = 'Instituto Demo'
const PROGRAMA = 'demodidmat'
const MATERIA = 'Didáctica de la Matemática'
const OTRA_DEL_ANIO = 'Ciencias Sociales y su Didáctica'
const ADMIN_ID = 'stg-admin-qa'
const NOMBRE = `eqa-l19 Invitada Prueba ${Date.now().toString(36)}`
const ANCHOS = [390, 1280] as const
const RUTAS_DE_IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/
const RUTA_MATERIAS = `**/api/i/${SLUG}/materias`
const RUTA_ENTRAR = `**/api/i/${SLUG}/entrar`
const RUTA_PROVIDERS = '**/api/auth/providers'

test.describe.configure({ mode: 'serial' })

const aIA: string[] = []
const vigilarIA = (c: BrowserContext) =>
  c.on('request', (r) => {
    if (RUTAS_DE_IA.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })

const OPCIONES = { baseURL: BASE, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' }
let invitada: BrowserContext
let adminCtx: BrowserContext
let pagina: Page
let admin: Page
let institutoId = 0

test.beforeAll(async ({ browser }) => {
  invitada = await browser.newContext(OPCIONES)
  vigilarIA(invitada)
  pagina = await invitada.newPage()
  const entro = await invitada.request.post(`/api/i/${SLUG}/entrar`, { data: { nombre: NOMBRE } })
  expect(entro.ok(), await entro.text()).toBe(true)

  adminCtx = await browser.newContext(OPCIONES)
  vigilarIA(adminCtx)
  await sinPrimeraVez(adminCtx)
  admin = await adminCtx.newPage()
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  console.log(`[l19] invitada que queda en staging: «${NOMBRE}»`)
  await invitada?.close()
  await adminCtx?.close()
})

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function abrirPortada(p: Page, ancho: number) {
  await p.setViewportSize({ width: ancho, height: 844 })
  const r = await p.goto(`/i/${SLUG}`)
  expect(r?.status()).toBe(200)
  await esperarHidratacion(p)
  await expect(contenido(p).getByRole('heading', { level: 1, name: INSTITUTO })).toBeVisible()
}

/** Toca la materia con la ruta retenida, revisa el «Abriendo…» y suelta con un 500. */
async function abrirYFallar(p: Page, texto: string) {
  let soltar = () => {}
  const compuerta = new Promise<void>((ok) => (soltar = ok))
  let llamadas = 0
  await p.route(RUTA_MATERIAS, async (ruta) => {
    llamadas += 1
    await compuerta
    await ruta.fulfill({ status: 500, json: { error: texto } })
  })
  const boton = tarjeta(contenido(p) as unknown as Page, MATERIA)
  const otra = tarjeta(contenido(p) as unknown as Page, OTRA_DEL_ANIO)
  const volver = volverA(contenido(p) as unknown as Page, 'anio')
  try {
    await boton.click()
    await expect(boton).toHaveAttribute('aria-busy', 'true')
    await expect(boton).toContainText(PORTAL.portada.abriendo)
    await expect(volver).toBeDisabled()
    await expect(otra).toBeDisabled()
    await expect(contenido(p).getByRole('status').filter({ hasText: PORTAL.portada.abriendoMateria(MATERIA) })).toHaveCount(1)
    await boton.click({ force: true })
    expect(llamadas, 'un segundo toque no vuelve a llamar').toBe(1)
  } finally {
    soltar()
  }
  const fila = contenido(p).getByRole('listitem').filter({ has: tarjeta(p, MATERIA) }) // `has` se busca dentro del `li`
  const error = fila.getByRole('alert')
  await expect(error).toHaveText(texto)
  await expect(error).toBeInViewport()
  await expect(boton).not.toHaveAttribute('aria-busy', 'true')
  await expect(boton).toHaveAccessibleDescription(texto)
  await expect(volver).toBeEnabled()
  await expect(otra).toBeEnabled()
  await p.unroute(RUTA_MATERIAS)
}

for (const ancho of ANCHOS) {
  test(`L19-a · ${ancho} · «Abriendo…», todo deshabilitado y el error en su materia`, async () => {
    await abrirPortada(pagina, ancho)
    await llegarA(pagina, MATERIA)
    await abrirYFallar(pagina, `eqa: no se pudo armar (${ancho})`)
    await sinDesborde(pagina, `portada con error ${ancho}`)
    await sinViolacionesGraves(pagina, 'portada con el error de una materia')
  })

  test(`L19-a · ${ancho} · «Pedí tu materia»: el 429 de la entrada dice el tope de la entrada`, async ({ browser }) => {
    const ctx = await browser.newContext({ ...OPCIONES, viewport: { width: ancho, height: 844 } })
    vigilarIA(ctx)
    try {
      const p = await ctx.newPage()
      let pedidos = 0
      await p.route(`**/api/i/${SLUG}/pedir-materia`, async (ruta) => {
        pedidos += 1
        await ruta.abort()
      })
      // Con el texto del servidor y sin cuerpo (el de respaldo).
      const respuestas = [{ status: 429, json: { error: PORTAL.errores.tope } }, { status: 429, body: '' }]
      await p.route(RUTA_ENTRAR, async (ruta) => ruta.fulfill(respuestas.shift() ?? { status: 429, body: '' }))
      await p.goto(`/i/${SLUG}/pedir?anio=2`)
      await esperarHidratacion(p)
      const c = contenido(p)
      await c.locator('input[name="tuNombre"]').fill('eqa-l19 Sin Entrar')
      await c.locator('input[name="nombre"]').fill('eqa-l19 Materia Inventada')
      await c.locator('select[name="carrera"]').selectOption({ index: 1 })
      await c.locator('input[type="file"]').setInputFiles({ name: 'eqa-l19.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 eqa ficticio') })
      for (let i = 0; i < 2; i++) {
        const respondio = p.waitForResponse((r) => r.url().endsWith(`/api/i/${SLUG}/entrar`))
        await c.getByRole('button', { name: PEDIR_MATERIA.enviar, exact: true }).click()
        await respondio
        await expect(c.getByRole('alert').filter({ hasText: PORTAL.errores.tope })).toBeVisible()
        await expect(c.getByText(PEDIR_MATERIA.errores.topeInvitado)).toHaveCount(0)
      }
      expect(pedidos, 'sin entrada no se manda el pedido').toBe(0)
      await sinDesborde(p, `pedir ${ancho}`)
    } finally {
      await ctx.close()
    }
  })

  test(`L19-b · ${ancho} · «Ya tengo cuenta» sin red: avisa y no sale de la app`, async ({ browser }) => {
    const ctx = await browser.newContext({ ...OPCIONES, viewport: { width: ancho, height: 844 } })
    vigilarIA(ctx)
    try {
      const p = await ctx.newPage()
      const logins: string[] = []
      p.on('request', (r) => {
        if (/\/api\/auth\/(signin|error)/.test(r.url())) logins.push(r.url())
      })
      await p.route(RUTA_PROVIDERS, (ruta) => ruta.abort())
      await abrirPortada(p, ancho)
      await llegarA(p, MATERIA)
      await tarjeta(p, MATERIA).click()
      const dialogo = p.getByRole('dialog')
      await expect(dialogo.getByText(PORTAL.entrar.titulo)).toBeVisible()
      const antes = p.url()
      const boton = dialogo.getByRole('button', { name: PORTAL.portada.yaTengoCuenta, exact: true })
      await boton.click()
      await expect(dialogo.getByRole('alert').filter({ hasText: PORTAL.errores.sinRed })).toBeVisible()
      await expect(boton).toBeEnabled()
      await expect(dialogo.getByRole('button', { name: INGRESO.abriendoGoogle })).toHaveCount(0)
      expect(p.url()).toBe(antes)
      expect(logins).toEqual([])
    } finally {
      await ctx.close()
    }
  })
}

test('L19-b · 390 y 1280 · «Guardá tu materia» sin red: avisa y no sale de la app', async () => {
  // La tarjeta solo aparece con algo empezado: se arma una materia del portal (copia el temario, sin IA).
  const armada = await invitada.request.post(`/api/i/${SLUG}/materias`, { data: { programa: PROGRAMA } })
  expect(armada.ok(), await armada.text()).toBe(true)
  await pagina.route(RUTA_PROVIDERS, (ruta) => ruta.abort())
  try {
    for (const ancho of ANCHOS) {
      await abrirPortada(pagina, ancho)
      const caja = contenido(pagina).getByRole('region', { name: PORTAL_VUELTA.titulo })
      const antes = pagina.url()
      const boton = caja.getByRole('button', { name: PORTAL_VUELTA.boton, exact: true })
      await boton.click()
      await expect(caja.getByRole('alert')).toHaveText(PORTAL.errores.sinRed)
      await expect(boton).toBeEnabled()
      expect(pagina.url()).toBe(antes)
      await sinDesborde(pagina, `guardá tu materia ${ancho}`)
      await sinViolacionesGraves(pagina, 'portada con «Guardá tu materia»')
    }
  } finally {
    await pagina.unroute(RUTA_PROVIDERS)
  }
})

for (const ancho of ANCHOS) {
  test(`L19-d · ${ancho} · el programa y la lista dicen en qué portal está`, async () => {
    await admin.setViewportSize({ width: ancho, height: 900 })
    const r = await admin.goto(`/admin/programas/${PROGRAMA}`)
    expect(r?.status(), '404: ¿stg-admin-qa está en ADMIN_EMAILS?').toBe(200)
    const linea = contenido(admin).locator('[data-portal-del-programa]')
    await expect(linea).toContainText(PROGRAMAS_ADMIN.portal.seVe(INSTITUTO), { timeout: 60_000 })
    const ver = linea.getByRole('link', { name: PROGRAMAS_ADMIN.portal.ver(INSTITUTO), exact: true })
    await expect(ver).toHaveAttribute('href', /^\/admin\/instituciones\/\d+$/)
    institutoId = Number((await ver.getAttribute('href'))?.split('/').pop())
    await sinDesborde(admin, `programa ${ancho}`)

    await admin.goto('/admin/programas')
    const fila = contenido(admin).locator(`li[data-programa="${PROGRAMA}"]`)
    await expect(fila).toContainText(PROGRAMAS_ADMIN.lista.portal(INSTITUTO), { timeout: 60_000 })
    await sinDesborde(admin, `lista de programas ${ancho}`)
  })

  test(`L19-c · ${ancho} · el editor del instituto: resumen, «Abrir el portal» y avisos en su sección`, async () => {
    expect(institutoId, 'depende de L19-d').toBeGreaterThan(0)
    await admin.setViewportSize({ width: ancho, height: 900 })
    await admin.goto(`/admin/instituciones/${institutoId}`)
    await esperarHidratacion(admin)
    const c = contenido(admin)
    const resumen = c.getByRole('region', { name: ADMIN_INSTITUCIONES.resumen.titulo, exact: true })
    await expect(resumen).toBeVisible({ timeout: 60_000 })
    await expect(resumen).toContainText(/Se ven? (\d+ )?materias?\./)

    const abrir = c.getByRole('region', { name: ADMIN_INSTITUCIONES.llave.titulo, exact: true }).getByRole('link', { name: new RegExp(`^${ADMIN_INSTITUCIONES.resumen.abrir}`) })
    await expect(abrir).toHaveAttribute('href', `/i/${SLUG}`)
    await expect(abrir).toHaveAttribute('target', '_blank')
    await expect(abrir).toHaveAccessibleName(/otra pestaña/)

    const programas = c.getByRole('region', { name: ADMIN_INSTITUCIONES.asignar.titulo, exact: true })
    const guardar = programas.getByRole('button', { name: ADMIN_INSTITUCIONES.asignar.guardar, exact: true })
    const fallo = `eqa: no se guardaron los programas (${ancho})`
    let respuesta: { status: number; json: object } = { status: 500, json: { error: fallo } }
    const ruta = `**/api/admin/instituciones/portal/${institutoId}/programas`
    await admin.route(ruta, (r) => r.fulfill(respuesta))
    try {
      await guardar.click()
      await expect(programas.getByRole('alert')).toHaveText(fallo)
      await expect(c.getByText(fallo), 'el error sale una sola vez, en su sección').toHaveCount(1)
      respuesta = { status: 200, json: { asignados: 0 } }
      await guardar.click()
      await expect(programas.getByRole('status').filter({ hasText: ADMIN_INSTITUCIONES.asignar.guardado })).toBeVisible()
      await expect(c.getByText(ADMIN_INSTITUCIONES.asignar.guardado, { exact: true }), 'el aviso sale una sola vez, en su sección').toHaveCount(1)
      await expect(programas.getByRole('alert')).toHaveText('')
    } finally {
      await admin.unroute(ruta)
    }
    await sinDesborde(admin, `editor ${ancho}`)
    await sinViolacionesGraves(admin, 'editor del instituto')
  })
}

test('no se pidió ninguna ruta de IA', () => {
  expect(aIA).toEqual([])
})
