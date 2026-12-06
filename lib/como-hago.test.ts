import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACCIONES, accionPorId, articulosDeAyuda, indiceEnTexto, pasoDeLaAccion } from '@/lib/como-hago'
import { GUIAS, type GuiaLeida } from '@/lib/ayuda'

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) fuentes(p, salida)
    else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) salida.push(readFileSync(p, 'utf8'))
  }
  return salida
}
const CODIGO = [...fuentes(join(process.cwd(), 'components')), ...fuentes(join(process.cwd(), 'app'))].join('\n')

describe('índice de acciones (AN5)', () => {
  it('los id no se repiten', () => {
    expect(new Set(ACCIONES.map((a) => a.id)).size).toBe(ACCIONES.length)
  })

  it('cada acción apunta a un data-recorrido que existe en el código', () => {
    for (const a of ACCIONES) {
      const literal = CODIGO.includes(`data-recorrido="${a.objetivo}"`)
      const pestana = a.objetivo.startsWith('tareas-') && CODIGO.includes('data-recorrido={`tareas-${p}`}')
      expect(literal || pestana, `${a.id} → ${a.objetivo}`).toBe(true)
    }
  })

  it('las rutas son internas y todas tienen texto y sinónimos', () => {
    for (const a of ACCIONES) {
      expect(a.ruta).toMatch(/^\/teacher/)
      expect(a.texto.length).toBeGreaterThan(10)
      expect(a.sinonimos.length).toBeGreaterThan(2)
    }
  })

  it('accionPorId sólo conoce lo del índice', () => {
    expect(accionPorId('mandar-tarea')?.objetivo).toBe('asignar')
    expect(accionPorId('inventada')).toBeNull()
    expect(accionPorId(null)).toBeNull()
  })

  it('el paso del recorrido trae ruta, objetivo y texto', () => {
    expect(pasoDeLaAccion(ACCIONES[0])).toEqual({ ruta: ACCIONES[0].ruta, objetivo: ACCIONES[0].objetivo, texto: ACCIONES[0].texto })
  })

  it('el índice en texto lista acciones y artículos; descarta guías fuera de GUIAS', () => {
    const guia = (slug: string): GuiaLeida => ({ slug: slug as never, titulo: `T ${slug}`, resumen: 'r', orden: 1, accion: null, accionTexto: null, partes: [] })
    const arts = articulosDeAyuda([guia(GUIAS[0]), guia('rara')])
    expect(arts.map((a) => a.slug)).toEqual([GUIAS[0]])
    const t = indiceEnTexto(ACCIONES, arts)
    expect(t).toContain('mandar-tarea:')
    expect(t).toContain(`${GUIAS[0]}:`)
  })
})
