import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { FichaAlumno } from './ficha-alumno'
import type { FichaInicial } from '@/lib/ficha-inicial-server'
import { MIS_ALUMNOS } from '@/lib/textos'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))

const inicial = {
  ficha: {
    userId: 'alu-1', nombre: 'Lucas Pérez', contexto: '', sinCuenta: false, materias: [{ id: 31, nombre: 'Física' }],
    ultimaVez: null, temas: [], errores: [], grupoParaMarcar: 3, tareaPendiente: null, intentos: [],
    poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
    temaQueMejoro: null,
  },
  hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z', mandar: { disponible: true, permitido: true, grupos: [], tareas: [] },
} as unknown as FichaInicial

describe('FichaAlumno · EQB18.3, el botón de quitar según la modalidad', () => {
  const Q = MIS_ALUMNOS.quitarAlumno
  it('particular: «Quitar de mis alumnos»', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={inicial} modalidad="particular" />)
    expect(html).toContain(Q.botonParticular)
    expect(html).not.toContain(Q.boton)
  })

  it('sin plan leído: el texto de siempre', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={inicial} modalidad={null} />)
    expect(html).toContain(Q.boton)
    expect(html).not.toContain(Q.botonParticular)
  })

  it('EQB20.3 · curso: «Quitar de mis cursos»', () => {
    const html = renderToString(<FichaAlumno userId="alu-1" inicial={inicial} modalidad="curso" />)
    expect(html).toContain('Quitar de mis cursos')
    expect(html).not.toContain('Quitar de mis grupos')
  })
})
