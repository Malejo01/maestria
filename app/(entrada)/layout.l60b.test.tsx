// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L60-2 · Las páginas de anuncio no montan la sesión del navegador: nada la usa y pedirla atrasa el celular. */
const { ruta, useSession } = vi.hoisted(() => ({ ruta: { valor: '/' }, useSession: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => ruta.valor, useSearchParams: () => new URLSearchParams() }))
vi.mock('next-auth/react', () => ({
  SessionProvider: ({ children }: { children: React.ReactNode }) => <div data-proveedor="">{children}</div>,
  useSession,
}))

import EntradaLayout from './layout'

afterEach(() => {
  cleanup()
  useSession.mockReset()
})

const abrir = (donde: string) => {
  ruta.valor = donde
  useSession.mockReturnValue({ status: 'unauthenticated' })
  return render(<EntradaLayout>contenido</EntradaLayout>)
}

describe('L60-2 · sesión en la entrada', () => {
  it('el layout es de servidor: solo la condición de la sesión va en un componente de cliente', () => {
    expect(readFileSync('app/(entrada)/layout.tsx', 'utf8')).not.toMatch(/'use client'|usePathname/)
    expect(readFileSync('components/entrada/segun-la-pagina.tsx', 'utf8')).toMatch(/^'use client'/)
    expect(readFileSync('components/entrada/segun-la-pagina.tsx', 'utf8')).not.toMatch(/marco-de-entrada/)
  })

  it.each(['/profes', '/profes/a2', '/alumnos', '/institutos', '/cursos'])('%s no la monta ni la lee', (donde) => {
    const { container } = abrir(donde)
    expect(container.querySelector('[data-proveedor]')).toBeNull()
    expect(useSession).not.toHaveBeenCalled()
    expect(screen.getByRole('main').textContent).toBe('contenido')
  })

  it.each(['/', '/sign-in', '/privacidad', '/profesorado'])('%s sí', (donde) => {
    const { container } = abrir(donde)
    expect(container.querySelector('[data-proveedor]')).not.toBeNull()
  })
})
