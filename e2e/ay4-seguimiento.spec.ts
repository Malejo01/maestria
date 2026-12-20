import { expect, test } from '@playwright/test'
import { capturarSinRecargar, DOCENTE, entrarComo, GRUPO_LENGUA, marca, sqlDeStaging } from './ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda AY · AY4 — Lo que la profe ve, de punta a punta en staging, CON LOS MAILS APAGADOS:
 *   1. el aviso de 48 h en la campanita: una invitación sin usar de hace 50 horas;
 *   2. el aviso de examen cercano: un alumno invitado con `fecha_examen` dentro de 2 días;
 *   3. la tarjeta del lunes en «Para hoy»: con el reloj del navegador fijo en un lunes (y no aparece un martes).
 *
 * «Hoy» de la tarjeta: la decide el navegador (`esLunesEnArgentina(new Date())` en el cliente), así que
 * se fija con `page.clock.setFixedTime` de Playwright, sin tocar código de producción. Los avisos de la
 * campanita se calculan en el SERVIDOR con la hora real: por eso se siembran fechas relativas a «ahora»
 * (created_at = NOW() - 50 h; fecha_examen = hoy en Argentina + 2 días), no con una fecha simulada.
 *
 * Datos ficticios: dos invitaciones al grupo Lengua de Irina (GRUPO_LENGUA); se borran al terminar.
 * Mails apagados: se comprueba que esta corrida no creó filas en `mails_enviados` de los tipos nuevos.
 *
 * Preparación: `npm run dev:staging` en :3000 (con la migración 051 en staging).
 *   npx playwright test e2e/ay4-seguimiento.spec.ts
 */
const CARPETA = carpetaDeCapturas('ay4')
const LUNES = new Date('2026-12-07T15:00:00Z') // 12:00 en Argentina
const MARTES = new Date('2026-12-08T15:00:00Z')

test.describe.configure({ mode: 'serial' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql
let ids: number[] = []
let mailsAntes = 0
const sufijo = marca()
// Nombres poco comunes: el aviso puede mostrar sólo el primero.
const SIN_ENTRAR = 'Zulema'
const EXAMEN = 'Ernesto'

async function mailsNuevos(): Promise<number> {
  try {
    const f = (await sql`SELECT COUNT(*)::int AS n FROM mails_enviados WHERE tipo IN ('invitado_sin_entrar', 'examen_cerca', 'resumen_lunes')`) as { n: number }[]
    return Number(f[0]?.n ?? 0)
  } catch {
    return 0 // sin la 054/065 no hay tabla o CHECK: tampoco hay mails
  }
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  mailsAntes = await mailsNuevos()
  const a = (await sql`
    INSERT INTO classroom_invitations (classroom_id, nombre, created_at)
    VALUES (${GRUPO_LENGUA.id}, ${`${SIN_ENTRAR} E2E ${sufijo}`}, NOW() - INTERVAL '50 hours') RETURNING id
  `) as { id: number }[]
  const b = (await sql`
    INSERT INTO classroom_invitations (classroom_id, nombre, created_at, fecha_examen)
    VALUES (${GRUPO_LENGUA.id}, ${`${EXAMEN} E2E ${sufijo}`}, NOW() - INTERVAL '1 hour', (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date + 2) RETURNING id
  `) as { id: number }[]
  ids = [a[0].id, b[0].id]
})

test.afterAll(async () => {
  if (ids.length > 0) await sql`DELETE FROM classroom_invitations WHERE id = ANY(${ids})`
})

test('AY2 y AY3 · la campanita avisa del alumno que no entró (48 h) y del examen que se acerca', async ({ page }) => {
  await entrarComo(page, DOCENTE)
  await page.goto('/teacher')
  await page.getByRole('button', { name: /^Avisos/ }).click()
  const avisos = page.getByRole('dialog').or(page.locator('[data-radix-popper-content-wrapper]'))
  await expect(avisos.getByText(new RegExp(`${SIN_ENTRAR}.*todavía no entró`))).toBeVisible({ timeout: 30_000 })
  await expect(avisos.getByText(new RegExp(`${EXAMEN}.*rinde`))).toBeVisible()
  // Cada aviso lleva su acción (no se le escribe al alumno: la profe decide).
  await expect(avisos.getByText('Mandarle el link').first()).toBeVisible()
  await expect(avisos.getByText('Ver su ficha').first()).toBeVisible()
  await capturarSinRecargar(page, CARPETA, 'campanita')
})

test('AY1 · la tarjeta del lunes aparece los lunes y no los martes', async ({ page }) => {
  await page.clock.setFixedTime(LUNES)
  await entrarComo(page, DOCENTE)
  await page.goto('/teacher')
  const tarjeta = page.locator('[data-resumen-lunes]')
  await expect(tarjeta, 'hace falta algún alumno (o invitación) del docente para armar el resumen').toBeVisible({ timeout: 30_000 })
  await expect(tarjeta.getByRole('heading', { name: 'El resumen del lunes' })).toBeVisible()
  await expect(tarjeta.getByRole('link', { name: /Ver la semana/ })).toBeVisible()
  await capturarSinRecargar(page, CARPETA, 'tarjeta-del-lunes', tarjeta)

  await page.clock.setFixedTime(MARTES)
  await page.reload()
  await expect(page.getByRole('heading', { name: /Para hoy/ }).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-resumen-lunes]')).toHaveCount(0)
})

test('con los mails apagados no se mandó ninguno de los tipos nuevos', async () => {
  expect(await mailsNuevos()).toBe(mailsAntes)
})
