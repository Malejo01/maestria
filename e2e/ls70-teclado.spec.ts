import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { alumnaConCuenta, BASE, crearGrupoConTarea, hacerLaTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, type Grupo } from './az-ayudas'

/**
 * LS70 · Recorrido con teclado (solo Tab, Shift+Tab, Enter, Esc y flechas, nada de mouse y sin axe) de lo que cambió hoy
 * del lado del alumno, a 1280 px y sin IA:
 *
 *   1. `/aulas` → la tarjeta de la tarea → «Hacer otro intento» (Tab hasta llegar, Shift+Tab y Tab de vuelta, Enter).
 *   2. En el cuestionario, Esc abre «¿Salís del cuestionario?»: el foco arranca en «Seguir respondiendo», el foco no se
 *      escapa del diálogo y Enter vuelve a la pregunta. Después se sale con teclado («Salir»).
 *   3. La campana: se abre con Enter, Esc la cierra y el foco vuelve a la campana.
 *   4. `/history`: las pestañas se manejan con las flechas.
 *
 * En todos los pasos el foco se mira con `:focus` y un Tab que lo deja en `<body>` es un fallo («se perdió el foco»).
 * Si algo no se puede hacer con teclado, el caso lo dice en el mensaje: es de la app, acá no se arregla.
 *
 *   npx playwright test e2e/ls70-teclado.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Datos propios: un docente con su grupo y su tarea, y una alumna con cuenta que ya la hizo una vez (así «/history» tiene
 * algo y la tarjeta dice «Hacer otro intento»). Todo se borra en el `afterAll`. Los nombres están escritos a mano para que
 * el caso falle si alguien cambia el texto sin cambiar este e2e.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
// Los contextos se crean en el beforeAll, no con el fixture: el trace no los puede copiar si algo falla.
test.use({ viewport: { width: 1280, height: 800 }, baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}ls70`
const MAX_TABS = 80

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo | undefined
let teo: BrowserContext
const ids: string[] = []
const contextos: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)
  const t = await alumnaConCuenta(browser, sql, SUFIJO, 'Teo', grupo.codigo)
  teo = t.contexto
  ids.push(t.id)
  contextos.push(teo)
  const p = await teo.newPage()
  await p.setViewportSize({ width: 1280, height: 800 })
  await hacerLaTarea(p, grupo.materia)
  await p.close()
})

test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, contextos)
})

interface Foco {
  tag: string
  nombre: string
  rol: string
  seleccionada: string
  enDialogo: boolean
}

const foco = (page: Page): Promise<Foco> =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null
    return {
      tag: e?.tagName ?? '',
      nombre: (e?.getAttribute('aria-label') ?? e?.innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 90),
      rol: e?.getAttribute('role') ?? '',
      seleccionada: e?.getAttribute('aria-selected') ?? '',
      enDialogo: Boolean(e?.closest('[role="dialog"], [role="alertdialog"]')),
    }
  })

/** Aprieta una tecla y verifica que el foco no se perdió (no quedó en <body>). Devuelve dónde quedó. */
async function apretar(page: Page, tecla: string, donde: string): Promise<Foco> {
  await page.keyboard.press(tecla)
  const f = await foco(page)
  expect(f.tag, `el foco se perdió con ${tecla} (${donde})`).not.toBe('BODY')
  return f
}

/** Tab hasta que el foco cae en un elemento cuyo nombre coincide. Falla si pasan MAX_TABS o si el foco se pierde. */
async function tabHasta(page: Page, nombre: RegExp, donde: string): Promise<string[]> {
  const recorrido: string[] = []
  for (let i = 0; i < MAX_TABS; i++) {
    const f = await apretar(page, 'Tab', `${donde}, después de: ${recorrido.slice(-4).join(' > ') || 'el inicio'}`)
    recorrido.push(f.nombre || `<${f.tag.toLowerCase()}>`)
    if (nombre.test(f.nombre)) return recorrido
  }
  throw new Error(`Con Tab no se llegó a «${nombre}» (${donde}) en ${MAX_TABS} pasos; recorrido: ${recorrido.join(' > ')}`)
}

test.describe('LS70 teclado', () => {
  test('LS70 · del grupo a la tarea, el diálogo de salida, la campana y las pestañas, solo con teclado (1280 px)', async () => {
    test.setTimeout(240_000)
    const page = await teo.newPage()
    await page.setViewportSize({ width: 1280, height: 800 })

    // 1. `/aulas` → la tarjeta → «Hacer otro intento».
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    await expect(page.getByText(grupo!.materia).first()).toBeVisible({ timeout: 30_000 })
    await tabHasta(page, /^Hacer otro intento(:|$)/, '/aulas hasta la tarea')
    await expect(page.locator(':focus')).toHaveText('Hacer otro intento')
    await expect(page.locator(':focus')).toBeVisible()
    // Shift+Tab retrocede un lugar (sin perder el foco) y Tab vuelve al mismo botón.
    const atras = await apretar(page, 'Shift+Tab', '/aulas, un lugar antes de la tarea')
    expect(atras.nombre, 'Shift+Tab sale del botón de la tarea').not.toMatch(/^Hacer otro intento(:|$)/)
    await apretar(page, 'Tab', '/aulas, de vuelta a la tarea')
    await expect(page.locator(':focus')).toHaveText('Hacer otro intento')
    await page.keyboard.press('Enter')

    // 2. Cuestionario: Esc → «¿Salís del cuestionario?».
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 60_000 })
    await page.keyboard.press('Escape')
    const dialogo = page.getByRole('dialog', { name: '¿Salís del cuestionario?' })
    await expect(dialogo).toBeVisible()
    await expect(page.locator(':focus')).toHaveText('Seguir respondiendo')
    // El foco queda adentro del diálogo en las dos direcciones.
    const siguiente = await apretar(page, 'Tab', 'diálogo de salida, Tab')
    expect(siguiente.enDialogo, 'Tab no saca el foco del diálogo de salida').toBe(true)
    const anterior = await apretar(page, 'Shift+Tab', 'diálogo de salida, Shift+Tab')
    expect(anterior.enDialogo, 'Shift+Tab no saca el foco del diálogo de salida').toBe(true)
    // Enter en «Seguir respondiendo» cierra el diálogo y vuelve a la pregunta.
    await expect(page.locator(':focus')).toHaveText('Seguir respondiendo')
    await page.keyboard.press('Enter')
    await expect(dialogo).toBeHidden()
    await expect(page.getByRole('radio').first()).toBeVisible()
    // El foco que devuelve el diálogo llega un instante después de cerrarse: se espera antes de decir que se perdió.
    await expect.poll(async () => (await foco(page)).tag, { timeout: 3_000, message: 'al volver a la pregunta el foco quedó en <body> (se perdió)' }).not.toBe('BODY')
    // Salir también se puede con teclado: Esc, Tab hasta «Salir», Enter.
    await page.keyboard.press('Escape')
    await expect(dialogo).toBeVisible()
    await expect(page.locator(':focus')).toHaveText('Seguir respondiendo')
    await tabHasta(page, /^Salir$/, 'diálogo de salida hasta «Salir»')
    await expect(page.locator(':focus')).toHaveText('Salir')
    await page.keyboard.press('Enter')
    await expect(dialogo).toBeHidden()
    await expect(page.getByRole('radio')).toHaveCount(0)

    // 3. La campana: Enter la abre, Esc la cierra y el foco vuelve a ella.
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    await tabHasta(page, /^Avisos/, 'la campana')
    const campana = page.getByRole('button', { name: /^Avisos/ })
    await expect(campana).toBeFocused()
    await page.keyboard.press('Enter')
    const avisos = page.getByRole('dialog', { name: 'Avisos' })
    await expect(avisos).toBeVisible()
    const adentro = await foco(page)
    expect.soft(adentro.enDialogo, 'al abrir la campana con Enter el foco no entró al panel de avisos').toBe(true)
    await page.keyboard.press('Escape')
    await expect(avisos).toBeHidden()
    await expect(campana, 'al cerrar con Esc el foco no volvió a la campana').toBeFocused()

    // 4. `/history`: las pestañas con las flechas.
    await page.goto('/history')
    await tabHasta(page, /^Lo que hice$/, '/history hasta la primera pestaña')
    await expect(page.locator(':focus')).toHaveAttribute('role', 'tab')
    await expect(page.locator(':focus')).toHaveAttribute('aria-selected', 'true')
    const orden = [/^Por tema$/, /^Errores que se repiten/, /^Mis consejos$/, /^Lo que hice$/]
    for (const nombre of orden) {
      await page.keyboard.press('ArrowRight')
      // Las flechas mueven el foco un instante después (la lista de pestañas lo hace en el cuadro siguiente).
      await expect.poll(async () => (await foco(page)).nombre, { timeout: 3_000, message: 'la flecha → pasa a la pestaña siguiente (y da la vuelta al final)' }).toMatch(nombre)
      const f = await foco(page)
      expect(f.rol).toBe('tab')
      expect(f.seleccionada, `la pestaña «${f.nombre}» queda seleccionada al llegar con la flecha`).toBe('true')
    }
    await page.keyboard.press('ArrowLeft')
    await expect.poll(async () => (await foco(page)).nombre, { timeout: 3_000, message: 'la flecha ← de la primera da la vuelta a la última' }).toMatch(/^Mis consejos$/)
    const izquierda = await foco(page)
    expect(izquierda.seleccionada).toBe('true')
    // Tab sale de la lista de pestañas hacia el contenido, sin perder el foco.
    const salida = await apretar(page, 'Tab', 'de las pestañas al contenido')
    expect(salida.rol, 'Tab sale de la lista de pestañas').not.toBe('tab')
    await page.close()
  })
})
