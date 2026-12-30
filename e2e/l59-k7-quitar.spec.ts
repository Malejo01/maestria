import { expect, test } from '@playwright/test'
import { contenido, entrarConId } from './ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { contexto, institutoConCurso, limpiar, sqlPromesa } from './l59-ayudas'
import { INSTITUCION } from '../lib/textos'

/**
 * L59 (O1, K7) · El admin quita a una docente del instituto desde /admin/instituciones/[id]: ve cuántos cursos se cierran,
 * confirma, y ya no figura. Necesita ADMIN_EMAILS con stg-admin-qa@staging.invalid en el servidor.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l59-k7-quitar.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = `eqa-l59k7-${Date.now().toString(36)}`

test.afterAll(async () => expect(await limpiar(await sqlPromesa, PREFIJO)).toBe(0))

test('K7 · quitar a una docente avisa que se cierra 1 curso, y después ya no figura', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const i = await institutoConCurso(sql, PREFIJO)
  const nombre = `Docente Ficticia ${PREFIJO}`

  const ctx = await contexto(browser)
  try {
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, 'stg-admin-qa')
    await page.goto(`/admin/instituciones/${i.institucionId}`, { timeout: 120_000 })
    await esperarHidratacion(page)

    const t = INSTITUCION.gestion
    await contenido(page).getByRole('button', { name: t.docentes.quitarA(nombre) }).click()
    const dialogo = page.getByRole('alertdialog').or(page.getByRole('dialog'))
    await expect(dialogo.getByText(t.confirmar.titulo(nombre))).toBeVisible()
    // Entre la frase de los cursos y la de los grupos propios puede ir la de los totales, según el servidor.
    await expect(dialogo).toContainText('Se cierra 1 curso del instituto para siempre: sus alumnos salen, dejan de compartir su avance y el link deja de servir.')
    await expect(dialogo).toContainText('Sus grupos propios, con sus alumnos, no cambian.')
    const borrado = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes(`/docentes/${i.docente}`), { timeout: 120_000 })
    await dialogo.getByRole('button', { name: t.confirmar.confirmar }).click()
    expect((await borrado).status()).toBe(204)
    // Con el diálogo abierto la lista queda oculta para los roles: primero se espera a que se cierre.
    await expect(dialogo).toHaveCount(0, { timeout: 60_000 })

    await expect(contenido(page).getByRole('button', { name: t.docentes.quitarA(nombre) })).toHaveCount(0, { timeout: 60_000 })
    await page.reload({ timeout: 120_000 })
    await expect(contenido(page).locator('[data-docentes-lista]')).toBeVisible({ timeout: 60_000 })
    await expect(contenido(page).locator('[data-docentes-lista]')).not.toContainText(nombre)

    const [m] = (await sql`SELECT COUNT(*)::int AS n FROM miembros_institucion WHERE institucion_id = ${i.institucionId} AND user_id = ${i.docente}`) as { n: number }[]
    expect(m.n).toBe(0)
    const [c] = (await sql`SELECT cerrado_el IS NOT NULL AS cerrado FROM cursos_institucion WHERE id = ${i.cursoId}`) as { cerrado: boolean }[]
    expect(c.cerrado).toBe(true)
  } finally {
    await ctx.close()
  }
})
