// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { PaseConCodigo } from './pase-con-codigo'

const resumen = (codigo: unknown, canje = false) => ({ data: { cobro: { monto: canje ? 0 : 3000 }, codigo, conCheckout: true, manual: null, canje } })

beforeEach(() => {
  pedirJson.mockReset()
  window.sessionStorage.clear()
})
afterEach(cleanup)

describe('PaseConCodigo · BI4', () => {
  it('sin código: la explicación del pase y el botón de siempre, sin preguntarle nada al servidor', () => {
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase ($ 6.000)" dias={5} />)
    expect(screen.getByText(/Con el pase tenés simulacros/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Sacar el pase/ }).getAttribute('href')).toBe('/precios/pagar?plan=pase_alumno&forma=pase&cantidad=1&materia=57')
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('con el código del link cubierto al 100 %: «Tu instituto te regala el pase» y lo canjea', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    pedirJson.mockResolvedValueOnce(resumen({ ok: true, texto: 'INST-27', porcentaje: 100 }, true))
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    expect(await screen.findByText('Tu instituto te regala el pase de esta materia.')).toBeTruthy()
    // El resumen se pidió al servidor con el código normalizado y la materia.
    expect(JSON.parse(String(pedirJson.mock.calls[0][1].body))).toMatchObject({ plan: 'pase_alumno', materia: 57, codigo: 'INST-27' })

    const asignar = vi.fn()
    Object.defineProperty(window, 'location', { value: { assign: asignar }, writable: true })
    pedirJson.mockResolvedValueOnce({ data: { url: '/autodidacta/57' } })
    fireEvent.click(screen.getByRole('button', { name: 'Activar mi pase' }))
    await waitFor(() => expect(asignar).toHaveBeenCalledWith('/autodidacta/57'))
    expect(pedirJson.mock.calls[1][0]).toBe('/api/pagos/checkout')
    expect(JSON.parse(String(pedirJson.mock.calls[1][1].body)).codigo).toBe('INST-27')
  })

  it('con un código parcial: dice el porcentaje y lleva al pago con el código puesto', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    pedirJson.mockResolvedValueOnce(resumen({ ok: true, texto: 'INST-27', porcentaje: 50 }))
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    expect(await screen.findByText('Tu código te cubre el 50 % del pase.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver el pago con mi código' }).getAttribute('href')).toContain('&codigo=INST-27')
    expect(screen.queryByText(/te regala/)).toBeNull()
  })

  it('con un código que no sirve: lo dice y deja el botón de siempre', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'VIEJO-1')
    pedirJson.mockResolvedValueOnce(resumen({ ok: false, texto: 'VIEJO-1', motivo: 'Ese código venció.' }))
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    expect(await screen.findByText('Ese código venció.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Sacar el pase' })).toBeTruthy()
  })

  it('BI7b · un 100 % que el servidor no puede canjear no dice «te cubre el 100 %»', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    pedirJson.mockResolvedValueOnce(resumen({ ok: true, texto: 'INST-27', porcentaje: 100 }, false))
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    await vaciarPromesas()
    expect(screen.queryByText(/te cubre el 100/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Sacar el pase' })).toBeTruthy()
  })

  it('si el canje falla, muestra el motivo del servidor', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    pedirJson.mockResolvedValueOnce(resumen({ ok: true, texto: 'INST-27', porcentaje: 100 }, true))
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    await screen.findByText('Tu instituto te regala el pase de esta materia.')
    pedirJson.mockResolvedValueOnce({ error: 'Ese código ya se usó todas las veces que se podía.' })
    fireEvent.click(screen.getByRole('button', { name: 'Activar mi pase' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/ya se usó todas las veces/)
  })
})

describe('PaseConCodigo · LS377 · volver atrás', () => {
  it('si la página vuelve del caché con «Activando…» puesto, el botón se destraba', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    pedirJson.mockResolvedValueOnce(resumen({ ok: true, texto: 'INST-27', porcentaje: 100 }, true))
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    const boton = await screen.findByRole('button', { name: 'Activar mi pase' })
    pedirJson.mockReturnValueOnce(new Promise(() => {})) // el canje no responde: la página «se fue»
    fireEvent.click(boton)
    await waitFor(() => expect(screen.getByRole('button', { name: /Activando/ })).toBeTruthy())
    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })
    expect((screen.getByRole('button', { name: 'Activar mi pase' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('PaseConCodigo · BX4: el código del link que no existe', () => {
  it('no dice «Revisá cómo lo escribiste» (no lo escribió): dice que el código del link no es válido', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'NOEXISTE')
    pedirJson.mockResolvedValueOnce(resumen({ ok: false, texto: 'NOEXISTE', motivo: 'Ese código no existe. Revisá cómo lo escribiste.' }))
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    expect(await screen.findByText('El código del link no es válido. Pedile otro a tu profe.')).toBeTruthy()
    expect(screen.queryByText(/Revisá cómo lo escribiste/)).toBeNull()
  })
  it('otros motivos (vencido) se dicen como siempre', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'VIEJO')
    pedirJson.mockResolvedValueOnce(resumen({ ok: false, texto: 'VIEJO', motivo: 'Ese código venció.' }))
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    expect(await screen.findByText('Ese código venció.')).toBeTruthy()
  })
})

describe('C534 · el pase dice hasta cuándo vale', () => {
  it.each([
    ['con el examen por delante', 5, 'Con el pase tenés simulacros y seguís practicando hasta 7 días después de tu examen.'],
    ['sin fecha', null, 'Con el pase tenés simulacros y seguís practicando por 7 días. Si ponés la fecha del examen, vale hasta 7 días después.'],
    ['el día del examen', 0, 'Con el pase tenés simulacros y seguís practicando por 7 días.'],
  ])('%s', (_caso, dias, texto) => {
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={dias} />)
    expect(screen.getByText(texto)).toBeTruthy()
    expect(screen.queryByText(/todo hasta tu examen/)).toBeNull()
  })
})

describe('PaseConCodigo · ux76, el pase sin venderse', () => {
  it('no ofrece sacarlo ni lo explica: queda el camino para un código escrito', () => {
    const { container } = render(<PaseConCodigo materiaId={57} textoDelPase={null} dias={5} />)
    expect(container.textContent).toBe('Tengo un código')
    expect(screen.getByRole('link', { name: 'Tengo un código' }).getAttribute('href')).toBe('/precios/pagar?plan=pase_alumno&forma=pase&cantidad=1&materia=57')
  })
  it('con el texto de que no se puede pagar, lo muestra', () => {
    render(<PaseConCodigo materiaId={57} textoDelPase={null} sinCobro="Todavía no se puede pagar desde acá." dias={5} />)
    expect(screen.getByText('Todavía no se puede pagar desde acá.')).toBeTruthy()
  })
  it('con un código del link que no sirve, dice el motivo', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'VIEJO-1')
    pedirJson.mockResolvedValueOnce(resumen({ ok: false, texto: 'VIEJO-1', motivo: 'Ese código venció.' }))
    render(<PaseConCodigo materiaId={57} textoDelPase={null} dias={5} />)
    expect(await screen.findByText('Ese código venció.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Tengo un código' })).toBeTruthy()
  })
  it('con un código del 100 % no dice que no se puede pagar', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    pedirJson.mockResolvedValueOnce(resumen({ ok: true, texto: 'INST-27', porcentaje: 100 }, true))
    render(<PaseConCodigo materiaId={57} textoDelPase={null} sinCobro="Todavía no se puede pagar desde acá." dias={5} />)
    await screen.findByRole('button')
    expect(screen.queryByText('Todavía no se puede pagar desde acá.')).toBeNull()
    expect(screen.queryByText('Tengo un código')).toBeNull()
  })
})
