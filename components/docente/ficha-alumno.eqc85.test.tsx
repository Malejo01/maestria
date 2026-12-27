// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FichaAlumno } from './ficha-alumno'
import { LINK_PERSONAL, MENSAJES_WHATSAPP } from '@/lib/textos'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const inicial = {
  ficha: {
    userId: 'alu-1', nombre: 'Ana', contexto: '', sinCuenta: true, materias: [{ id: 31, nombre: 'Física' }],
    ultimaVez: null, temas: [], intentos: [], errores: [], grupoParaMarcar: 3, grupos: [3],
    tareaPendiente: { tarea: 'Vectores', hasta: null, codigo: 'FIS123', classroomId: 3 },
    poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
    temaQueMejoro: null,
  },
  hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z', linkPersonal: { classroomId: 3 },
} as unknown as FichaInicial

const mensajeDeRecordarle = () =>
  decodeURIComponent(screen.getByRole('link', { name: new RegExp(`^${MENSAJES_WHATSAPP.botones.recordarle}`) }).getAttribute('href') ?? '')

describe('EQC8.5 · «Recordarle» después de apagar los links', () => {
  it('no manda el link apagado', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (!url.includes('links-personales')) return new Response('{}', { status: 404 })
      return new Response(JSON.stringify(init?.method === 'DELETE' ? { revocados: 1 } : { token: 'TOKENVIEJO', dias: 30 }), { status: 200 })
    }))
    const user = userEvent.setup()
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    await user.click(screen.getByRole('button', { name: LINK_PERSONAL.copiar('Ana') }))
    await waitFor(() => expect(mensajeDeRecordarle()).toContain('TOKENVIEJO'))
    await user.click(screen.getByRole('button', { name: LINK_PERSONAL.apagar('Ana') }))
    await user.click(screen.getByRole('button', { name: LINK_PERSONAL.apagarConfirmar }))
    await waitFor(() => expect(mensajeDeRecordarle()).not.toContain('TOKENVIEJO'))
    expect(mensajeDeRecordarle()).toContain('/aula/FIS123')
  })
})
