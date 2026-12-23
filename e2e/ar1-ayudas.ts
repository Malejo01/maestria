import { mkdirSync } from 'node:fs'
import { expect, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, IA_REAL, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * AR1 · Ayudas de los tres recorridos de punta a punta (Mónica, Laura, Martín).
 * Datos ficticios con el prefijo «E2E AR1», un docente nuevo por spec y limpieza al final.
 * La IA va simulada en el navegador: ninguna de estas ayudas llama a un modelo.
 */
export const PREFIJO = 'E2E AR1'
export const DIR_VIDEOS = process.env.E2E_VIDEOS ?? carpetaDeCapturas('ar1')

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

export interface OpcionesDocente {
  /** Un id único por corrida: `stg-ar1-<persona>-<sufijo>`. */
  id: string
  nombre: string
  modalidad: 'particular' | 'curso'
  /**
   * Plan pago vigente por 90 días, como `seed-staging-docente-nuevo.ts --plan-pago`. `nivelPlan` es el
   * `plan_nivel` (3 = 15 alumnos, como el seed; 5 = tope de 150: hace falta para importar 30).
   */
  planPago?: boolean
  nivelPlan?: 3 | 4 | 5
}

/** Un docente ya registrado (rol y modalidad elegidos): como el que dejó el seed, pero sin pasar por el registro. */
export async function crearDocente(sql: Sql, o: OpcionesDocente) {
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${o.id}, ${`${o.id}@staging.invalid`}, ${o.nombre}, 'DOCENTE', true, ${o.modalidad}, NOW(), NOW())
  `
  if (o.planPago) await sql`UPDATE users SET plan_nivel = ${o.nivelPlan ?? 3}, plan_vence_el = NOW() + INTERVAL '90 days' WHERE id = ${o.id}`
}

/** Borra todo lo que creó el recorrido: materias (y con ellas grupos, tareas, diagnósticos), invitados y el docente. */
export async function borrarTodo(sql: Sql, docenteId: string, invitadosIds: string[] = []) {
  // Los alumnos invitados que entraron a sus grupos (usuarios `is_guest`): antes de borrar los grupos.
  await sql`
    DELETE FROM users WHERE is_guest = true AND id IN (
      SELECT m.user_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id WHERE c.teacher_id = ${docenteId}
    )
  `.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${docenteId}`.catch(() => {})
  for (const id of invitadosIds) await sql`DELETE FROM users WHERE id = ${id}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${docenteId}`.catch(() => {})
}

/** Entra como el docente y deja que el aviso de «Empezar los 30 días» (si aparece) se cierre solo. */
export async function entrarDocente(page: Page, id: string) {
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
    await boton.click()
  })
  await page.goto('/')
  await entrarConId(page, id)
  await page.goto('/teacher')
  await expect(page).toHaveURL(/\/teacher/, { timeout: 60_000 })
}

/**
 * La generación simulada por el camino del stream: con `Accept: application/x-ndjson`
 * líneas inicio → pregunta × N → fin; sin él, `{ questions }` como siempre.
 */
export async function simularGeneracionConStream(page: Page) {
  // BP1: con BP_IA_REAL=1 la generación va a la IA de verdad.
  if (IA_REAL) return
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { questionCount?: number } | null
    const cantidad = Number(pedido?.questionCount) || 5
    const preguntas = preguntasSimuladas(cantidad)
    const acepta = (ruta.request().headers()['accept'] ?? '').toLowerCase()
    if (acepta.includes('application/x-ndjson')) {
      const lineas = [
        { tipo: 'inicio', total: cantidad },
        ...preguntas.map((pregunta, indice) => ({ tipo: 'pregunta', id: `q-e2e-${indice + 1}`, indice, pregunta: { ...pregunta, id: `q-e2e-${indice + 1}` } })),
        { tipo: 'fin', recibidas: cantidad, faltan: 0 },
      ]
      await ruta.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lineas.map((l) => `${JSON.stringify(l)}\n`).join('') })
      return
    }
    await ruta.fulfill({ json: { questions: preguntas } })
  })
}

/**
 * Cierra la página (así el video se termina de escribir) y lo copia a
 * `docs/capturas/ar1/<persona>.webm`. Va en un `afterEach`.
 */
export async function guardarVideo(page: Page, persona: string) {
  mkdirSync(DIR_VIDEOS, { recursive: true })
  const video = page.video()
  await page.close()
  if (video) await video.saveAs(`${DIR_VIDEOS}/${persona}.webm`).catch(() => {})
}

/** El id de usuario del invitado que está en esa página (para borrarlo al final). */
export async function idDelInvitado(page: Page): Promise<string> {
  return ((await (await page.request.get('/api/student/viewer')).json()) as { id: string }).id
}

/** AZ1 · El alumno ve los tres pasos de la primera vez salvo que ya los haya visto: estos recorridos no los prueban (lo hace az-primera-vez), así que los dan por vistos. */
export async function sinPrimeraVez(contexto: BrowserContext) {
  await contexto.addInitScript(() => {
    const original = Storage.prototype.getItem
    Storage.prototype.getItem = function (clave: string) {
      return clave.startsWith('maestria-primera-vez:') ? '1' : original.call(this, clave)
    }
  })
}
