import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PASO_CON_TU_MATERIA, pasosDeLaDemo } from '@/lib/demo-pasos'

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) fuentes(p, salida)
    else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) salida.push(readFileSync(p, 'utf8'))
  }
  return salida
}
const CODIGO = [...fuentes(join(process.cwd(), 'components')), ...fuentes(join(process.cwd(), 'app'))].join('\n')

describe('pasos de la demo (AN2)', () => {
  const pasos = pasosDeLaDemo(42)

  it('cada objetivo existe como data-recorrido en el código', () => {
    for (const p of pasos) {
      const literal = CODIGO.includes(`data-recorrido="${p.objetivo}"`) || new RegExp(`data-recorrido=\{[^}]*'${p.objetivo}'`).test(CODIGO)
      const plantilla =
        (p.objetivo.startsWith('tareas-') && CODIGO.includes('data-recorrido={`tareas-${p}`}')) ||
        (p.objetivo.startsWith('grupo-') && CODIGO.includes('data-recorrido={`grupo-${p}`}'))
      expect(literal || plantilla, p.objetivo).toBe(true)
    }
  })

  it('son 7 pasos con texto, y el último es «Ahora con tu materia»', () => {
    expect(pasos).toHaveLength(7)
    for (const p of pasos) expect(p.texto.length).toBeGreaterThan(20)
    expect(pasos.at(-1)).toEqual(PASO_CON_TU_MATERIA)
  })

  it('las rutas con id salen del grupo de ejemplo que llega', () => {
    const conId = pasos.filter((p) => p.ruta.startsWith('/teacher/grupos/'))
    expect(conId.length).toBe(3)
    for (const p of conId) expect(p.ruta).toContain('/teacher/grupos/42')
  })

  it('sin grupo se omiten los pasos que lo necesitan', () => {
    const sin = pasosDeLaDemo(null)
    expect(sin.some((p) => p.ruta.includes('/grupos/'))).toBe(false)
    expect(sin.at(-1)).toEqual(PASO_CON_TU_MATERIA)
  })

  it('«generar» no dispara nada: sólo ilumina la pestaña Armar', () => {
    const g = pasos.find((p) => p.texto.includes('no lo hacemos'))
    expect(g?.objetivo).toBe('tareas-armar')
  })
})
