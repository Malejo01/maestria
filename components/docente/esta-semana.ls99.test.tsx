// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { EstaSemana } from './esta-semana'
import { MIS_ALUMNOS } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
// El diálogo real trae el asistente de materia: acá sólo importa que se pide al abrirlo y recibe la materia.
vi.mock('@/components/docente/subir-programa', () => ({
  SubirPrograma: ({ programaId, abierto }: { programaId: number | null; abierto: boolean }) => (abierto ? <p>subir programa abierto {programaId}</p> : null),
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EstaSemana · LS104 · «Subir programa» se baja al abrirlo', () => {
  it('«Subir el programa de X» abre el diálogo de esa materia', async () => {
    const fila = { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null, nombre: 'Luis Paz' }
    const datos = { resumen: { total: 1, practicaron: 0, filas: [fila], frase: 'Frase', nadie: true }, ultimaTarea: null, programaPendiente: { materiaId: 2, nombre: 'Física' }, examenes: [] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<EstaSemana />)
    expect(screen.queryByText(/subir programa abierto/)).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.programaPendiente.subirDe('Física') }))
    await waitFor(() => expect(screen.getByText('subir programa abierto 2')).toBeTruthy())
  })

  it('no importa el diálogo de forma estática (no viaja con la pantalla)', () => {
    const fuente = readFileSync(path.join(__dirname, 'esta-semana.tsx'), 'utf8')
    expect(fuente).not.toMatch(/^import \{ SubirPrograma \} from/m)
  })
})

describe('EQH6 · del que no practicó se llega a su ficha', () => {
  it('el nombre lleva a la ficha; quien todavía no entró, sin link', async () => {
    const base = { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null }
    const filas = [{ ...base, nombre: 'Luis Paz', userId: 'alu 1' }, { ...base, nombre: 'Eva Sol', userId: null, todaviaNoEntro: true }]
    const datos = { resumen: { total: 2, practicaron: 0, filas, frase: 'Frase', nadie: true }, ultimaTarea: null, programaPendiente: null, examenes: [] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<EstaSemana />)
    expect((await screen.findByRole('link', { name: 'Luis Paz' })).getAttribute('href')).toBe('/teacher/alumnos/alu%201')
    expect(screen.queryByRole('link', { name: 'Eva Sol' })).toBeNull()
  })
})
