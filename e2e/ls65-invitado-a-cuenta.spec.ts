import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, hacerLaTarea, HAY_STAGING, invitadoEnElGrupo, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, type Grupo } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * LS65 · Un invitado que se hizo una cuenta: el grupo que tenía aparece en `/aulas` y nunca se ve el cartel
 * «Todavía no estás en ningún grupo», ni un instante (LS61). Después se suma a un segundo grupo con el código y
 * aparece sin recargar. A 390 y a 1280 px, sin IA.
 *
 *   npx playwright test e2e/ls65-invitado-a-cuenta.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * El traspaso (`POST /api/student/guest/claim`) pide las dos identidades a la vez: la sesión real y la cookie de invitado.
 * Sin Google se arma así: en un mismo contexto el invitado entra al grupo con el código (cookie de invitado) y hace la
 * tarea; después se entra con una cuenta de staging por el ingreso de desarrollo (`/api/auth/callback/dev`, la misma
 * que usan los demás e2e), que deja la sesión sin tocar la cookie. Al abrir `/aulas` se dispara el traspaso.
 *
 * Cómo se mira «ni un instante»: un script que corre antes de que la página exista y mira el texto visible en cada
 * cambio del documento (también el HTML que llega del servidor). Si el cartel aparece una sola vez, queda anotado.
 *
 * Datos propios (dos docentes, cada uno con su grupo y su tarea; una cuenta y un invitado por ancho), todo se borra
 * en el `afterAll`. Capturas en `docs/capturas/ls65/`.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
// Los contextos se crean en el caso y en el beforeAll, no con el fixture: el trace no los puede copiar si algo falla.
test.use({ baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}ls65`
const CAPTURAS = process.env.E2E_CAPTURAS ?? carpetaDeCapturas('ls65')
// Escrito a mano (no leído de lib/textos.ts) para que el caso falle si alguien cambia el texto sin cambiar este e2e.
const CARTEL = 'Todavía no estás en ningún grupo'

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let primero: Grupo | undefined
let segundo: Grupo | undefined
const ids: string[] = []
const contextos: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  primero = await crearGrupoConTarea(browser, sql, `${SUFIJO}a`)
  contextos.push(primero.docente)
  segundo = await crearGrupoConTarea(browser, sql, `${SUFIJO}b`)
  contextos.push(segundo.docente)
})

test.afterAll(async () => {
  if (segundo) await limpiar(sql, segundo.docenteId, [], [])
  if (primero) await limpiar(sql, primero.docenteId, ids, contextos)
})

/** Anota si el cartel se vio alguna vez en la página (HTML del servidor incluido). */
async function vigilarElCartel(page: Page) {
  await page.addInitScript((cartel) => {
    const w = window as unknown as { __cartelVisto: boolean; __cartelCuando?: string }
    w.__cartelVisto = false
    const mirar = () => {
      if (!w.__cartelVisto && document.body?.innerText?.includes(cartel)) {
        w.__cartelVisto = true
        w.__cartelCuando = `a los ${Math.round(performance.now())} ms, documento ${document.readyState}, en ${location.pathname}`
      }
    }
    new MutationObserver(mirar).observe(document, { childList: true, subtree: true, characterData: true })
    mirar()
  }, CARTEL)
}

/** Si el cartel se vio, devuelve cuándo (para el mensaje del fallo); si no, null. */
const cartelVisto = (page: Page) => page.evaluate(() => ((window as unknown as { __cartelVisto: boolean; __cartelCuando?: string }).__cartelVisto ? ((window as unknown as { __cartelCuando?: string }).__cartelCuando ?? 'sí') : null))

for (const ancho of [390, 1280]) {
  test(`LS65 · del invitado a la cuenta: el grupo está y el cartel de «sin grupo» nunca se ve (${ancho} px)`, async ({ browser }) => {
    test.setTimeout(420_000)
    const alto = ancho === 390 ? 844 : 800
    const g1 = primero!
    const g2 = segundo!

    // 1. Invitado: entra al grupo con el código y hace la tarea.
    const inv = await invitadoEnElGrupo(browser, g1.codigo, `Invi ${ancho}`)
    contextos.push(inv.contexto)
    ids.push(inv.id)
    const page = await inv.contexto.newPage()
    await page.setViewportSize({ width: ancho, height: alto })
    await hacerLaTarea(page, g1.materia)

    // 2. Se hace una cuenta: una cuenta de staging entra en el mismo contexto (la cookie de invitado queda). CZ1: con el mismo primer nombre que el invitado («Invi»), si no el traspaso preguntaría.
    const cuentaId = `stg-ls65-cuenta-${ancho}-${SUFIJO}`
    ids.push(cuentaId)
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
      VALUES (${cuentaId}, ${`${cuentaId}@staging.invalid`}, ${`Invi LS65 ${ancho}`}, 'ALUMNO', true, NOW(), NOW())
    `
    await page.goto('/')
    await entrarConId(page, cuentaId)

    // 3. `/aulas`: se dispara el traspaso; el grupo aparece y el cartel nunca se vio.
    await vigilarElCartel(page)
    const traspaso = page.waitForResponse((r) => r.url().includes('/api/student/guest/claim') && r.request().method() === 'POST', { timeout: 60_000 })
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    const respuesta = await (await traspaso).json()
    expect(respuesta, 'el traspaso movió el grupo del invitado a la cuenta').toMatchObject({ claimed: true })
    await expect(page.getByText(g1.materia).first()).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(CARTEL)).toHaveCount(0)
    expect.soft(await cartelVisto(page), `«${CARTEL}» se vio en algún momento mientras pasaba el traspaso`).toBeNull()
    await page.screenshot({ path: `${CAPTURAS}/ls65-del-invitado-a-la-cuenta-${ancho}.png` })

    // 4. Se suma a un segundo grupo con el código: aparece sin recargar y el cartel sigue sin verse.
    await page.evaluate(() => ((window as unknown as { __sinRecargar: boolean }).__sinRecargar = true))
    await page.getByPlaceholder('7K4P2M').fill(g2.codigo)
    await page.getByRole('button', { name: /^Entrar al (grupo|curso)$/ }).click()
    await expect(page.getByText(g2.materia).first()).toBeVisible({ timeout: 30_000 })
    expect(await page.evaluate(() => (window as unknown as { __sinRecargar?: boolean }).__sinRecargar), 'no recargó la página').toBe(true)
    await expect(page.getByText(g1.materia).first()).toBeVisible()
    expect.soft(await cartelVisto(page), `«${CARTEL}» se vio al sumarse al segundo grupo`).toBeNull()
    await page.screenshot({ path: `${CAPTURAS}/ls65-segundo-grupo-${ancho}.png` })
    await page.close()
  })
}
