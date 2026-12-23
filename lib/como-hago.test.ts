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
      // AT6a: «Mi cuenta» arma sus renglones con una lista (`recorrido: 'cuenta-avisos'`) y los pasa a `data-recorrido`.
      const literal = CODIGO.includes(`data-recorrido="${a.objetivo}"`) || CODIGO.includes(`recorrido: '${a.objetivo}'`)
      const pestana = a.objetivo.startsWith('tareas-') && CODIGO.includes('data-recorrido={`tareas-${p}`}')
      expect(literal || pestana, `${a.id} → ${a.objetivo}`).toBe(true)
    }
  })

  it('las rutas son internas y todas tienen texto y sinónimos', () => {
    for (const a of ACCIONES) {
      expect(a.ruta).toMatch(/^\/(teacher|cuenta)/)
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

describe('botón visible y paso previo (AN5b)', () => {
  it('cada acción dice cómo se ve su botón y su previa existe en el índice (sin ciclos)', () => {
    for (const a of ACCIONES) {
      expect(a.boton.length, a.id).toBeGreaterThan(2)
      if (a.previa) {
        const previa = accionPorId(a.previa.id)
        expect(previa, `${a.id} → ${a.previa.id}`).not.toBeNull()
        expect(previa?.previa?.id).not.toBe(a.id)
        expect(a.previa.aviso.length).toBeGreaterThan(15)
      }
    }
  })

  it('«mandar tarea» sin tareas: el paso avisa y ofrece armar una', () => {
    const paso = pasoDeLaAccion(accionPorId('mandar-tarea')!)
    expect(paso.sinObjetivo?.texto).toBe('Todavía no tenés tareas guardadas: primero armá una.')
    expect(paso.sinObjetivo?.accion?.paso).toMatchObject({ objetivo: 'tareas-armar' })
    // El paso previo no encadena otro aviso.
    expect(paso.sinObjetivo?.accion?.paso.sinObjetivo).toBeUndefined()
  })

  it('una acción sin previa no trae aviso', () => {
    expect(pasoDeLaAccion(accionPorId('armar-tarea')!).sinObjetivo).toBeUndefined()
  })

  it('el índice para la IA incluye el botón', () => {
    expect(indiceEnTexto(ACCIONES, [])).toContain('botón: «Mandar a mi grupo»')
  })
})

describe('EQB27.2b · «crear grupo» sirve para las dos modalidades', () => {
  it('nombra los dos botones y el paso no le habla solo de «grupo» a la de curso', () => {
    const a = accionPorId('crear-grupo')!
    expect(a.boton).toContain('«Crear grupo»')
    expect(a.boton).toContain('«Crear curso»')
    expect(a.texto).not.toMatch(/grupo/i)
    expect(a.previa?.aviso).toMatch(/grupo o curso/i)
  })
})
