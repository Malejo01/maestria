import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * BL1 · Los pulgares abajo de una materia solo entran al prompt de quien es dueña de la materia o está en un
 * grupo de esa materia. Con la materia de otra persona (o si la consulta falla) se genera sin esa sección.
 */
const { consultas, respuesta } = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  respuesta: { filas: [] as unknown[], falla: false },
}))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    consultas.push({ texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores })
    if (respuesta.falla) throw new Error('base caída')
    return respuesta.filas
  },
}))

import { materiaVisibleParaElViewer } from '@/lib/valoraciones-server'

beforeEach(() => {
  consultas.length = 0
  respuesta.filas = []
  respuesta.falla = false
})

describe('materiaVisibleParaElViewer', () => {
  it('con la materia de otra persona, no', async () => {
    expect(await materiaVisibleParaElViewer('alumno-A', 77)).toBe(false)
    expect(consultas[0].valores).toContain('alumno-A')
    expect(consultas[0].valores).toContain(77)
  })

  it('pregunta por dueña o por pertenencia activa a un grupo de esa materia', async () => {
    respuesta.filas = [{ '?column?': 1 }]
    expect(await materiaVisibleParaElViewer('docente-A', 5)).toBe(true)
    const texto = consultas[0].texto
    expect(texto).toContain('p.user_id =')
    expect(texto).toContain('classroom_members')
    expect(texto).toContain("m.status = 'active'")
  })

  it('si la consulta falla, no (nunca se abre por error)', async () => {
    respuesta.falla = true
    expect(await materiaVisibleParaElViewer('docente-A', 5)).toBe(false)
  })
})

describe('generate-quiz', () => {
  it('no carga los pulgares abajo de una materia sin preguntar si es de quien pide', () => {
    const fuente = readFileSync(join(process.cwd(), 'app/api/generate-quiz/route.ts'), 'utf8')
    const antes = fuente.indexOf('preguntasAEvitar(params.teacherProgramId)')
    expect(antes).toBeGreaterThan(0)
    expect(fuente.slice(Math.max(0, antes - 220), antes)).toContain('materiaVisibleParaElViewer(viewer.id, params.teacherProgramId)')
  })
})
