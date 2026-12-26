import { expect, test, type Page } from '@playwright/test'
import { saltearPrimeraVez } from './az-ayudas'
import { contenido, DOCENTE, entrarComo, marca, responderUna, simularGeneracion, elegirYGenerar, guardarYSeguir } from './ayudas'
import { WIZARD_TEMARIO } from '../lib/textos'

/**
 * Recorridos 1 y 2, en serie porque el segundo usa lo que arma el primero:
 *   1. el docente crea una materia (del plan oficial), un grupo y una tarea
 *      (con la IA simulada) y la manda al grupo;
 *   2. un invitado entra por el código del grupo, con su nombre, ve "Tarea
 *      nueva" en su campanita (P3), hace la tarea y practica otra vez con
 *      preguntas nuevas (P4);
 *   3. el docente ve "Prácticas extra: 1" aparte, y la tarea con un intento.
 *
 * Deja en staging una materia, un grupo, una tarea y un invitado "E2E · …".
 */
test.describe.configure({ mode: 'serial' })

const sello = marca()
const MATERIA = `E2E · Geografía ${sello}`
const GRUPO = `E2E · Grupo ${sello}`
let codigo = ''
let invitadoId = ''

async function crearMateria(page: Page) {
  await page.goto('/teacher?seccion=materias')
  await page.getByRole('button', { name: 'Crear materia' }).click()
  const d = page.getByRole('dialog', { name: 'Crear materia' })
  await d.getByRole('button', { name: /Nivel Secundario/ }).click()
  await d.getByRole('button', { name: '2do Año' }).click()
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('button', { name: 'Geografía', exact: true }).click()
  await d.getByRole('textbox', { name: 'Nombre de la materia' }).fill(MATERIA)
  await d.getByRole('button', { name: 'Continuar' }).click()
  // AS4: antes de elegir temas, la pregunta del archivo.
  await d.getByRole('button', { name: 'No, elegir del plan oficial' }).click()
  await d.getByRole('button', { name: /Sumar toda la unidad: Dimensión Ambiental/ }).click()
  await expect(d.getByText(WIZARD_TEMARIO.tuTemario(1, 3), { exact: true })).toBeVisible()
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('textbox', { name: 'Tu metodología de enseñanza' }).fill('Prueba automática: clases con mapas y casos.')
  await d.getByRole('button', { name: 'Crear materia' }).click()
  await expect(d).toBeHidden()
  await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible()
}

async function crearGrupo(page: Page) {
  await page.goto('/teacher?vista=grupos')
  await page.getByRole('button', { name: /Crear (grupo|curso)/ }).first().click()
  const d = page.getByRole('dialog', { name: /Crear un (grupo|curso)/ })
  await d.getByRole('button', { name: MATERIA }).click()
  await d.getByRole('textbox', { name: /Nombre del (grupo|curso)/ }).fill(GRUPO)
  await d.getByRole('button', { name: /Crear (grupo|curso)/ }).click()
  // Al crearlo, lleva a la página del grupo (M3).
  await expect(page.getByRole('heading', { name: GRUPO, level: 1 })).toBeVisible()
  await expect(page.getByText(/^(Grupo|Curso) creado\. Copiá el link y mandáselo a tus alumnos\.$/).last()).toBeVisible()
}

async function crearYMandarTarea(page: Page) {
  await simularGeneracion(page)
  await page.goto('/teacher?seccion=materias')
  const tarjeta = page
    .locator('div')
    .filter({ has: page.getByText(MATERIA, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Crear tarea' }) })
    .last()
  await tarjeta.getByRole('button', { name: 'Crear tarea' }).click()
  await page.getByRole('button', { name: /Unidad 1: Dimensión Ambiental/ }).click()
  await page.getByRole('button', { name: /^Generar la tarea/ }).click()
  // 5 preguntas: el mínimo, para que el invitado termine rápido.
  await elegirYGenerar(page, 5)
  await guardarYSeguir(page, 'Mandar la tarea')

  const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await expect(mandar.getByText(/5 preguntas/)).toBeVisible()
  const elegirGrupo = mandar.getByRole('button', { name: new RegExp(GRUPO) })
  await expect(elegirGrupo.or(mandar.getByRole('button', { name: 'Mandar la tarea' })).first()).toBeVisible({ timeout: 15_000 })
  if (await elegirGrupo.isVisible()) await elegirGrupo.click()
  await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
  await expect(page.getByText(/La tarea ya está en el (grupo|curso)\./)).toBeVisible()
  const link = await page.getByRole('dialog').getByText(/\/aula\/[A-Z0-9]+/).first().textContent()
  codigo = link?.match(/\/aula\/([A-Z0-9]+)/)?.[1] ?? ''
  expect(codigo, 'el link del grupo').toMatch(/^[A-Z0-9]{4,}$/)
}

test('1 · el docente crea materia, grupo y tarea, y la manda', async ({ page }) => {
  await entrarComo(page, DOCENTE)
  await crearMateria(page)
  await crearGrupo(page)
  await crearYMandarTarea(page)
})

test('2 · un invitado entra por código y hace la tarea', async ({ browser }) => {
  test.skip(!codigo, 'Sin el grupo del recorrido 1')
  const contexto = await browser.newContext()
  const page = await contexto.newPage()
  await page.goto(`/aula/${codigo}`)
  await page.getByRole('textbox').first().fill(`E2E · Invitado ${sello}`)
  await page.getByRole('button', { name: /Entrar/ }).first().click()
  await page.waitForURL(/\/aulas/)
  // AZ1: la primera vez del alumno es un recorrido modal (el resto de la página queda aria-hidden): se saltea.
  await saltearPrimeraVez(page)
  invitadoId = ((await (await page.request.get('/api/student/viewer')).json()) as { id: string }).id

  // P3: la campanita del invitado avisa la tarea que le mandó el docente, y
  // el aviso lleva a esa tarea.
  await page.getByRole('button', { name: /^Avisos/ }).click()
  const aviso = page.locator('[data-aviso="tareaNueva"]').filter({ hasText: GRUPO }) // fuera de #contenido: la campanita del encabezado (popover de avisos)
  await expect(aviso).toContainText('Tarea nueva')
  await aviso.getByRole('link').click()
  await expect(page).toHaveURL(/\/aulas\?tarea=\d+$/)
  await expect(contenido(page).locator('[data-destacada]')).toContainText(MATERIA)

  const tarjeta = page.getByRole('listitem').filter({ hasText: MATERIA }).first()
  await tarjeta.getByRole('button', { name: 'Empezar tarea' }).click()
  for (let i = 1; i <= 5; i++) {
    await expect(page.getByText(new RegExp(`^${i}/5$`))).toBeVisible()
    await responderUna(page)
  }
  // Esperar a que el resultado llegue al servidor antes de irse (si no, la
  // lista se lee antes de que termine el guardado).
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible()

  // P4: otra práctica igual, con preguntas nuevas (IA simulada). No cuenta
  // como intento de la tarea.
  await simularGeneracion(page)
  await page.getByRole('button', { name: 'Practicar otra vez con preguntas nuevas' }).click()
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByText(new RegExp(`^${i}/3$`))).toBeVisible()
    await responderUna(page)
  }
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible()
  // Y la práctica extra deja la siguiente a mano, con lo que queda del día.
  await expect(page.getByText(/Te quedan 2 de esta tarea por hoy/)).toBeVisible()
  // El resultado se guardó: la tarjeta cuenta el intento.
  await page.goto('/aulas')
  await expect(page.getByRole('listitem').filter({ hasText: MATERIA }).first()).toContainText(/Te quedan|Usaste|Tu mejor nota|Hacer otro intento/)
  await contexto.close()
})

test('3 · el docente ve la práctica extra aparte, sin cambiar la tarea', async ({ page }) => {
  test.skip(!invitadoId, 'No hubo invitado')
  await entrarComo(page, DOCENTE)
  await page.goto('/teacher?vista=grupos')
  await page.getByRole('link', { name: new RegExp(GRUPO) }).first().click()
  await expect(page.getByRole('heading', { name: GRUPO, level: 1 })).toBeVisible()
  const fila = page.getByRole('row').filter({ hasText: `E2E · Invitado ${sello}` })
  await expect(fila).toContainText('Prácticas extra: 1')
  // La tarea sigue con un solo intento: la práctica extra no cuenta.
  await expect(fila.getByRole('cell').first()).toHaveText('1')
})

/**
 * Limpieza: el invitado sale del grupo, para que las corridas no llenen el
 * tope de alumnos del plan de prueba de Irina (10). Sus respuestas quedan.
 */
test('limpieza · el docente quita al invitado', async ({ page }) => {
  test.skip(!invitadoId, 'No hubo invitado')
  await entrarComo(page, DOCENTE)
  const res = await page.request.delete(`/api/teacher/alumnos/${encodeURIComponent(invitadoId)}`)
  expect(res.status()).toBe(200)
  invitadoId = '' // ya se quitó: el afterAll no lo vuelve a buscar
})

/**
 * LS12 · La red de seguridad de la limpieza: corre SIEMPRE, también si un caso anterior falló (el caso 4 no corre si
 * falla el 2 o el 3, y cada invitado que queda ocupa un lugar del cupo de Irina). Borra sólo al invitado de ESTA corrida:
 * por el id que guardó el caso 2 o, si el caso falló antes de guardarlo, por su nombre, que lleva el sello de la corrida
 * (`E2E · Invitado ${sello}`). Si ya no está (lo quitó el caso 4), no hace nada.
 */
test.afterAll(async ({ browser }) => {
  const contexto = await browser.newContext()
  try {
    const page = await contexto.newPage()
    await entrarComo(page, DOCENTE)
    let id = invitadoId
    if (!id) {
      const lista = await page.request.get('/api/teacher/alumnos')
      if (lista.ok()) {
        const { alumnos } = (await lista.json()) as { alumnos?: { userId: string; nombre: string }[] }
        id = alumnos?.find((a) => a.nombre === `E2E · Invitado ${sello}`)?.userId ?? ''
      }
    }
    if (id) await page.request.delete(`/api/teacher/alumnos/${encodeURIComponent(id)}`)
  } finally {
    await contexto.close()
  }
})
