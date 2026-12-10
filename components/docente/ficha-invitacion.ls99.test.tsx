// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/invitacion/7',
}))
// El diálogo real trae el asistente de materia: acá sólo importa que se pide al abrirlo y recibe la materia.
vi.mock('@/components/docente/subir-programa', () => ({
  SubirPrograma: ({ programaId, abierto }: { programaId: number | null; abierto: boolean }) => (abierto ? <p>subir programa abierto {programaId}</p> : null),
}))
// Las secciones de abajo no son lo que se prueba.
vi.mock('@/components/docente/ficha-pedagogica', () => ({ FichaPedagogica: () => null }))
vi.mock('@/components/docente/seccion-diagnostico', () => ({ SeccionDiagnostico: () => null }))
vi.mock('@/components/docente/editor-preparacion', () => ({ EditorPreparacion: () => null }))
vi.mock('@/components/docente/mandar-a-un-alumno', () => ({ MandarAUnAlumno: () => null }))
vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  if (String(url).startsWith('/api/teacher/fichas')) {
    return new Response(JSON.stringify({
      disponible: true, nombre: 'Invitada de Prueba', ficha: { temasDificiles: [] }, origen: 'ficha',
      materias: [{ id: 31, nombre: 'Física', unidades: [] }], grupo: { id: 4, codigo: 'ABC123', materiaId: 31 },
    }), { status: 200 })
  }
  return new Response('{}', { status: 200 })
}))
afterEach(cleanup)

import { FichaInvitacion } from './ficha-invitacion'

describe('FichaInvitacion · LS99 · «Subir programa» se baja al abrirlo', () => {
  it('«Subir el programa» abre el diálogo de la materia del grupo', async () => {
    render(<FichaInvitacion invitacionId={7} />)
    expect(screen.queryByText(/subir programa abierto/)).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Subir el programa de Física' }))
    await waitFor(() => expect(screen.getByText('subir programa abierto 31')).toBeTruthy())
  })

  it('la ficha no importa el diálogo de forma estática (no viaja con la pantalla)', () => {
    const fuente = readFileSync('components/docente/ficha-invitacion.tsx', 'utf8')
    expect(fuente).not.toMatch(/^import \{ SubirPrograma \} from/m)
    expect(fuente).toMatch(/dynamic\(\(\) => import\('@\/components\/docente\/subir-programa'\)/)
  })
})
