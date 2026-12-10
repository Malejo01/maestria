import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { alumnaConCuenta, BASE, crearGrupoConTarea, hacerLaTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, type Grupo } from './az-ayudas'

/**
 * LS73 · Recorrido con teclado del lado del docente (solo Tab, Shift+Tab, Enter, Esc y flechas, sin mouse ni axe), a 1280 px y sin IA:
 *
 *   1. «Hoy»: Tab hasta la tarjeta de la semana y Enter en «Ver quién entregó en <grupo>» abre la página del grupo.
 *   2. Página del grupo: el menú «Más acciones del curso» se abre con Enter, se mueve con las flechas, Esc lo cierra y el foco vuelve al botón.
 *   3. «Mandar tarea»: el foco arranca dentro del diálogo (LS22), Tab y Shift+Tab no se escapan y Esc devuelve el foco a «Mandar tarea» (LS17).
 *   4. El buscador de alumnos (arriba, en todas las pantallas): se escribe, las flechas recorren los resultados, Enter abre la ficha y se vuelve.
 *   5. La campana de avisos: Enter la abre, Esc la cierra y el foco vuelve a ella.
 *
 * En cada paso el foco se mira con `:focus`; un Tab que lo deja en `<body>` es un fallo («se perdió el foco»). Si algo no se
 * puede hacer con teclado, el mensaje del caso lo dice: es de la app, acá no se arregla.
 *
 *   npx playwright test e2e/ls73-teclado-docente.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Datos propios: un docente con su grupo, su tarea y una alumna con cuenta que ya la entregó (así «Hoy» tiene la tarjeta de la
 * semana y el buscador tiene a quién encontrar). Todo se borra en el `afterAll`. Los nombres están escritos a mano para que el
 * caso falle si alguien cambia el texto sin cambiar este e2e.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
// Los contextos se crean en el beforeAll, no con el fixture: el trace no los puede copiar si algo falla.
test.use({ viewport: { width: 1280, height: 800 }, baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}ls73`
const MAX_TABS = 80

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo | undefined
let alumnaId = ''
const contextos: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)
  const a = await alumnaConCuenta(browser, sql, SUFIJO, 'Bea', grupo.codigo)
  alumnaId = a.id
  contextos.push(a.contexto)
  const p = await a.contexto.newPage()
  await hacerLaTarea(p, grupo.materia)
  await p.close()
})

test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, alumnaId ? [alumnaId] : [], contextos)
})

interface Foco {
  tag: string
  nombre: string
  rol: string
  enDialogo: boolean
}

const foco = (page: Page): Promise<Foco> =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null
    return {
      tag: e?.tagName ?? '',
      nombre: (e?.getAttribute('aria-label') ?? e?.innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 90),
      rol: e?.getAttribute('role') ?? '',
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
    const f = await apretar(page, 'Tab', `${donde}, recorrido: ${recorrido.join(' > ') || 'el inicio'}`)
    recorrido.push(f.nombre || `<${f.tag.toLowerCase()}>`)
    if (nombre.test(f.nombre)) return recorrido
  }
  throw new Error(`Con Tab no se llegó a «${nombre}» (${donde}) en ${MAX_TABS} pasos; recorrido: ${recorrido.join(' > ')}`)
}

/** Espera (un instante: Radix devuelve el foco en el cuadro siguiente) a que el foco esté en el elemento. */
async function focoVuelveA(page: Page, nombre: RegExp, mensaje: string) {
  await expect.poll(async () => (await foco(page)).nombre, { timeout: 3_000, message: mensaje }).toMatch(nombre)
}

test.describe('LS73 teclado docente', () => {
  test('LS73 · de «Hoy» al grupo, el menú, mandar una tarea, el buscador y la campana, solo con teclado (1280 px)', async () => {
    test.setTimeout(240_000)
    const g = grupo!
    const page = await g.docente.newPage()
    await page.setViewportSize({ width: 1280, height: 800 })

    // 1. «Hoy» → la tarjeta de la semana → el grupo.
    await page.goto('/teacher')
    await saltearPrimeraVez(page).catch(() => {})
    await expect(page.getByText('Esta semana').first()).toBeVisible({ timeout: 60_000 })
    await tabHasta(page, /^Ver quién entregó en E2E AZ 1\.º A/, '«Hoy» hasta la tarjeta de la tarea')
    await expect(page.locator(':focus')).toBeVisible()
    await expect(page.locator(':focus')).toHaveAttribute('href', /\/teacher\/grupos\/\d+/)
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/teacher\/grupos\/\d+/, { timeout: 60_000 })
    await expect(page.getByRole('heading', { name: /E2E AZ 1\.º A/ }).first()).toBeVisible({ timeout: 30_000 })

    // El enlace de «Hoy» llega con un ancla (a la sección de tareas): el Tab siguiente sigue desde ahí. Para recorrer la página entera se vuelve a abrir sin ancla.
    const urlDelGrupo = `/teacher/grupos/${g.grupoId}`
    await page.goto(urlDelGrupo)
    await expect(page.getByRole('button', { name: 'Mandar tarea', exact: true })).toBeVisible({ timeout: 30_000 })

    // 2. El menú «Más acciones del curso»: Enter, flechas, Esc y el foco vuelve al botón.
    await tabHasta(page, /^Más acciones del (curso|grupo)$/, 'página del grupo hasta el menú «Más»')
    const mas = page.getByRole('button', { name: /^Más acciones del (curso|grupo)$/ })
    await expect(mas).toBeFocused()
    await page.keyboard.press('Enter')
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    await expect.poll(async () => (await foco(page)).rol, { timeout: 3_000, message: 'al abrir el menú con Enter el foco no entró a una opción del menú' }).toBe('menuitem')
    const primera = (await foco(page)).nombre
    // Las flechas mueven el foco un cuadro después (Radix): se espera, no se lee al instante.
    await page.keyboard.press('ArrowDown')
    await expect.poll(async () => (await foco(page)).nombre, { timeout: 3_000, message: 'la flecha ↓ pasa a la opción siguiente del menú' }).not.toBe(primera)
    expect((await foco(page)).rol, 'la flecha ↓ se queda en las opciones del menú').toBe('menuitem')
    await page.keyboard.press('ArrowUp')
    await expect.poll(async () => (await foco(page)).nombre, { timeout: 3_000, message: 'la flecha ↑ vuelve a la primera opción del menú' }).toBe(primera)
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(mas, 'al cerrar el menú con Esc el foco no volvió al botón «Más»').toBeFocused()

    // 3. «Mandar tarea»: foco inicial dentro del diálogo, Tab sin escaparse y Esc devuelve el foco al botón.
    // «Mandar tarea» está justo antes del menú «Más» en el orden de Tab: Shift+Tab desde ahí llega.
    const mandar = page.getByRole('button', { name: 'Mandar tarea', exact: true })
    const retroceso = await apretar(page, 'Shift+Tab', 'del menú «Más» a «Mandar tarea»')
    const llego = await mandar.evaluate((el) => el === document.activeElement)
    const estado = await mandar.evaluate((el) => JSON.stringify({ disabled: (el as HTMLButtonElement).disabled, tabindex: el.getAttribute('tabindex'), inerte: el.closest('[inert]') !== null, ocultoAriaHidden: el.closest('[aria-hidden="true"]') !== null, display: getComputedStyle(el).visibility }))
    expect.soft(llego, `Shift+Tab desde «Más acciones» no llegó a «Mandar tarea» (el foco quedó en «${retroceso.nombre}»; estado del botón: ${estado})`).toBe(true)
    // Para seguir, se llega a «Mandar tarea» con Tab desde el inicio de la página.
    if (!llego) {
      await page.goto(urlDelGrupo)
      await expect(mandar).toBeVisible({ timeout: 30_000 })
      await page.evaluate(() => window.scrollTo(0, 0))
      await tabHasta(page, /^Mandar tarea$/, 'página del grupo hasta «Mandar tarea»')
    }
    await expect(mandar).toBeFocused()
    await page.keyboard.press('Enter')
    const dialogo = page.getByRole('dialog', { name: /^Mandar una tarea al (grupo|curso)$/ })
    await expect(dialogo).toBeVisible()
    await expect.poll(async () => (await foco(page)).enDialogo, { timeout: 3_000, message: 'al abrir «Mandar una tarea al grupo» el foco no arrancó dentro del diálogo' }).toBe(true)
    for (let i = 0; i < 6; i++) expect((await apretar(page, 'Tab', 'diálogo «Mandar una tarea al grupo», Tab')).enDialogo, 'Tab sacó el foco del diálogo «Mandar una tarea al grupo»').toBe(true)
    for (let i = 0; i < 8; i++) expect((await apretar(page, 'Shift+Tab', 'diálogo «Mandar una tarea al grupo», Shift+Tab')).enDialogo, 'Shift+Tab sacó el foco del diálogo «Mandar una tarea al grupo»').toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialogo).toBeHidden()
    await expect(mandar, 'al cerrar «Mandar una tarea al grupo» con Esc el foco no volvió al botón que lo abrió').toBeFocused()

    // 4. El buscador de alumnos: escribir, flechas, Enter abre la ficha y se vuelve.
    await page.goto('/teacher?seccion=alumnos&vista=alumnos')
    await expect(page.getByRole('heading', { name: 'Mis alumnos', level: 1 })).toBeVisible({ timeout: 60_000 })
    const campo = page.getByRole('combobox', { name: 'Buscar alumno', exact: true })
    // Se llega con Tab desde el inicio de la página (el buscador es un solo campo en la barra de arriba).
    for (let i = 0; i < MAX_TABS && !(await campo.evaluate((el) => el === document.activeElement)); i++) await apretar(page, 'Tab', 'hasta el buscador')
    await expect(campo, 'con Tab no se llegó al buscador de alumnos').toBeFocused()
    await page.keyboard.type('bea')
    const opcion = page.getByRole('option', { name: /Bea Prueba AZ/ })
    await expect(opcion).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expect(opcion, 'la flecha ↓ marca el resultado').toHaveAttribute('aria-selected', 'true')
    await expect(campo, 'el foco se queda en el campo mientras se recorren los resultados').toBeFocused()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/teacher\/alumnos\/.+/, { timeout: 60_000 })
    await expect(page.getByText('Bea Prueba AZ').first()).toBeVisible({ timeout: 30_000 })
    // Volver (atrás del navegador, que es lo que se hace con Alt+←): el buscador sigue alcanzable con Tab.
    await page.goBack()
    await expect(page.getByRole('heading', { name: 'Mis alumnos', level: 1 })).toBeVisible({ timeout: 60_000 })
    await expect(campo).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 0))
    for (let i = 0; i < MAX_TABS && !(await campo.evaluate((el) => el === document.activeElement)); i++) await apretar(page, 'Tab', 'hasta el buscador, tras volver de la ficha')
    await expect(campo, 'tras volver de la ficha el buscador no se alcanza con Tab').toBeFocused()
    await page.goto('/teacher')
    await expect(page.getByText('Esta semana').first()).toBeVisible({ timeout: 60_000 })
    await tabHasta(page, /^Avisos/, 'hasta la campana')

    // 5. La campana: Enter la abre, Esc la cierra y el foco vuelve a ella.
    const campana = page.getByRole('button', { name: /^Avisos/ })
    await expect(campana).toBeFocused()
    await page.keyboard.press('Enter')
    const avisos = page.getByRole('dialog', { name: 'Avisos' })
    await expect(avisos).toBeVisible()
    await expect.poll(async () => (await foco(page)).enDialogo, { timeout: 3_000, message: 'al abrir la campana con Enter el foco no entró al panel de avisos' }).toBe(true)
    await page.keyboard.press('Escape')
    await expect(avisos).toBeHidden()
    await expect(campana, 'al cerrar la campana con Esc el foco no volvió a ella').toBeFocused()
    await page.close()
  })
})
