// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@/lib/app-de-meta-server', () => ({ ingresoEnAppDelPedido: async () => 'con-email' }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => null }))
vi.mock('@/lib/programas-compartidos-server', () => ({ obtenerPublicadoPorSlug: async () => ({ id: 1, nombre: 'Análisis', carrera: null, anio: null }) }))
vi.mock('@/lib/materia-del-programa-server', () => ({ materiaDelProgramaDe: async () => null }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), useRouter: () => ({}) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))

import Pagina from './page'
import { PaginaDelPrograma } from './pagina-del-programa'
import { INGRESO } from '@/lib/textos'

afterEach(cleanup)
const destino = () => new URL(screen.getByRole('link', { name: INGRESO.email.abrir }).getAttribute('href')!, 'https://x.test').searchParams.get('callbackUrl')

describe('/preparar adentro de Instagram', () => {
  it('la página de siempre, con el código', async () => {
    render(await Pagina({ searchParams: Promise.resolve({ codigo: 'ABC123' }) }))
    expect(destino()).toMatch(/^\/preparar\?codigo=/)
  })
  it('la del programa', async () => {
    render(await PaginaDelPrograma({ programa: 'analisis', codigo: null }))
    expect(destino()).toBe('/preparar?programa=analisis')
  })
})
