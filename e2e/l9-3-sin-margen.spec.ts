import { expect, test } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BANCO_DEL_PROGRAMA as T } from '../lib/textos'
import { formatearUsd } from '../lib/gasto-ia'
import { BASE } from './base'

/**
 * L9-3 · L9-2 «sin margen»: con el tope del día casi en 0, el diálogo no ofrece confirmar y un POST directo da 409 `sin_margen`
 * sin abrir ningún lote. SIN IA (USD 0).
 *
 * Es una SEGUNDA pasada: el servidor se levanta de nuevo con AI_DAILY_BUDGET_USD=0.01 (además de MAESTRIA_BANCO_DEL_PROGRAMA=1,
 * MAESTRIA_BANCO_TOPE_USD_POR_LOTE y ADMIN_EMAILS con stg-admin-qa@staging.invalid) y sin claves de IA. La variable también va en
 * el proceso de Playwright: sin ella el spec se saltea.
 *
 *   E2E_BASE=http://localhost:3100 AI_DAILY_BUDGET_USD=0.01 npx playwright test e2e/l9-3-sin-margen.spec.ts --workers=1
 *   (vale también L9_SIN_MARGEN=1, como dice la tanda)
 *
 * El POST solo se manda DESPUÉS de comprobar en pantalla que el servidor tiene el tope en 0,01: si no, el test corta antes.
 * No escribe nada.
 */
const ADMIN_ID = 'stg-admin-qa'
const SLUG = 'demoprobab'
const DIARIO = 0.01

test.skip(process.env.AI_DAILY_BUDGET_USD !== String(DIARIO) && process.env.L9_SIN_MARGEN !== '1', 'segunda pasada: server con AI_DAILY_BUDGET_USD=0.01 y esa misma variable (o L9_SIN_MARGEN=1) en Playwright')

for (const a of [{ nombre: '1280', ancho: 1280, alto: 900 }, { nombre: '390', ancho: 390, alto: 844 }]) {
  test(`sin margen a ${a.nombre}: el diálogo no ofrece confirmar y el POST directo da 409 sin crear ningún lote`, async ({ browser }) => {
    const sql = await sqlDeStaging()
    const [programa] = (await sql`SELECT id FROM programas_compartidos WHERE slug = ${SLUG}`) as { id: number }[]
    expect(programa, `falta «${SLUG}»: scripts/seed-staging-banco-demo.ts`).toBeTruthy()
    const cuentas = async () => {
      const [f] = (await sql`
        SELECT (SELECT COUNT(*) FROM banco_programa_lotes WHERE programa_id = ${programa.id})::int AS lotes,
               (SELECT COUNT(*) FROM ai_usage_log)::int AS uso
      `) as { lotes: number; uso: number }[]
      return f
    }
    const antes = await cuentas()
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: a.ancho, height: a.alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      let posts = 0
      page.on('request', (r) => {
        if (r.method() === 'POST' && new URL(r.url()).pathname === `/api/admin/programas/${SLUG}/banco`) posts += 1
      })
      await entrarConId(page, ADMIN_ID)
      await page.goto(`/admin/programas/${SLUG}`)
      const seccion = contenido(page).locator('[data-banco-del-programa]')
      await seccion.getByRole('button', { name: T.armarUnidad(2), exact: true }).click({ timeout: 60_000 })
      const dialogo = page.getByRole('alertdialog')
      await expect(dialogo).toBeVisible()
      await expect(dialogo, 'el servidor no está con AI_DAILY_BUDGET_USD=0.01').toContainText(`de ${formatearUsd(DIARIO, 4)}`)
      await expect(dialogo).toContainText('No hay margen')
      await expect(dialogo.getByRole('button', { name: T.dialogo.confirmar, exact: true })).toHaveCount(0)
      await dialogo.getByRole('button', { name: T.dialogo.cancelar, exact: true }).click()
      await expect(dialogo).toBeHidden()
      expect(posts, 'la pantalla no manda nada').toBe(0)

      // Un estimado visto enorme para pasar el control de `estimado_cambio` y llegar al del margen.
      const r = await page.evaluate(async (url) => {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unidad: 2, estimadoVisto: 1000 }) })
        return { status: res.status, cuerpo: (await res.json().catch(() => null)) as { codigo?: string } | null }
      }, `/api/admin/programas/${SLUG}/banco`)
      // Sin clave de Claude (el server de e2e no tiene ninguna), la ruta se niega antes por el proveedor: 503 «proveedor».
      // El 409 «sin_margen» está en app/api/admin/programas/[clave]/banco/route.test.ts; acá vale que no se abra nada.
      if (r.status === 503) expect(r.cuerpo?.codigo).toBe('proveedor')
      else {
        expect(r.status).toBe(409)
        expect(r.cuerpo?.codigo).toBe('sin_margen')
      }
      expect(await cuentas(), 'ni un lote ni una fila de uso de IA').toEqual(antes)
    } finally {
      await ctx.close()
    }
  })
}
