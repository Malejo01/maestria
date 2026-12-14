// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { AgregarAlumno } from './agregar-alumno'
import { AGREGAR_ALUMNO } from '@/lib/textos'

Element.prototype.scrollIntoView = vi.fn()
// El diálogo real trae el asistente de materia: acá sólo importa que se pide al abrirlo y recibe la materia.
vi.mock('@/components/docente/subir-programa', () => ({
  SubirPrograma: ({ programaId, abierto }: { programaId: number | null; abierto: boolean }) => (abierto ? <p>subir programa abierto {programaId}</p> : null),
}))
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

describe('AgregarAlumno · LS104 · «Subir programa» se baja al abrirlo', () => {
  it('tras crear una materia nueva, «Subí el programa de X» abre el diálogo de esa materia', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ grupo: { codigo: 'ABC123' }, materiaId: 31 }) }))
    render(<AgregarAlumno abierto onCambiar={vi.fn()} materias={[{ id: 9, nombre: 'Álgebra', nivel: 'Superior', grado: '1° año' }]} alAgregar={vi.fn()} hayLa051 />)
    fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: 'Sofía Ramírez' } })
    fireEvent.change(screen.getByLabelText('Materia'), { target: { value: 'nueva' } })
    fireEvent.click(screen.getByRole('button', { name: 'Superior' }))
    const anio = (screen.getByLabelText('Año') as HTMLSelectElement).options[1].value
    fireEvent.change(screen.getByLabelText('Año'), { target: { value: anio } })
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar alumno' }))
    expect(screen.queryByText(/subir programa abierto/)).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: AGREGAR_ALUMNO.listo.programa.subir('Física') }))
    await waitFor(() => expect(screen.getByText('subir programa abierto 31')).toBeTruthy())
  })

  it('no importa el diálogo de forma estática (no viaja con la pantalla)', () => {
    const fuente = readFileSync(path.join(__dirname, 'agregar-alumno.tsx'), 'utf8')
    expect(fuente).not.toMatch(/^import \{ SubirPrograma \} from/m)
  })
})
