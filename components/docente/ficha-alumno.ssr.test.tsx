import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { FichaAlumno } from './ficha-alumno'
import type { FichaInicial } from '@/lib/ficha-inicial-server'
import { MANDAR_A_ALUMNOS as T } from '@/lib/textos'
import { RESPUESTAS_PARA_DOMINADO, RESPUESTAS_PARA_FLOJO } from '@/lib/alumnos-docente'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))

const movimiento = vi.hoisted(() => ({ reducido: false }))
vi.mock('framer-motion', async (original) => ({ ...(await original<typeof import('framer-motion')>()), useReducedMotion: () => movimiento.reducido }))

/** BD4 · Datos ficticios. */
const inicial = {
  ficha: {
    userId: 'alu-1',
    nombre: 'Alumna de Prueba',
    contexto: '',
    sinCuenta: false,
    materias: [{ id: 31, nombre: 'Física' }],
    ultimaVez: '2026-12-07T10:00:00.000Z',
    temas: [],
    intentos: [],
    errores: [],
    grupoParaMarcar: 3,
    tareaPendiente: null,
    poblaciones: {
      tareas: { cantidad: 0, entregadas: 0, nota: null },
      practica: { ejercicios: 0, aciertos: 0, mejora: null },
      diagnosticos: { intentos: 0 },
    },
    temaQueMejoro: null,
  },
  hayLa051: false,
  grupos: [],
  ahora: '2026-12-08T10:00:00.000Z',
  mandar: {
    disponible: true,
    permitido: true,
    grupos: [{ classroomId: 3, nombre: '3.º A', materiaId: 31, materia: 'Física' }],
    tareas: [{ id: 1, title: 'Tarea de Física', teacher_program_id: 31, question_count: 5, status: 'saved', tipo: 'tarea', borrador: null }],
  },
} as unknown as FichaInicial

describe('BD4 · la ficha llega completa en el primer pintado', () => {
  it('el HTML del servidor ya trae el nombre, la última práctica y los dos botones de acción', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={inicial} />)
    expect(html).toContain('Alumna de Prueba')
    expect(html).toContain(T.ficha.boton)
    expect(html).toContain(T.ficha.armarNueva)
    expect(html).toContain('data-acciones-de-la-ficha')
  })

  it('sin lo leído en el servidor no dibuja nada hasta tener la ficha (como siempre)', () => {
    expect(renderToString(<FichaAlumno userId="alu-1" />)).not.toContain('Alumna de Prueba')
  })
})

describe('CE7b · el orden de la ficha sin diagnóstico hecho', () => {
  const conTemas = (diagnosticos: unknown[]) =>
    ({
      ...inicial,
      ficha: { ...inicial.ficha, temas: [{ tema: 'Ecuaciones', correctas: 1, calificadas: 6, estado: 'flojo' }], intentos: [] },
      diagnostico: { disponible: true, individualDisponible: true, grupo: { classroomId: 3, materiaId: 31, materia: 'Física', unidades: [] }, temasDificiles: [], diagnosticos },
    }) as unknown as FichaInicial

  it('sin diagnóstico, «Cómo le va en cada tema» va antes que el diagnóstico', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={conTemas([])} />)
    expect(html.indexOf('id="ficha-temas"')).toBeGreaterThan(-1)
    expect(html.indexOf('id="ficha-temas"')).toBeLessThan(html.indexOf('id="ficha-diagnostico"'))
  })

  it('con un diagnóstico hecho, queda como antes: el diagnóstico primero', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={conTemas([{ id: 1, temas: [], cuestionarios: [], unidades: [], titulo: 'Diagnóstico', fecha: '2026-12-01T10:00:00.000Z' }])} />)
    expect(html.indexOf('id="ficha-diagnostico"')).toBeGreaterThan(-1)
    expect(html.indexOf('id="ficha-diagnostico"')).toBeLessThan(html.indexOf('id="ficha-temas"'))
  })

  it('el texto de los temas dice cuántas respuestas hacen falta, sin números a mano', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={conTemas([])} />)
    expect(html).toContain(`Con ${RESPUESTAS_PARA_FLOJO} respuestas ya se ve el nivel (${RESPUESTAS_PARA_DOMINADO} para «Dominado»). Si empieza con muchos errores, lo marcamos antes.`)
  })
})

describe('EQB21.2 · la ficha hidrata igual en el servidor y el cliente', () => {
  const conTarea = {
    ...inicial,
    ficha: {
      ...inicial.ficha,
      tareaPendiente: { tarea: 'Fracciones', codigo: 'ABC234', hasta: null },
      temas: [{ tema: 'Ecuaciones', correctas: 5, calificadas: 10, estado: 'flojo' }],
    },
  } as unknown as FichaInicial

  it('las barras de temas salen igual con movimiento reducido (el servidor no lo sabe)', () => {
    const normal = renderToString(<FichaAlumno userId="alu-1" inicial={conTarea} />)
    movimiento.reducido = true
    const reducido = renderToString(<FichaAlumno userId="alu-1" inicial={conTarea} />)
    movimiento.reducido = false
    expect(reducido).toBe(normal)
  })

  it('«Recordarle» no se puede tocar antes de conocer el dominio', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={conTarea} />)
    expect(html).toMatch(/<span class="invisible"[^>]*><span[^>]*><a [^>]*href="https:\/\/wa\.me\//)
  })
})
