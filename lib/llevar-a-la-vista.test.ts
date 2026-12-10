// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { llevarALaVista } from './llevar-a-la-vista'

describe('BM2h · llevarALaVista', () => {
  it('desplaza hasta el elemento sin animación', () => {
    document.body.innerHTML = '<div data-materia-id="m1"></div>'
    const el = document.querySelector('[data-materia-id="m1"]') as HTMLElement
    el.scrollIntoView = vi.fn()
    expect(llevarALaVista('[data-materia-id="m1"]')).toBe(true)
    expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' })
  })
  it('si no está, no falla', () => {
    document.body.innerHTML = ''
    expect(llevarALaVista('[data-materia-id="nada"]')).toBe(false)
  })
})
