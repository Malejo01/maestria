import { expect, test } from '@playwright/test'
import { contenido, entrarConId } from './ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { contexto, limpiar, persona, sqlPromesa } from './l59-ayudas'
import { INSTITUCION } from '../lib/textos'

/**
 * L62-6 · El rótulo «¿Para quién es?» de una invitación de docente (094), a 390 px: el admin lo escribe, la lista lo muestra
 * como «Para: …», no va en el link, y al aceptar la invitación se borra de la base. Sin IA. Datos `eqa-l626-*`, se limpian.
 * Necesita la 094 en staging y ADMIN_EMAILS con stg-admin-qa@staging.invalid en el servidor.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l62-6-rotulo-de-invitacion.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = `eqa-l626-${Date.now().toString(36)}`
const ROTULO = 'eqa- prueba de rótulo'
const CELULAR = { width: 390, height: 844 }

test.afterAll(async () => expect(await limpiar(await sqlPromesa, PREFIJO)).toBe(0))

test('el rótulo se ve en la lista, no va en el link y se borra al aceptar', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const docente = `${PREFIJO}-doc`
  await persona(sql, docente, `Docente Ficticia ${PREFIJO}`, 'DOCENTE')
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`eqa- Instituto ${PREFIJO}`}, ${PREFIJO}, ${docente}) RETURNING id`) as { id: number }[]
  const laInvitacion = async () =>
    (await sql`SELECT para_quien, usada_el IS NOT NULL AS usada FROM invitaciones_institucion WHERE institucion_id = ${inst.id}`) as { para_quien: string | null; usada: boolean }[]

  const admin = await contexto(browser)
  const invitada = await contexto(browser)
  try {
    const page = await admin.newPage()
    await page.setViewportSize(CELULAR)
    page.setDefaultTimeout(60_000)
    await entrarConId(page, 'stg-admin-qa')
    await page.goto(`/admin/instituciones/${inst.id}`, { timeout: 120_000 })
    await esperarHidratacion(page)

    const t = INSTITUCION.invitar
    await contenido(page).getByLabel(t.paraQuien, { exact: true }).fill(ROTULO)
    await contenido(page).getByRole('button', { name: t.boton, exact: true }).click()
    const campo = contenido(page).getByRole('textbox', { name: t.copiar })
    await expect(campo).toBeVisible({ timeout: 120_000 })
    const link = await campo.inputValue()
    expect(link).toContain('/teacher/institucion/unirse/')
    expect(decodeURIComponent(link), 'el rótulo no va en el link').not.toMatch(/eqa|prueba|r[óo]tulo/i)

    const pendientes = contenido(page).locator('[data-invitaciones-pendientes]')
    await expect(pendientes.getByText(INSTITUCION.gestion.pendientes.paraQuien(ROTULO), { exact: true })).toBeVisible({ timeout: 120_000 })
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde, 'desborde a lo ancho a 390').toBeLessThanOrEqual(0)
    expect(await laInvitacion()).toEqual([{ para_quien: ROTULO, usada: false }])

    const otra = await invitada.newPage()
    await otra.setViewportSize(CELULAR)
    otra.setDefaultTimeout(60_000)
    await entrarConId(otra, docente)
    await otra.goto(new URL(link).pathname, { timeout: 120_000 })
    await esperarHidratacion(otra)
    await expect(otra.locator('body')).not.toContainText(ROTULO)
    const aceptada = otra.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/teacher/institucion/unirse'), { timeout: 120_000 })
    await contenido(otra).getByRole('button', { name: INSTITUCION.unirse.boton, exact: true }).click()
    expect((await aceptada).status()).toBe(200)

    await expect.poll(laInvitacion, { timeout: 30_000, message: 'al aceptar, para_quien queda en NULL' }).toEqual([{ para_quien: null, usada: true }])
  } finally {
    await admin.close()
    await invitada.close()
  }
})
