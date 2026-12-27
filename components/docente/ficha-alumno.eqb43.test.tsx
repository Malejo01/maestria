import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { FichaAlumno } from './ficha-alumno'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
// El mensaje vive en un diálogo cerrado: se deja a la vista para probarlo.
vi.mock('./contar-como-le-fue', () => ({
  ContarComoLeFue: ({ etiqueta, mensaje }: { etiqueta: string; mensaje: string }) => <button data-mensaje={mensaje}>{etiqueta}</button>,
}))

const ficha = (temas: unknown[]) =>
  ({
    ficha: {
      userId: 'alu-1', nombre: 'Lucas Pérez', contexto: '', sinCuenta: false, materias: [{ id: 31, nombre: 'Física' }],
      ultimaVez: '2026-12-07T10:00:00.000Z', temas, errores: [], grupoParaMarcar: 3, tareaPendiente: null,
      intentos: [{ tarea: 'Tarea 1', materia: 'Física', temas: ['Fracciones'], correctas: 9, calificadas: 10, completadoEl: '2026-12-06T10:00:00.000Z', deTarea: true, diagnostico: false, asignacionId: 1, tareaId: 1 }],
      poblaciones: { tareas: { cantidad: 1, entregadas: 1, nota: 9 }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
      temaQueMejoro: null,
    },
    hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z', mandar: { disponible: true, permitido: true, grupos: [{ classroomId: 3, nombre: '3.º A', materiaId: 31, materia: 'Física' }], tareas: [] },
  }) as unknown as FichaInicial

const mensaje = (html: string) => (html.match(/data-mensaje="([^"]*)"/)?.[1] ?? '').replace(/&#x27;|&quot;/g, '')

describe('EQB4.3 · «Contarle cómo le fue» en la ficha', () => {
  it('el botón se llama «Contarle cómo le fue»', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={ficha([])} />)
    expect(html).toContain('>Contarle cómo le fue<')
    expect(html).not.toContain('Escribirle un mensaje')
  })

  it('«Flojo» en un tema: el mensaje lo nombra y no dice «seguí así»', () => {
    const m = mensaje(renderToString(<FichaAlumno userId="alu-1" inicial={ficha([{ tema: 'Triángulos', correctas: 2, calificadas: 5, estado: 'flojo' }])} />))
    expect(m).toContain('Para reforzar: Triángulos.')
    expect(m).not.toContain('seguí así')
  })

  it('«Empieza flojo» (0 de 2): también se nombra', () => {
    const m = mensaje(renderToString(<FichaAlumno userId="alu-1" inicial={ficha([{ tema: 'Ángulos', correctas: 0, calificadas: 2, estado: 'sin_datos' }])} />))
    expect(m).toContain('Para reforzar: Ángulos.')
    expect(m).not.toContain('seguí así')
  })

  it('sin temas flojos sigue con «seguí así»', () => {
    expect(mensaje(renderToString(<FichaAlumno userId="alu-1" inicial={ficha([])} />))).toContain('seguí así')
  })
})

describe('EQB36.1b · un intento sin nada calificado en la planilla de la ficha', () => {
  it('dice «Falta corregir», no «0 de 0»', () => {
    const inicial = ficha([])
    Object.assign(inicial.ficha.intentos[0], { correctas: 0, calificadas: 0, sinCalificar: 3 })
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={inicial} />)
    expect(html).toContain('Falta corregir')
    expect(html).not.toContain('0 de 0')
  })
})

describe('EQB37.1 · quien entregó y espera corrección', () => {
  const pendiente = () => {
    const inicial = ficha([])
    Object.assign(inicial.ficha.intentos[0], { correctas: 0, calificadas: 0, sinCalificar: 3 })
    Object.assign(inicial.ficha.poblaciones!.tareas, { intentos: 1, nota: null })
    return renderToString(<FichaAlumno userId="alu-1" inicial={inicial} />)
  }

  it('la tarjeta «Tareas» dice «Falta corregir», no «Todavía sin tareas hechas»', () => {
    const tarjeta = pendiente().split('id="ficha-tareas"')[1].split('</section>')[0]
    expect(tarjeta).toContain('Falta corregir')
    expect(tarjeta).not.toContain('Todavía sin tareas hechas')
  })

  it('sin intentos sigue diciendo «Todavía sin tareas hechas»', () => {
    const inicial = ficha([])
    Object.assign(inicial.ficha.poblaciones!.tareas, { intentos: 0, nota: null })
    expect(renderToString(<FichaAlumno userId="alu-1" inicial={inicial} />)).toContain('Todavía sin tareas hechas')
  })

  it('en la planilla, «Falta corregir» lleva a las respuestas de esa tarea', () => {
    expect(pendiente()).toMatch(/<a [^>]*aria-label="Falta corregir: ir a las respuestas de Tarea 1"[^>]*href="\/teacher\/correcciones\?alumno=alu-1&amp;tarea=1"/)
  })
})

describe('EQB38.1 · «Falta corregir» de «Lo que hizo» entra a 390', () => {
  it('la celda del resultado solo deja de partir líneas desde sm', () => {
    const inicial = ficha([])
    Object.assign(inicial.ficha.intentos[0], { calificadas: 0, correctas: 0, sinCalificar: 1 })
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={inicial} />)
    const celda = html.split('<td').find((t) => t.includes('Falta corregir'))!
    const clases = celda.match(/class="([^"]*)"/)![1].split(' ')
    expect(clases).toEqual(expect.arrayContaining(['pr-1', 'sm:whitespace-nowrap']))
    expect(clases).not.toContain('whitespace-nowrap')
  })
})

describe('EQB40.1 · la nota parcial en la ficha', () => {
  const parcial = () => {
    const inicial = ficha([])
    Object.assign(inicial.ficha.intentos[0], { correctas: 3, calificadas: 3, sinCalificar: 2 })
    Object.assign(inicial.ficha.poblaciones!.tareas, { nota: 10, porCorregir: 2 })
    return renderToString(<FichaAlumno userId="alu-1" inicial={inicial} />)
  }
  it('la nota de tareas dice lo que falta', () => {
    expect(parcial()).toContain('faltan 2 por corregir')
  })
  it('«Contarle cómo le fue» no manda el número', () => {
    expect(mensaje(parcial())).not.toMatch(/10|de 10/)
  })
})

describe('L14-c · «falta N por corregir» con salida', () => {
  const enlaces = (porCorregir?: number) => {
    const inicial = ficha([])
    Object.assign(inicial.ficha.poblaciones!.tareas, { nota: 10, porCorregir })
    const tarjeta = renderToString(<FichaAlumno userId="alu-1" inicial={inicial} />).split('id="ficha-tareas"')[1].split('</section>')[0]
    return [...tarjeta.matchAll(/<a ([^>]*)>(Corregirlas?)<\/a>/g)].map(([, atributos, texto]) => ({ atributos, texto }))
  }

  it.each([[1, 'Corregirla'], [2, 'Corregirlas']])('con %i, un enlace «%s» a las correcciones', (n, texto) => {
    const [enlace, ...otros] = enlaces(n)
    expect(otros).toEqual([])
    expect(enlace.texto).toBe(texto)
    expect(enlace.atributos).toContain('href="/teacher/correcciones?alumno=alu-1"')
    expect(enlace.atributos).toContain('min-h-11')
    expect(enlace.atributos).toContain('text-accion')
    expect(enlace.atributos).not.toContain('aria-label')
  })

  it('sin nada por corregir no aparece', () => {
    expect(enlaces(0)).toEqual([])
    expect(enlaces()).toEqual([])
  })
})
