import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { entrarConId, marca, responderUna, simularGeneracion } from './ayudas'
import { MIS_GRUPOS, WIZARD_TEMARIO } from '../lib/textos'

/**
 * Tanda AF · AF7 — recorrido visual de un docente nuevo, con la mirada puesta en
 * lo que TODAVÍA se vea viejo. Dos pasadas: docente PARTICULAR y docente de CURSO.
 *
 *   entrada → arranque → Mis alumnos → agregar alumno → Mis grupos
 *   (en el particular: «Tu link para alumnos») → Mis materias → el armado del
 *   temario por dentro (se abre y se recorre, SIN generar ni subir nada) →
 *   mandar una tarea (IA simulada) → un alumno la hace → /history del alumno.
 *
 * Necesita DOS docentes recién creados en staging, sin materias:
 *   npx tsx scripts/seed-staging-docente-nuevo.ts --env=staging   (dos veces)
 *   $env:AF7_PARTICULAR_ID="aa4-docente-…"; $env:AF7_CURSO_ID="aa4-docente-…"
 *   npx playwright test e2e/af7-recorrido.spec.ts
 * Contra `npm run dev:staging` en http://localhost:3000. Sin el id de una
 * pasada, esa pasada se salta. No gasta IA: la generación está simulada y el
 * wizard no sube ni lee ningún archivo.
 *
 * Capturas en 1280 y 390 px en docs/capturas/af7-recorrido/<particular|curso>/
 * y `notas.json` con, por pantalla, las señales de «se ve viejo» (ver `señales`).
 * Las señales automáticas ayudan; la revisión de las capturas a ojo manda.
 */
const DIR = process.env.AF7_DIR ?? 'docs/capturas/af7-recorrido'
const sello = marca()

const PASADAS = [
  { perfil: 'particular', id: process.env.AF7_PARTICULAR_ID ?? '', modalidad: 'particular' },
  { perfil: 'curso', id: process.env.AF7_CURSO_ID ?? '', modalidad: 'curso' },
] as const

test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 1280, height: 800 } })

// ── Señales de «se ve viejo» ──────────────────────────────────────────────

interface Senales {
  /** Elementos con sombra (el sistema nuevo dice: bordes, no sombras). Se mide sin foco. */
  sombras: { cantidad: number; ejemplos: string[] }
  /** Elementos con degradé de fondo. */
  degrades: { cantidad: number; ejemplos: string[] }
  /** Colores rojizos (el sistema nuevo no usa rojo). */
  rojos: { cantidad: number; ejemplos: string[] }
  /** Clicables que no son enlace, botón ni campo: no se alcanzan con Tab. */
  clicablesSinTeclado: { cantidad: number; ejemplos: string[] }
  /** Elementos con role="button" que no son un <button>. */
  roleButtonFalsos: number
  /** Cuántos de los primeros Tab quedaron en un elemento SIN foco visible (outline ni sombra). */
  sinFocoVisible: { probados: number; sinIndicador: string[] }
  /** La página se desborda en horizontal. */
  desbordeHorizontal: boolean
  /** Elementos de texto con una familia tipográfica ajena a la del sistema (no la de <body>). */
  familiasDistintas: string[]
}

/** Describe un elemento para el informe: etiqueta, clases cortas y un trozo de texto. */
const DESCRIBIR = `(el) => {
  const clases = (el.getAttribute('class') || '').split(/\\s+/).slice(0, 4).join('.')
  const texto = (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 30)
  return el.tagName.toLowerCase() + (clases ? '.' + clases : '') + (texto ? ' «' + texto + '»' : '')
}`

async function señales(page: Page): Promise<Senales> {
  const base = await page.evaluate(`(() => {
    const describir = ${DESCRIBIR}
    const visibles = [...document.querySelectorAll('body *')].filter((el) => {
      const r = el.getBoundingClientRect()
      const e = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && e.visibility !== 'hidden' && e.display !== 'none'
    })
    const juntar = (lista) => ({ cantidad: lista.length, ejemplos: lista.slice(0, 5).map(describir) })
    // Una sombra de verdad: alguna capa con color no transparente (Tailwind deja capas rgba(0,0,0,0) de reserva).
    const sombras = visibles.filter((el) => {
      const s = getComputedStyle(el).boxShadow
      if (!s || s === 'none') return false
      return s.split('(').slice(1).some((capa) => !capa.startsWith('0, 0, 0, 0)'))
    })
    const degrades = visibles.filter((el) => getComputedStyle(el).backgroundImage.includes('gradient'))
    const esRojo = (c) => {
      const m = c.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/)
      if (!m) return false
      const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])]
      return r > 150 && r - g > 80 && r - b > 80
    }
    const rojos = visibles.filter((el) => {
      const e = getComputedStyle(el)
      return esRojo(e.color) || esRojo(e.backgroundColor) || (e.borderTopWidth !== '0px' && esRojo(e.borderTopColor))
    })
    const sinTeclado = visibles.filter((el) => {
      if (getComputedStyle(el).cursor !== 'pointer') return false
      return !el.closest('a[href], button, input, select, textarea, summary, label, [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], [role="switch"]') && el.getAttribute('tabindex') === null
    })
    const roleFalsos = visibles.filter((el) => el.getAttribute('role') === 'button' && el.tagName !== 'BUTTON')
    const familiaDelCuerpo = getComputedStyle(document.body).fontFamily
    const familias = new Set()
    for (const el of visibles) {
      if (!(el.textContent || '').trim() || el.children.length > 0) continue
      const f = getComputedStyle(el).fontFamily
      if (f !== familiaDelCuerpo && !/mono|katex|math/i.test(f)) familias.add(f.split(',')[0])
    }
    return {
      sombras: juntar(sombras),
      degrades: juntar(degrades),
      rojos: juntar(rojos),
      clicablesSinTeclado: juntar(sinTeclado),
      roleButtonFalsos: roleFalsos.length,
      desbordeHorizontal: document.documentElement.scrollWidth > window.innerWidth + 1,
      familiasDistintas: [...familias].slice(0, 5),
    }
  })()`)

  // El foco visible: se recorre con Tab y se mira cada elemento enfocado.
  const sinIndicador: string[] = []
  let probados = 0
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    const visible = (await page.evaluate(`(() => {
      const el = document.activeElement
      if (!el || el === document.body || el.tagName.toLowerCase() === 'nextjs-portal') return null
      const describir = ${DESCRIBIR}
      const e = getComputedStyle(el)
      const conOutline = e.outlineStyle !== 'none' && parseFloat(e.outlineWidth) > 0
      const conSombra = e.boxShadow && e.boxShadow !== 'none'
      const conBorde = el.matches(':focus-visible') && (parseFloat(e.borderTopWidth) > 0)
      return { ok: Boolean(conOutline || conSombra || conBorde), que: describir(el) }
    })()`)) as { ok: boolean; que: string } | null
    if (!visible) continue
    probados++
    if (!visible.ok) sinIndicador.push(visible.que)
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  return { ...(base as Omit<Senales, 'sinFocoVisible'>), sinFocoVisible: { probados, sinIndicador } }
}

// ── Capturas y notas ──────────────────────────────────────────────────────

type Nota = { pantalla: string; url: string; capturas: string[]; senales: Record<string, Senales> }

function guardarNotas(perfil: string, notas: Nota[], extra: Record<string, unknown>) {
  const archivo = `${DIR}/notas.json`
  const actuales = existsSync(archivo) ? (JSON.parse(readFileSync(archivo, 'utf8')) as Record<string, unknown>) : {}
  actuales[perfil] = { ...extra, pantallas: notas }
  writeFileSync(archivo, JSON.stringify(actuales, null, 1))
}

/**
 * Captura la pantalla en 1280 y en 390 px y mide las señales en los dos anchos.
 * Siempre vuelve a 1280. No recarga: sirve también para diálogos abiertos.
 */
async function pantalla(page: Page, perfil: string, notas: Nota[], nombre: string, enfocar?: ReturnType<Page['locator']>): Promise<void> {
  const carpeta = `${DIR}/${perfil}`
  const numero = String(notas.length + 1).padStart(2, '0')
  const nota: Nota = { pantalla: nombre, url: new URL(page.url()).pathname + new URL(page.url()).search, capturas: [], senales: {} }
  for (const ancho of [1280, 390]) {
    await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 800 })
    await page.waitForTimeout(350) // el reacomodo y las animaciones del sistema
    if (enfocar) await enfocar.first().evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => undefined)
    const archivo = `${carpeta}/${numero}-${nombre}-${ancho}.png`
    await page.screenshot({ path: archivo })
    nota.capturas.push(archivo)
    nota.senales[String(ancho)] = await señales(page)
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  notas.push(nota)
}

/** El alumno entra por el link con su nombre, hace la tarea y mira /history. */
async function alumnoHaceLaTareaYMiraSuHistorial(browser: Browser, codigo: string, nombre: string, perfil: string, notas: Nota[]) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pa = await contexto.newPage()
  try {
    await pa.goto(`/aula/${codigo}`)
    const campo = pa.getByRole('textbox', { name: /Cómo te llamás|Nombre/ }).first()
    await expect(campo).toBeVisible({ timeout: 30_000 })
    await campo.fill(nombre)
    await pa.getByRole('button', { name: /Entrar/ }).first().click()
    await pa.waitForURL(/\/aulas/, { timeout: 30_000 })
    await pantalla(pa, perfil, notas, 'alumno-sus-tareas')

    await pa.getByRole('button', { name: 'Empezar tarea' }).first().click()
    await expect(pa.getByText(/^1\/\d+$/)).toBeVisible({ timeout: 60_000 })
    await pantalla(pa, perfil, notas, 'alumno-cuestionario')
    for (let i = 0; i < 5; i++) {
      const hay = await pa.getByText(new RegExp(`^${i + 1}/\\d+$`)).isVisible().catch(() => false)
      if (!hay) break
      await responderUna(pa)
    }
    await expect(pa.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
    await pantalla(pa, perfil, notas, 'alumno-resultados')

    // /history: el alumno invitado puede no tener historial propio. Se anota lo que se ve.
    await pa.goto('/history')
    await pa.waitForLoadState('networkidle').catch(() => undefined)
    await pantalla(pa, perfil, notas, 'alumno-history')
    return { llegoAHistory: new URL(pa.url()).pathname === '/history' }
  } finally {
    await contexto.close()
  }
}

for (const { perfil, id, modalidad } of PASADAS) {
  test.describe(`AF7 · docente ${perfil}`, () => {
    test.skip(!id, `Falta AF7_${perfil.toUpperCase()}_ID (un docente ${perfil} recién creado en staging, sin materias)`)

    test(`recorrido del docente ${perfil}, en 390 y 1280`, async ({ page, browser }) => {
      test.setTimeout(600_000)
      const carpeta = `${DIR}/${perfil}`
      mkdirSync(carpeta, { recursive: true })
      // Las capturas de una corrida anterior no se mezclan con las de ésta.
      for (const archivo of readdirSync(carpeta)) if (/\.png$/.test(archivo)) rmSync(`${carpeta}/${archivo}`)
      const notas: Nota[] = []
      const extra: Record<string, unknown> = { sello }

      // ── Entrada ──────────────────────────────────────────────────────────
      if (modalidad === 'particular') {
        await page.goto('/profes?origen=meta&ref=AF7-prueba')
        await page.getByRole('link', { name: /Empezar gratis/ }).first().click()
        await page.waitForURL(/\/sign-in\?/)
      } else {
        await page.goto('/')
        await page.locator('[data-camino="curso"]').locator('..').getByRole('link').click()
        await page.waitForURL(/\/sign-in\?.*modalidad=curso/)
        await page.waitForTimeout(500) // la pantalla de ingreso guarda la modalidad elegida
      }
      await pantalla(page, perfil, notas, 'ingreso')
      await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente'))
      await entrarConId(page, id)
      await page.goto('/teacher')
      if (!/\/teacher/.test(page.url())) {
        const soyDocente = page.getByRole('button', { name: /Soy docente/ })
        if (await soyDocente.isVisible().catch(() => false)) await soyDocente.click()
        await page.waitForURL(/\/teacher/, { timeout: 60_000 })
      }
      await expect(page.getByText('Preparando tu cuenta')).toBeHidden({ timeout: 60_000 })

      // ── Arranque ─────────────────────────────────────────────────────────
      const arranque = page.locator('[data-arranque]').first()
      await expect(arranque).toBeVisible({ timeout: 60_000 })
      const plan = (await (await page.request.get('/api/teacher/plan')).json()) as { plan?: { modalidad?: string | null } }
      extra.modalidad = String(plan.plan?.modalidad)
      expect(extra.modalidad, 'la modalidad que quedó en la cuenta').toBe(modalidad)
      await pantalla(page, perfil, notas, 'arranque')

      // Una materia con temario fijo, por la API (sin IA ni archivo).
      const materia = await page.request.post('/api/teacher/programs', {
        data: {
          subjectName: `AF7 · ${perfil} ${sello}`,
          units: [{ id: 'u1', name: 'Unidad 1: Números', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }] }],
          pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
          nivel: 'Secundario',
          grado: '3er Año',
          createdFrom: 'manual',
        },
      })
      expect(materia.ok(), await materia.text()).toBe(true)

      // ── Mis alumnos y agregar alumno ─────────────────────────────────────
      await page.goto('/teacher?seccion=alumnos&vista=alumnos')
      await expect(page.getByRole('heading', { name: 'Mis alumnos' }).or(page.getByText('Mis alumnos').first()).first()).toBeVisible({ timeout: 60_000 })
      await pantalla(page, perfil, notas, 'mis-alumnos')

      await page.goto('/teacher?agregar=1')
      const dialogo = page.getByRole('dialog')
      await expect(dialogo).toBeVisible({ timeout: 60_000 })
      await pantalla(page, perfil, notas, 'agregar-alumno')
      await page.keyboard.press('Escape')
      await expect(dialogo).toBeHidden()

      // ── Mis grupos: el grupo nace al mandar la tarea; acá se mira la pestaña ──
      await page.goto('/teacher?vista=grupos')
      // AG2: ya no hay pestañas; la pantalla se llama «Mis grupos» (en el particular, «Tu link para alumnos»).
      const titulo = page.getByRole('heading', { level: 1, name: modalidad === 'particular' ? MIS_GRUPOS.tituloParticular : MIS_GRUPOS.titulo })
      await expect(titulo, 'el título de grupos según la modalidad').toBeVisible({ timeout: 60_000 })
      if (modalidad === 'curso') await expect(page.getByText(MIS_GRUPOS.tituloParticular)).toHaveCount(0)
      await pantalla(page, perfil, notas, 'mis-grupos-vacio')

      // ── Mis materias ─────────────────────────────────────────────────────
      await page.goto('/teacher?seccion=materias')
      await expect(page.getByText(`AF7 · ${perfil}`).first()).toBeVisible({ timeout: 60_000 })
      await pantalla(page, perfil, notas, 'mis-materias')

      // ── El armado del temario por dentro (sin generar ni subir) ──────────
      await page.getByRole('button', { name: /Crear materia/ }).first().click()
      // «Crear materia» abre el armado directo, por el plan oficial (los tres caminos están en el arranque).
      const wizard = page.getByRole('dialog', { name: WIZARD_TEMARIO.tituloCrear })
      await expect(wizard).toBeVisible({ timeout: 30_000 })
      await pantalla(page, perfil, notas, 'temario-paso-nivel')
      await wizard.getByRole('button', { name: /Nivel Secundario/ }).click()
      await wizard.getByRole('button', { name: /^(1er|2do|3er|4to) Año$/ }).first().click({ timeout: 15_000 }).catch(() => undefined)
      await wizard.getByRole('button', { name: WIZARD_TEMARIO.continuar }).click()
      await wizard.getByRole('textbox', { name: 'Nombre de la materia' }).fill(`AF7 recorrido ${perfil}`)
      await pantalla(page, perfil, notas, 'temario-paso-materia')
      await wizard.getByRole('button', { name: WIZARD_TEMARIO.continuar }).click()
      await expect(wizard.getByText(/Tu temario/)).toBeVisible({ timeout: 15_000 })
      await pantalla(page, perfil, notas, 'temario-paso-temario')
      // El paso 4 pide al menos una unidad: se escribe una a mano, sin guardar nada.
      await wizard.getByRole('button', { name: /Agregar temas personalizados/ }).click()
      await wizard.getByRole('button', { name: /Unidad nueva/ }).click()
      await wizard.getByPlaceholder('Nombre de la unidad').fill('Unidad de prueba')
      await wizard.getByPlaceholder('Escribí un tema propio').fill('Tema de prueba')
      await wizard.getByPlaceholder('Escribí un tema propio').press('Enter')
      await pantalla(page, perfil, notas, 'temario-con-una-unidad')
      await wizard.getByRole('button', { name: WIZARD_TEMARIO.continuar }).click()
      await expect(wizard.getByRole('textbox', { name: 'Tu metodología de enseñanza' })).toBeVisible({ timeout: 15_000 })
      await pantalla(page, perfil, notas, 'temario-paso-como-das')
      // Se cierra SIN crear la materia.
      await page.keyboard.press('Escape')
      await expect(wizard).toBeHidden()

      // ── Mandar una tarea (generación simulada) ───────────────────────────
      await simularGeneracion(page)
      await page.goto('/teacher?seccion=tareas&armar=1')
      await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
      await pantalla(page, perfil, notas, 'tareas-armar')
      await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
      await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill('5')
      await page.getByRole('button', { name: /^(Ejercicios|Examen práctico|Práctico:)/ }).first().click()
      await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
      await expect(page.getByText('Guardadas (1)')).toBeVisible({ timeout: 120_000 })
      await page.getByRole('button', { name: 'Revisá y aprobá' }).first().click()
      await expect(page.locator('[data-contador-revisadas]')).toHaveText('0 de 5 revisadas', { timeout: 30_000 })
      await pantalla(page, perfil, notas, 'tareas-revisa-y-aproba')
      await page.getByRole('button', { name: /Aprobar todas y mandar/ }).click()
      await page.getByRole('button', { name: /^(Aprobar las \d+ y mandar|Aprobar y mandar igual)$/ }).click()
      const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
      await expect(mandar).toBeVisible({ timeout: 30_000 })
      await pantalla(page, perfil, notas, 'tareas-mandar')
      await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
      await expect(page.getByText('La tarea ya está en el grupo.')).toBeVisible({ timeout: 60_000 })
      const link = await page.getByRole('dialog').getByRole('textbox').first().inputValue()
      const codigo = link.match(/\/aula\/([A-Z0-9]+)/)?.[1] ?? ''
      expect(codigo).toMatch(/^[A-Z0-9]{4,}$/)
      await pantalla(page, perfil, notas, 'tareas-mandada-con-el-link')
      await page.keyboard.press('Escape')

      // ── Mis grupos, ahora con el grupo y la tarea mandada ────────────────
      await page.goto('/teacher?vista=grupos')
      await expect(page.getByText(new RegExp(`Código ${codigo}`)).first().or(page.getByText(codigo).first())).toBeVisible({ timeout: 60_000 })
      await pantalla(page, perfil, notas, 'mis-grupos-con-la-tarea')

      // ── Un alumno la hace y mira /history ────────────────────────────────
      const alumno = await alumnoHaceLaTareaYMiraSuHistorial(browser, codigo, `AF7 Alumno ${perfil} ${sello}`, perfil, notas)
      extra.alumnoLlegoAHistory = alumno.llegoAHistory

      // ── Cierre: lo que se ve viejo, en una lista ─────────────────────────
      const viejas: string[] = []
      for (const n of notas) {
        for (const [ancho, s] of Object.entries(n.senales)) {
          const motivos = [
            s.sombras.cantidad && `${s.sombras.cantidad} con sombra`,
            s.degrades.cantidad && `${s.degrades.cantidad} con degradé`,
            s.rojos.cantidad && `${s.rojos.cantidad} rojizos`,
            s.clicablesSinTeclado.cantidad && `${s.clicablesSinTeclado.cantidad} clicables sin teclado`,
            s.roleButtonFalsos && `${s.roleButtonFalsos} role="button" falsos`,
            s.sinFocoVisible.sinIndicador.length && `${s.sinFocoVisible.sinIndicador.length} sin foco visible`,
            s.desbordeHorizontal && 'desborde horizontal',
          ].filter(Boolean)
          if (motivos.length) viejas.push(`${n.pantalla} (${ancho}): ${motivos.join(', ')}`)
        }
      }
      extra.sospechasDeLoViejo = viejas
      guardarNotas(perfil, notas, extra)
      console.log(JSON.stringify({ perfil, ...extra }, null, 1))
    })
  })
}

// ── /history de una alumna CON cuenta ─────────────────────────────────────
// El invitado entra por el link y no tiene historial (/history pide sesión): para ver la pantalla
// «Mi progreso» con datos se entra como la alumna del seed de staging, sin crear ni cambiar nada.
test.describe('AF7 · /history de una alumna con cuenta', () => {
  test('mi progreso, en 390 y 1280', async ({ page }) => {
    test.setTimeout(180_000)
    const carpeta = `${DIR}/alumna`
    mkdirSync(carpeta, { recursive: true })
    for (const archivo of readdirSync(carpeta)) if (/\.png$/.test(archivo)) rmSync(`${carpeta}/${archivo}`)
    const notas: Nota[] = []
    // Por id: /sign-in/dev lista sólo doce usuarios y los docentes sembrados por las corridas desplazan a Sofía.
    await entrarConId(page, 'stg-demo-sofia')
    await page.goto('/history')
    await expect(page.getByRole('heading', { name: 'Mi progreso' })).toBeVisible({ timeout: 60_000 })
    await page.waitForLoadState('networkidle').catch(() => undefined)
    await pantalla(page, 'alumna', notas, 'history-lo-que-hice')
    const intento = page.getByRole('button', { name: /^Ver las respuestas de/ }).first()
    if (await intento.isVisible().catch(() => false)) {
      await intento.click()
      await page.waitForTimeout(800)
      await pantalla(page, 'alumna', notas, 'history-un-intento-abierto')
    }
    guardarNotas('alumna', notas, { sello })
  })
})
