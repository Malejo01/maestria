import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** EQB39.3 · Sin plan, «Imprimir informe» no puede ser una pantalla sin salida. */
describe('imprimir el informe sin plan', () => {
  const pagina = readFileSync(join(process.cwd(), 'app/(focus)/teacher/grupos/[id]/imprimir/page.tsx'), 'utf8')
  const sinPlan = pagina.slice(pagina.indexOf('!plan.permiteImprimirYMoodle'), pagina.indexOf('const materia'))

  it('tiene título y el mismo «Volver» de la hoja con plan', () => {
    expect(sinPlan).toContain('<h1')
    expect(sinPlan).toContain('href={`/teacher/grupos/${grupo.id}`}')
    expect(sinPlan).toContain('volverParticular')
  })
})
