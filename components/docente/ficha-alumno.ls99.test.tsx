// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { MIS_ALUMNOS } from '@/lib/textos'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
// El diálogo real trae el asistente de materia: acá sólo importa que se pide al abrirlo y recibe `abierto`.
// La puerta deja ver el botón mientras el diálogo todavía no llegó.
const puerta = vi.hoisted(() => {
  let abrir: () => void = () => {}
  const promesa = new Promise<void>((resolver) => {
    abrir = resolver
  })
  return { promesa, abrir }
})
vi.mock('@/components/docente/subir-programa', async () => {
  await puerta.promesa
  return {
    SubirPrograma: ({ programaId, abierto }: { programaId: number | null; abierto: boolean }) => (abierto ? <p>subir programa abierto {programaId}</p> : null),
  }
})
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

const NOMBRE = MIS_ALUMNOS.programaPendiente.subirDe('Física')

describe('FichaAlumno · LS99 · «Subir programa» se baja al abrirlo', () => {
  it('«Subir el programa» abre el diálogo de esa materia: el botón avisa `aria-busy` mientras baja y se libera al llegar', async () => {
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    expect(screen.queryByText(/subir programa abierto/)).toBeNull()
    const boton = await screen.findByRole('button', { name: NOMBRE })
    expect(boton.getAttribute('aria-busy')).toBeNull()
    fireEvent.click(boton)
    await waitFor(() => expect(screen.getByRole('button', { name: NOMBRE }).getAttribute('aria-busy')).toBe('true'))
    puerta.abrir()
    await waitFor(() => expect(screen.getByText('subir programa abierto 31')).toBeTruthy())
    await waitFor(() => expect(screen.getByRole('button', { name: NOMBRE }).getAttribute('aria-busy')).toBeNull())
  })

  it('la ficha no importa el diálogo de forma estática (no viaja con la pantalla)', () => {
    const fuente = readFileSync(path.join(__dirname, 'ficha-alumno.tsx'), 'utf8')
    expect(fuente).not.toMatch(/^import \{ SubirPrograma \} from/m)
  })
})
