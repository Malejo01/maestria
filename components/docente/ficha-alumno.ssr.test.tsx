import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { FichaAlumno } from './ficha-alumno'
import type { FichaInicial } from '@/lib/ficha-inicial-server'
import { MANDAR_A_ALUMNOS as T } from '@/lib/textos'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))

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
