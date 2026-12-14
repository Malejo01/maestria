// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BotonAdmin } from './boton-admin'

afterEach(cleanup)

describe('P1 · botón Admin de la barra', () => {
  it('no se pinta sin admin', () => {
    const { container } = render(<BotonAdmin esAdmin={false} />)
    expect(container.innerHTML).toBe('')
    expect(screen.queryByRole('link', { name: 'Admin: panel de administrador' })).toBeNull()
  })

  it('con admin, lleva a /admin', () => {
    render(<BotonAdmin esAdmin />)
    expect(screen.getByRole('link', { name: 'Admin: panel de administrador' }).getAttribute('href')).toBe('/admin')
  })
})

describe('LS195 · el nombre accesible empieza con el texto visible', () => {
  it('«Admin» es lo primero que dice el nombre', () => {
    render(<BotonAdmin esAdmin />)
    const enlace = screen.getByRole('link')
    const visible = (enlace.textContent ?? '').trim()
    expect(visible).toBe('Admin')
    expect((enlace.getAttribute('aria-label') ?? '').startsWith(visible)).toBe(true)
  })
})
