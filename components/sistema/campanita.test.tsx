// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AVISOS } from '@/lib/textos'
import { Campanita } from './campanita'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/' }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Campanita · LS46 · área táctil', () => {
  it('el botón mide 44 px también a 390 (size-11, sin size-10)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ avisos: [], vistoEl: null, puedeMarcar: false }))))
    await act(async () => {
      render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />) // LS136b: el montaje lee por la red; que termine dentro de act
    })
    const boton = screen.getByRole('button')
    expect(boton.className).toContain('size-11')
    expect(boton.className).not.toContain('size-10')
  })
})

describe('Campanita · LS60 · el panel abierto tiene nombre', () => {
  it('el diálogo se llama «Avisos» (aria-dialog-name), por su título visible', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ avisos: [], vistoEl: null, puedeMarcar: false }))))
    render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />)
    await userEvent.click(screen.getByRole('button'))
    const panel = await screen.findByRole('dialog', { name: AVISOS.titulo })
    const titulo = panel.querySelector(`[id="${panel.getAttribute('aria-labelledby')}"]`)
    expect(titulo?.textContent).toBe(AVISOS.titulo)
    // LS451: sin texto que lo describa, y dicho a propósito: Radix no pone un aria-describedby colgado de la nada.
    expect(panel.hasAttribute('aria-describedby')).toBe(false)
  })
})

describe('Campanita · LS481 · el contador para lectores de pantalla no hace ruido', () => {
  const aviso = (n: number) => ({ tipo: 'terminaron', clave: `a${n}`, titulo: `Aviso ${n}`, detalle: 'Detalle', href: '/', fecha: '2026-12-01T10:00:00.000Z', noLeido: true })
  let cuerpo: { avisos: unknown[]; vistoEl: null; puedeMarcar: boolean }

  it('al cargar y en cada vuelta a la pestaña con el mismo número no anuncia nada; un aviso nuevo se anuncia una vez', async () => {
    cuerpo = { avisos: [aviso(1)], vistoEl: null, puedeMarcar: true }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo))))
    const { container } = render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />)
    await act(async () => {})
    const region = container.querySelector('[aria-live="polite"]') as HTMLElement
    const cambios: string[] = []
    new MutationObserver(() => cambios.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true })
    const volver = async () => {
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'))
      })
    }
    await volver()
    await volver()
    expect(region.textContent).toBe('')
    expect(cambios).toEqual([])
    cuerpo = { avisos: [aviso(1), aviso(2)], vistoEl: null, puedeMarcar: true }
    await volver()
    await volver()
    expect(region.textContent).toBe(AVISOS.contador(2))
    expect(cambios).toEqual([AVISOS.contador(2)])
  })
})

describe('Campanita · DC3 · el aviso de la sugerencia del curso', () => {
  const base = { href: '/materia', fecha: '2026-12-01T10:00:00.000Z', noLeido: true }
  const sugerencia = { ...base, tipo: 'sugerenciaDelCurso', rol: 'informacion', icono: 'sugerencia', clave: 's1', titulo: 'Ana sugiere practicar: Fracciones', detalle: 'Matemática 1' }
  const novedad = { ...base, tipo: 'novedad', rol: 'informacion', icono: 'novedad', clave: 'n1', titulo: 'Novedad', detalle: 'Algo nuevo' }
  const montar = async (avisos: unknown[], puedeMarcar = true) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ avisos, vistoEl: null, puedeMarcar }))))
    render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />)
    await act(async () => {})
    await userEvent.click(screen.getAllByRole('button')[0])
    await screen.findByRole('dialog', { name: AVISOS.titulo })
  }
  const fila = (tipo: string) => document.querySelector(`[data-aviso="${tipo}"]`) as HTMLElement

  it('DC3.2 · el detalle (la materia) pesa más y el ícono tiene un tono propio, distinto del de Novedades', async () => {
    await montar([sugerencia, novedad])
    const detalleS = fila('sugerenciaDelCurso').querySelector('[title="Matemática 1"]') as HTMLElement
    const detalleN = fila('novedad').querySelector('[title="Algo nuevo"]') as HTMLElement
    expect(detalleS.className).toContain('font-semibold')
    expect(detalleS.className).toContain('text-texto')
    expect(detalleN.className).not.toContain('font-semibold')
    const circuloS = fila('sugerenciaDelCurso').querySelector('span[aria-hidden="true"]') as HTMLElement
    const circuloN = fila('novedad').querySelector('span[aria-hidden="true"]') as HTMLElement
    expect(circuloS.className).not.toBe(circuloN.className)
    expect(circuloS.className).toContain('bg-accion ')
    expect(circuloS.className).not.toMatch(/#|\[/)
  })

  it('DC3.3 · tocarla se comporta como a los demás avisos (cierra el panel, sin marcar aparte) y «Marcar todo» la deja leída', async () => {
    await montar([sugerencia, novedad])
    expect(fila('sugerenciaDelCurso').querySelector(`[class*="bg-accion"] .sr-only`)?.textContent).toBe(AVISOS.sinLeer)
    await userEvent.click(fila('sugerenciaDelCurso').querySelector('a') as HTMLElement)
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.click(screen.getAllByRole('button')[0])
    await screen.findByRole('dialog', { name: AVISOS.titulo })
    // Igual que Novedades: tocar un aviso no lo marca por su cuenta; lo marca la lectura de la campanita.
    expect(fila('sugerenciaDelCurso').textContent).toContain(AVISOS.sinLeer)
    expect(fila('novedad').textContent).toContain(AVISOS.sinLeer)
    await userEvent.click(screen.getByRole('button', { name: AVISOS.marcarTodo }))
    expect(fila('sugerenciaDelCurso').textContent).not.toContain(AVISOS.sinLeer)
  })
})

describe('Campanita · EQB6.3 · H11 · aria-controls solo con el diálogo abierto', () => {
  it('cerrada no lleva aria-controls; abierta apunta al diálogo que existe', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ avisos: [], vistoEl: null, puedeMarcar: false }))))
    await act(async () => {
      render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />)
    })
    const boton = screen.getByRole('button')
    expect(boton.hasAttribute('aria-controls')).toBe(false)
    await userEvent.click(boton)
    const panel = await screen.findByRole('dialog', { name: AVISOS.titulo })
    expect(boton.getAttribute('aria-controls')).toBe(panel.id)
  })
})
