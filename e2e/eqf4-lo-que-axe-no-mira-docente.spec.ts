/**
 * EQF4 · Las pantallas de la docente con lo que WCAG 2.2 AA pide y axe no mira (`aa-ayudas.ts`): 320 px, texto espaciado, foco tapado y
 * tamaño de lo que se toca. Con un curso, una tarea hecha a medias y una alumna. Junta los problemas y falla al final.
 *
 * Datos «E2E AZ», creados y borrados acá. Sin IA.
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqf4-lo-que-axe-no-mira-docente.spec.ts
 */
import { expect, test, type BrowserContext } from '@playwright/test'
import { loQueAxeNoMira } from './aa-ayudas'
import { contenido, sqlDeStaging } from './ayudas'
import { alumnaConCuenta, BASE, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, type Grupo } from './az-ayudas'

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}eqf4`
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo
let alumnaId = ''
let quizId = 0
const ids: string[] = []
const contextos: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)
  const alumna = await alumnaConCuenta(browser, sql, SUFIJO, 'Lucía', grupo.codigo)
  alumnaId = alumna.id
  ids.push(alumna.id)
  contextos.push(alumna.contexto)
  quizId = ((await sql`SELECT teacher_quiz_id AS id FROM classroom_assignments WHERE classroom_id = ${grupo.grupoId}`) as { id: number }[])[0].id
})
test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, contextos)
})

const PARTES: [string, () => string[]][] = [
  ['de todos los días', () => ['/teacher', '/teacher?seccion=grupos', '/teacher?seccion=materias', '/teacher?seccion=tareas', '/teacher?seccion=alumnos&vista=alumnos', '/teacher/correcciones']],
  ['de un curso y una tarea', () => [`/teacher/grupos/${grupo.grupoId}`, `/teacher/alumnos/${alumnaId}`, `/teacher/tareas/${quizId}/revisar`, '/teacher/banco', '/teacher/calendario', '/teacher/importar', '/cuenta']],
]
for (const [nombre, rutas] of PARTES) {
  test(`las pantallas ${nombre}`, async () => {
    test.setTimeout(420_000)
    const problemas: string[] = []
    const page = await grupo.docente.newPage()
    for (const [i, ruta] of rutas().entries()) {
      await page.goto(ruta)
      if (i === 0) await saltearPrimeraVez(page)
      await expect(contenido(page).getByRole('heading').first(), ruta).toBeVisible({ timeout: 60_000 })
      problemas.push(...(await loQueAxeNoMira(page, ruta.replace(/\d{2,}|stg-[\w-]+/g, 'N'))))
    }
    await page.close()
    expect(problemas).toEqual([])
  })
}
