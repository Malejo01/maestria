// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { act } from 'react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

import { EmpezarConElPrograma } from './empezar-con-el-programa'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('/preparar?programa= con cuenta · BX4: sin error de hidratación', () => {
  it('el formulario hidrata igual que lo dibujó el servidor, aunque pase el día entre uno y otro', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // El servidor dibuja a las 23:59 de Argentina; el navegador hidrata pasada la medianoche.
    vi.setSystemTime(new Date('2026-12-20T02:59:30Z'))
    const html = renderToString(<EmpezarConElPrograma slug="analisis-1" codigo="INSTITUTO-DEMO" />)
    vi.setSystemTime(new Date('2026-12-20T03:00:30Z'))
    const contenedor = document.createElement('div')
    contenedor.innerHTML = html
    document.body.appendChild(contenedor)
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {})
    await act(async () => {
      hydrateRoot(contenedor, <EmpezarConElPrograma slug="analisis-1" codigo="INSTITUTO-DEMO" />)
    })
    const deHidratacion = errores.mock.calls.filter((c) => /hydrat|did not match|no coincide/i.test(String(c[0])))
    expect(deHidratacion).toEqual([])
  })
})
