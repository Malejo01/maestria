// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { MisAlumnos } from './mis-alumnos'
import { MIS_ALUMNOS } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
// El diálogo real trae el asistente de materia: acá sólo importa que se pide al abrirlo y recibe la materia.
vi.mock('@/components/docente/subir-programa', () => ({
  SubirPrograma: ({ programaId, abierto }: { programaId: number | null; abierto: boolean }) => (abierto ? <p>subir programa abierto {programaId}</p> : null),
}))
afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const fila = {
  clave: 'alumno-a', userId: 'a', pendiente: null, nombre: 'Ana Ruiz', contexto: 'Física',
  materias: [{ id: 31, nombre: 'Física' }], chips: [], temaMasFlojo: null, ultimaVez: '2026-11-18T12:00:00Z',
  intentos: 3, tareasEntregadas: 0, correctas: 0, calificadas: 0,
}
const datos = {
  alumnos: [fila], quitados: [], sugerencia: null, resumen: { temaFlojo: null, tareasEntregadas: 0 },
  materias: [{ id: 31, nombre: 'Física', nivel: 'Secundario', grado: '3er Año', pendiente: true }],
}

describe('MisAlumnos · LS104 · «Subir programa» se baja al abrirlo', () => {
  it('«Subir el programa de X» en la fila abre el diálogo de esa materia', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    expect(screen.queryByText(/subir programa abierto/)).toBeNull()
    const botones = await screen.findAllByRole('button', { name: MIS_ALUMNOS.programaPendiente.subirDe('Física') })
    fireEvent.click(botones[0])
    await waitFor(() => expect(screen.getByText('subir programa abierto 31')).toBeTruthy())
  })

  it('no importa el diálogo de forma estática (no viaja con la pantalla)', () => {
    const fuente = readFileSync(path.join(__dirname, 'mis-alumnos.tsx'), 'utf8')
    expect(fuente).not.toMatch(/^import \{ SubirPrograma \} from/m)
  })
})
