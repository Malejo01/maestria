import { expect, test } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { alumnaConCuenta, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * LS109 · La tarea vencida del alumno, a 390 y a 1280 px, con datos que el spec crea y borra.
 *
 * Un docente, un grupo con una tarea de 20 preguntas y una alumna con cuenta del grupo (todo ficticio, prefijo «E2E AZ», de
 * `az-ayudas.ts`). A la tarea se le pone `due_at` en el pasado. En `/aulas` la tarjeta dice «Se cerró el …» y NO ofrece
 * empezar: ni botón, ni uno apagado (LS47). Además el servidor no la abre: pedirla por la API falla.
 *
 * El otro estado que pedía LS109, «Ver intentos anteriores» en `/history`, ya lo cubre entero `ls58-historial.spec.ts`
 * (45 intentos: 20 + 20 + 5, el botón aparece, trae la página siguiente y desaparece), así que no se repite acá.
 *
 * Sin IA: cero llamadas.
 *
 *   npx playwright test e2e/ls109-vencida-e-intentos.spec.ts      (con `npm run dev:staging`)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

test('LS109 · la tarea vencida dice «Se cerró el…» y no deja empezar, a 390 y a 1280 px', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlDeStaging()
  const sufijo = `${Date.now().toString(36)}v`
  const contextos: Awaited<ReturnType<typeof browser.newContext>>[] = []
  // Los ids se fijan ANTES de crear: si un paso falla a mitad, `limpiar` igual borra lo que ya se creó.
  const docenteId = `stg-az-docente-${sufijo}`
  const alumnaId = `stg-az-alumna-${'Lucía'.toLowerCase().replace(/\W+/g, '')}-${sufijo}`

  try {
    const grupo = await crearGrupoConTarea(browser, sql, sufijo)
    contextos.push(grupo.docente)
    const alumna = await alumnaConCuenta(browser, sql, sufijo, 'Lucía', grupo.codigo)
    contextos.push(alumna.contexto)
    expect(grupo.docenteId).toBe(docenteId)
    expect(alumna.id).toBe(alumnaId)

    const [asignacion] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${grupo.grupoId} LIMIT 1`) as { id: number }[]
    await sql`UPDATE classroom_assignments SET due_at = NOW() - INTERVAL '2 days' WHERE id = ${asignacion.id}`

    const page = await alumna.contexto.newPage()
    for (const ancho of [390, 1280]) {
      await page.setViewportSize({ width: ancho, height: 844 })
      await page.goto('/aulas')
      await saltearPrimeraVez(page)
      const tarjeta = page.getByRole('listitem').filter({ hasText: grupo.materia }).filter({ hasText: /Se cerró el/ }).first()
      await expect(tarjeta, `a ${ancho} px no aparece «Se cerró el…»`).toBeVisible({ timeout: 30_000 })
      // No deja empezar: ni «Empezar tarea», ni «Volver a hacer», ni un botón apagado.
      await expect(tarjeta.getByRole('button')).toHaveCount(0)
      await expect(tarjeta.getByText(/Te queda/)).toHaveCount(0)
      // Entra en la tarjeta sin cortarse a los costados.
      const caja = (await tarjeta.boundingBox())!
      expect(caja.x).toBeGreaterThanOrEqual(0)
      expect(caja.x + caja.width).toBeLessThanOrEqual(ancho)
      await tarjeta.scrollIntoViewIfNeeded()
      await page.screenshot({ path: carpetaDeCapturas(`ls109/vencida-${ancho}.png`) })
    }

    // El servidor tampoco la abre.
    const abierta = await alumna.contexto.request.get(`/api/student/assignments/${asignacion.id}`)
    expect(abierta.ok(), 'el servidor abrió una tarea que ya se cerró').toBe(false)
  } finally {
    await limpiar(sql, docenteId, [alumnaId], contextos)
  }
})
