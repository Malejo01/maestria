// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
// El diálogo real trae el asistente de materia: acá sólo importa que se pide al abrirlo y recibe `abierto`.
vi.mock('@/components/docente/subir-programa', () => ({
  SubirPrograma: ({ programaId, abierto }: { programaId: number | null; abierto: boolean }) => (abierto ? <p>subir programa abierto {programaId}</p> : null),
}))
vi.stubGlobal('fetch', vi.fn(async (url: string) =>
  String(url).startsWith('/api/teacher/fichas')
    ? new Response(JSON.stringify({ disponible: true, materias: [{ id: 31, nombre: 'Física', unidades: [] }], grupos: [], preparaciones: [] }), { status: 200 })
    : new Response('{}', { status: 200 }),
))
afterEach(cleanup)

import { FichaAlumno } from './ficha-alumno'

const inicial = {
  ficha: {
    userId: 'alu-1', nombre: 'Alumna de Prueba', contexto: '', sinCuenta: false,
    materias: [{ id: 31, nombre: 'Física' }],
    ultimaVez: '2026-12-07T10:00:00.000Z', temas: [], intentos: [], errores: [], grupoParaMarcar: 3, tareaPendiente: null,
    poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
    temaQueMejoro: null,
  },
  pedagogica: { disponible: true, nombre: 'Alumna de Prueba', ficha: {}, origen: 'ficha', materias: [{ id: 31, nombre: 'Física', unidades: [] }], grupo: null },
  hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z',
} as unknown as FichaInicial

describe('FichaAlumno · LS99 · «Subir programa» se baja al abrirlo', () => {
  it('«Subir el programa» abre el diálogo de esa materia', async () => {
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    expect(screen.queryByText(/subir programa abierto/)).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Subir el programa de Física' }))
    await waitFor(() => expect(screen.getByText('subir programa abierto 31')).toBeTruthy())
  })

  it('la ficha no importa el diálogo de forma estática (no viaja con la pantalla)', () => {
    const fuente = readFileSync('components/docente/ficha-alumno.tsx', 'utf8')
    expect(fuente).not.toMatch(/^import \{ SubirPrograma \} from/m)
    expect(fuente).toMatch(/dynamic\(\(\) => import\('@\/components\/docente\/subir-programa'\)/)
  })
})
