import { describe, expect, it, vi } from 'vitest'
import { crearRegistro, destinoDeLaSalida } from '@/lib/cambios-sin-guardar'

describe('LS446 · el registro de cambios sin guardar', () => {
  it('hay cambios mientras algún formulario esté marcado, y avisa sólo cuando pasa de sin a con y de con a sin', () => {
    const r = crearRegistro()
    const oyente = vi.fn()
    r.suscribir(oyente)
    expect(r.hayCambios()).toBe(false)
    r.marcar('a', true)
    r.marcar('b', true)
    expect(r.hayCambios()).toBe(true)
    expect(oyente).toHaveBeenCalledTimes(1)
    r.marcar('a', false)
    expect(r.hayCambios()).toBe(true)
    r.marcar('b', false)
    expect(r.hayCambios()).toBe(false)
    expect(oyente).toHaveBeenCalledTimes(2)
  })
  it('marcar dos veces lo mismo no cuenta doble, y desmarcar uno que no estaba no hace nada', () => {
    const r = crearRegistro()
    const oyente = vi.fn()
    r.suscribir(oyente)
    r.marcar('a', false)
    r.marcar('a', true)
    r.marcar('a', true)
    r.marcar('a', false)
    expect(r.hayCambios()).toBe(false)
    expect(oyente).toHaveBeenCalledTimes(2)
  })
  it('quien deja de escuchar no recibe más avisos', () => {
    const r = crearRegistro()
    const oyente = vi.fn()
    const baja = r.suscribir(oyente)
    baja()
    r.marcar('a', true)
    expect(oyente).not.toHaveBeenCalled()
  })
})

describe('LS446 · destinoDeLaSalida', () => {
  const clic = { defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }
  const link = (href: string | null, extra: Partial<{ target: string | null; download: boolean }> = {}) => ({ href, target: null, download: false, ...extra })
  const actual = { origen: 'https://app.test', ruta: '/teacher/correcciones' }

  it('un link a otra pantalla de la app da su ruta con búsqueda y ancla', () => {
    expect(destinoDeLaSalida(clic, link('/teacher?seccion=materias'), actual)).toBe('/teacher?seccion=materias')
    expect(destinoDeLaSalida(clic, link('https://app.test/hoy#tareas'), actual)).toBe('/hoy#tareas')
  })
  it('no frena el mismo lugar, un ancla, otro sitio, mailto, otra pestaña, una descarga ni un clic con modificador', () => {
    expect(destinoDeLaSalida(clic, link('/teacher/correcciones'), actual)).toBeNull()
    expect(destinoDeLaSalida(clic, link('#arriba'), actual)).toBeNull()
    expect(destinoDeLaSalida(clic, link('https://otro.test/x'), actual)).toBeNull()
    expect(destinoDeLaSalida(clic, link('mailto:a@b.invalid'), actual)).toBeNull()
    expect(destinoDeLaSalida(clic, link('/hoy', { target: '_blank' }), actual)).toBeNull()
    expect(destinoDeLaSalida(clic, link('/x.pdf', { download: true }), actual)).toBeNull()
    expect(destinoDeLaSalida({ ...clic, ctrlKey: true }, link('/hoy'), actual)).toBeNull()
    expect(destinoDeLaSalida({ ...clic, button: 1 }, link('/hoy'), actual)).toBeNull()
    expect(destinoDeLaSalida({ ...clic, defaultPrevented: true }, link('/hoy'), actual)).toBeNull()
    expect(destinoDeLaSalida(clic, link(null), actual)).toBeNull()
  })
})
