// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IrAlAncla } from './ir-al-ancla'

describe('L27 · IrAlAncla', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
    document.body.innerHTML = ''
  })

  it('con el hash de la sección, la trae a la vista al montar', () => {
    window.history.replaceState(null, '', '/teacher/correcciones?alumno=a&tarea=1#lo-que-erro')
    const seccion = document.createElement('section')
    seccion.id = 'lo-que-erro'
    const alVer = vi.fn()
    seccion.scrollIntoView = alVer
    document.body.appendChild(seccion)
    render(<IrAlAncla id="lo-que-erro" />)
    expect(alVer).toHaveBeenCalledWith({ block: 'start' })
  })

  it('sin ese hash no mueve nada', () => {
    window.history.replaceState(null, '', '/teacher/correcciones#otra')
    const seccion = document.createElement('section')
    seccion.id = 'lo-que-erro'
    const alVer = vi.fn()
    seccion.scrollIntoView = alVer
    document.body.appendChild(seccion)
    render(<IrAlAncla id="lo-que-erro" />)
    expect(alVer).not.toHaveBeenCalled()
  })
})
