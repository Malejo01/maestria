import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { demoEnCurso, ofreceLaDemoEnHoy, PASO_CON_TU_MATERIA, pasosDeLaDemo } from '@/lib/demo-pasos'
import { DEMO } from '@/lib/textos'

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

  it('son 8 pasos con texto, y el último es «Ahora con tu materia»', () => {
    expect(pasos).toHaveLength(8)
    for (const p of pasos) expect(p.texto.length).toBeGreaterThan(20)
    expect(pasos.at(-1)).toMatchObject(PASO_CON_TU_MATERIA)
  })

  it('las rutas con id salen del grupo de ejemplo que llega', () => {
    const conId = pasos.filter((p) => p.ruta.startsWith('/teacher/grupos/'))
    expect(conId.length).toBe(4)
    for (const p of conId) expect(p.ruta).toContain('/teacher/grupos/42')
  })

  it('sin grupo se omiten los pasos que lo necesitan', () => {
    const sin = pasosDeLaDemo(null)
    expect(sin.some((p) => p.ruta.includes('/grupos/'))).toBe(false)
    expect(sin.at(-1)).toMatchObject(PASO_CON_TU_MATERIA)
  })

  it('«generar» no dispara nada: sólo ilumina la pestaña Armar, y ya no dice «para no gastar nada»', () => {
    const g = pasos.find((p) => p.texto === DEMO.pasos.generar)
    expect(g?.objetivo).toBe('tareas-armar')
    for (const p of pasos) expect(p.texto).not.toMatch(/gastar/i)
  })

  it('AT4 · después de «Ver quién la hizo» hay un paso con la fila de preguntas de cada alumno', () => {
    const i = pasos.findIndex((p) => p.objetivo === 'grupo-quienes')
    expect(pasos[i].tocarAlSeguir).toBe(true)
    expect(pasos[i + 1].objetivo).toBe('grupo-preguntas')
    expect(pasos[i + 1].ruta).toBe(pasos[i].ruta)
    expect(pasos[i + 2].objetivo).toBe('grupo-ficha')
  })

  it('AT4 · la demo está en curso hasta llegar al último paso; después, y con otro recorrido, no', () => {
    expect(demoEnCurso(null)).toBe(false)
    expect(demoEnCurso({ pasos, indice: 0 })).toBe(true)
    expect(demoEnCurso({ pasos, indice: pasos.length - 2 })).toBe(true)
    expect(demoEnCurso({ pasos, indice: pasos.length - 1 })).toBe(false)
    expect(demoEnCurso({ pasos: [PASO_CON_TU_MATERIA], indice: 0 })).toBe(false)
    expect(demoEnCurso({ pasos: [{ ruta: '/teacher', objetivo: 'alumno', texto: 'Tocá acá.' }], indice: 0 })).toBe(false)
  })
})

describe('AU6c · ofreceLaDemoEnHoy', () => {
  it('con 3 primeros pasos hechos ya no se ofrece; antes, sí', () => {
    expect(ofreceLaDemoEnHoy(undefined)).toBe(true)
    expect(ofreceLaDemoEnHoy(null)).toBe(true)
    expect(ofreceLaDemoEnHoy(2)).toBe(true)
    expect(ofreceLaDemoEnHoy(3)).toBe(false)
    expect(ofreceLaDemoEnHoy(4)).toBe(false)
  })
})
