// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { ResumenDePago } from './resumen-de-pago'
import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'
import { PAGAR as T } from '@/lib/textos'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn() }))
const pedirMock = vi.mocked(pedirJson)

const pedido = (cantidad: number): PedidoDePago => ({ plan: 'particular', forma: 'mensual', cantidad }) as PedidoDePago

afterEach(() => {
  cleanup()
  // CK5 · `clearAllMocks` borra las llamadas pero no la cola de `mockResolvedValueOnce` ni `mockResolvedValue`: `mockReset` sí, y ningún test hereda una respuesta ajena.
  pedirMock.mockReset()
})

describe('ResumenDePago: el efecto del resumen', () => {
  it('pide una vez, y no vuelve a pedir si el padre pasa un pedido nuevo con los mismos datos', async () => {
    pedirMock.mockResolvedValue({ error: 'x' } as never)
    const { rerender } = render(<ResumenDePago pedido={pedido(2)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(1))
    rerender(<ResumenDePago pedido={pedido(2)} />)
    rerender(<ResumenDePago pedido={pedido(2)} />)
    expect(pedirMock).toHaveBeenCalledTimes(1)
  })

  it('vuelve a pedir, con el pedido nuevo, cuando cambia la clave', async () => {
    pedirMock.mockResolvedValue({ error: 'x' } as never)
    const { rerender } = render(<ResumenDePago pedido={pedido(2)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(1))
    rerender(<ResumenDePago pedido={pedido(3)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(2))
    const cuerpo = JSON.parse((pedirMock.mock.calls[1][1] as { body: string }).body)
    expect(cuerpo.cantidad).toBe(3)
  })
})

describe('ResumenDePago · LS118b · la región viva existe antes del resultado del código', () => {
  it('la región está desde el primer render, vacía, y el resultado del código entra en ese mismo nodo', async () => {
    pedirMock.mockResolvedValueOnce({ error: 'x' } as never)
    const { container } = render(<ResumenDePago pedido={pedido(2)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(1))
    const region = container.querySelector('form [role="status"]') as HTMLElement
    expect(region).toBeTruthy()
    expect(region.textContent).toBe('')
    // LS118b2 · Tailwind 4 pone el margen del `space-y` en todo hijo que no es el último: una región vacía y última se lo sumaría al hermano anterior. El contenedor usa flex + gap (la región absoluta no cuenta).
    expect(region.parentElement?.className).not.toMatch(/space-y/)
    expect(region.parentElement?.className).toMatch(/flex-col/)
    // LS130b · El `label` (inline) no se estira a todo el ancho en el flex-col: mide lo que su texto, como antes.
    expect(container.querySelector('label[for="codigo"]')?.className).toContain('self-start')
    pedirMock.mockResolvedValueOnce({ data: { cobro: { descripcion: 'Particular', montoLista: 20000, monto: 20000, dias: 30 }, codigo: { ok: false, motivo: 'no_existe' } } } as never)
    fireEvent.change(container.querySelector('#codigo') as HTMLInputElement, { target: { value: 'NOEXISTE' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => expect(region.textContent).not.toBe(''))
    expect(container.querySelector('form [role="status"]')).toBe(region)
  })
})

describe('ResumenDePago · BO2 · la declaración al pagar el pase', () => {
  const pase = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 } as PedidoDePago
  const conCobro = (extra: object) => ({ data: { conCheckout: true, cobro: { descripcion: 'Pase', montoLista: 6000, monto: 6000, dias: 0, pedido: pase }, codigo: null, ...extra } }) as never

  it('con un pago real: pide «Soy mayor de 18 o un adulto responsable paga» y el botón espera la tilde', async () => {
    pedirMock.mockResolvedValue(conCobro({}))
    const { container, findByText } = render(<ResumenDePago pedido={pase} />)
    const boton = (await findByText('Pagar con Mercado Pago')).closest('button') as HTMLButtonElement
    expect(container.textContent).toContain('Soy mayor de 18 o un adulto responsable paga.')
    expect(boton.disabled).toBe(true)
    fireEvent.click(container.querySelector('[data-declaracion-adulto] input') as HTMLInputElement)
    expect(boton.disabled).toBe(false)
  })

  it('el código al 100 % (canje) no es un pago: no pide la declaración', async () => {
    pedirMock.mockResolvedValue(conCobro({ canje: true, cobro: { descripcion: 'Pase', montoLista: 6000, monto: 0, dias: 0, pedido: pase } }))
    const { container, findByText } = render(<ResumenDePago pedido={pase} />)
    await findByText('Activar mi pase')
    expect(container.querySelector('[data-declaracion-adulto]')).toBeNull()
  })

  it('el plan docente no la pide', async () => {
    pedirMock.mockResolvedValue(conCobro({ cobro: { descripcion: 'Particular', montoLista: 20000, monto: 20000, dias: 30, pedido: pedido(1) } }))
    const { container, findByText } = render(<ResumenDePago pedido={pedido(1)} />)
    const boton = (await findByText('Pagar con Mercado Pago')).closest('button') as HTMLButtonElement
    expect(container.querySelector('[data-declaracion-adulto]')).toBeNull()
    expect(boton.disabled).toBe(false)
  })

  it('al pagar manda declaracionAdulto: true al checkout', async () => {
    pedirMock.mockResolvedValueOnce(conCobro({}))
    const { container, findByText } = render(<ResumenDePago pedido={pase} />)
    await findByText('Pagar con Mercado Pago')
    fireEvent.click(container.querySelector('[data-declaracion-adulto] input') as HTMLInputElement)
    pedirMock.mockResolvedValueOnce({ error: 'x' } as never)
    fireEvent.click((await findByText('Pagar con Mercado Pago')).closest('button') as HTMLButtonElement)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse((pedirMock.mock.calls[1][1] as { body: string }).body)).toMatchObject({ declaracionAdulto: true })
  })

  it('sin checkout (pago a mano): la casilla también aparece y el enlace queda deshabilitado hasta tildarla', async () => {
    pedirMock.mockResolvedValue({ data: { conCheckout: false, cobro: { descripcion: 'Pase', montoLista: 6000, monto: 6000, dias: 0, pedido: pase }, codigo: null, manual: { link: null, whatsapp: 'https://wa.me/549110000?text=hola' } } } as never)
    const { container, findByText } = render(<ResumenDePago pedido={pase} />)
    await findByText('Escribile a Mauro')
    expect(container.querySelector('[data-pago-manual] a')).toBeNull()
    expect((container.querySelector('[data-pago-manual] button') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(container.querySelector('[data-declaracion-adulto] input') as HTMLInputElement)
    const enlace = container.querySelector('[data-pago-manual] a') as HTMLAnchorElement
    expect(enlace.getAttribute('href')).toBe('https://wa.me/549110000?text=hola')
  })

  it('sin checkout, el plan docente no pide la casilla y el enlace está activo', async () => {
    pedirMock.mockResolvedValue({ data: { conCheckout: false, cobro: { descripcion: 'Particular', montoLista: 20000, monto: 20000, dias: 30, pedido: pedido(1) }, codigo: null, manual: { link: null, whatsapp: 'https://wa.me/549110000?text=hola' } } } as never)
    const { container, findByText } = render(<ResumenDePago pedido={pedido(1)} />)
    await findByText('Escribile a Mauro')
    expect(container.querySelector('[data-declaracion-adulto]')).toBeNull()
    expect(container.querySelector('[data-pago-manual] a')).not.toBeNull()
  })
})

describe('ResumenDePago · LS412 · el código que no sirve', () => {
  it('queda unido al campo (aria-invalid + aria-describedby al motivo), con foco, y desaparece con un código que sí sirve', async () => {
    pedirMock.mockResolvedValueOnce({ error: 'x' } as never)
    const { container } = render(<ResumenDePago pedido={pedido(2)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(1))
    const campo = container.querySelector('#codigo') as HTMLInputElement
    expect(campo.getAttribute('aria-invalid')).toBe('false')
    pedirMock.mockResolvedValueOnce({ data: { cobro: { descripcion: 'Particular', montoLista: 20000, monto: 20000, dias: 30 }, codigo: { ok: false, motivo: 'Ese código no existe.' } } } as never)
    fireEvent.change(campo, { target: { value: 'NOEXISTE' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('true'))
    expect(document.getElementById(campo.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Ese código no existe.')
    // CK5 · El foco lo pone otro `useEffect` (después del que pinta `aria-invalid`): se espera lo que se afirma, no se lo lee en el mismo tick.
    await waitFor(() => expect(document.activeElement).toBe(campo))
    pedirMock.mockResolvedValueOnce({ data: { cobro: { descripcion: 'Particular', montoLista: 20000, monto: 20000, dias: 30 }, codigo: { ok: true, texto: 'BUENO', porcentaje: 10 } } } as never)
    fireEvent.change(campo, { target: { value: 'BUENO' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('false'))
  })
})

describe('ResumenDePago · LS377 · volver atrás desde Mercado Pago', () => {
  it('si la página vuelve del caché con «Te llevamos…» puesto, el botón de pagar se destraba', async () => {
    pedirMock.mockResolvedValueOnce({ data: { conCheckout: true, cobro: { descripcion: 'Particular', montoLista: 20000, monto: 20000, dias: 30, pedido: pedido(1) }, codigo: null } } as never)
    const { findByText, getByText } = render(<ResumenDePago pedido={pedido(1)} />)
    const boton = (await findByText('Pagar con Mercado Pago')).closest('button') as HTMLButtonElement
    pedirMock.mockReturnValueOnce(new Promise(() => {}) as never) // el checkout nunca responde: la página «se fue»
    fireEvent.click(boton)
    await waitFor(() => expect(getByText('Te llevamos a Mercado Pago…').closest('button')?.disabled).toBe(true))
    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })
    expect((getByText('Pagar con Mercado Pago').closest('button') as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('ResumenDePago · COM3 · el beneficio del instituto', () => {
  const resumen = (extra: Record<string, unknown>) => ({
    data: { cobro: { descripcion: 'Pase por materia', montoLista: 1000, monto: 800, descuentoInstituto: 25 }, codigo: null, conCheckout: true, manual: null, canje: false, descuentoInstituto: 25, ...extra },
  })

  it('muestra la línea del beneficio con el porcentaje y lo que se descuenta', async () => {
    pedirMock.mockResolvedValue(resumen({}) as never)
    const { container } = render(<ResumenDePago pedido={{ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 }} />)
    await waitFor(() => expect(container.querySelector('[data-beneficio-instituto]')).toBeTruthy())
    const linea = container.querySelector('[data-beneficio-instituto]') as HTMLElement
    expect(linea.textContent).toContain('Beneficio para estudiantes de tu instituto: 25 % off')
    expect(linea.textContent).toContain('200')
    expect(container.querySelector('[data-total]')?.getAttribute('data-total')).toBe('800')
  })

  it('sin beneficio no hay línea', async () => {
    pedirMock.mockResolvedValue(resumen({ descuentoInstituto: null, cobro: { descripcion: 'Pase', montoLista: 1000, monto: 1000, descuentoInstituto: null } }) as never)
    const { container } = render(<ResumenDePago pedido={{ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 }} />)
    await waitFor(() => expect(container.querySelector('[data-total]')).toBeTruthy())
    expect(container.querySelector('[data-beneficio-instituto]')).toBeNull()
  })

  it('el pedido que sale del navegador no lleva ningún descuento', async () => {
    pedirMock.mockResolvedValue(resumen({}) as never)
    render(<ResumenDePago pedido={{ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 }} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalled())
    const cuerpo = JSON.parse((pedirMock.mock.calls[0][1] as { body: string }).body)
    expect(Object.keys(cuerpo).sort()).toEqual(['cantidad', 'codigo', 'forma', 'materia', 'plan'])
  })
})

describe('ResumenDePago · COM3 · monto y código con el beneficio', () => {
  const base = { cobro: { descripcion: 'Pase', montoLista: 1000, monto: 800, descuentoInstituto: 25 }, conCheckout: true, manual: null, canje: false, descuentoInstituto: 25 }
  const PEDIDO_PASE = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 } as PedidoDePago

  it('instituto con un código menor: Pagar habilitado y solo la línea del beneficio (la del código no se dibuja como aplicada)', async () => {
    pedirMock.mockResolvedValue({ data: { ...base, codigo: { ok: false, texto: 'X', motivo: 'No hace falta: tu beneficio es mayor.' } } } as never)
    const { container, getByText } = render(<ResumenDePago pedido={PEDIDO_PASE} codigoInicial="X" />)
    await waitFor(() => expect(container.querySelector('[data-beneficio-instituto]')).toBeTruthy())
    fireEvent.click(container.querySelector('[data-declaracion-adulto] input') as HTMLInputElement)
    const boton = getByText('Pagar con Mercado Pago').closest('button') as HTMLButtonElement
    expect(boton.disabled).toBe(false)
    expect(container.querySelectorAll('[data-beneficio-instituto]')).toHaveLength(1)
    expect(container.textContent).not.toMatch(/X: \d+ % de descuento/)
    expect(container.querySelector('dl')?.textContent).not.toContain('Descuento (')
  })

  it('manda montoEsperado (el monto del resumen) al pagar', async () => {
    pedirMock.mockResolvedValueOnce({ data: { ...base, codigo: null } } as never)
    const { container, getByText } = render(<ResumenDePago pedido={PEDIDO_PASE} />)
    await waitFor(() => expect(container.querySelector('[data-total]')).toBeTruthy())
    fireEvent.click(container.querySelector('[data-declaracion-adulto] input') as HTMLInputElement)
    pedirMock.mockResolvedValueOnce({ error: 'x' } as never)
    fireEvent.click(getByText('Pagar con Mercado Pago'))
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse((pedirMock.mock.calls[1][1] as { body: string }).body).montoEsperado).toBe(800)
  })

  it('con monto_cambio vuelve a pedir el resumen y muestra el texto nuevo', async () => {
    pedirMock.mockResolvedValueOnce({ data: { ...base, codigo: null } } as never)
    const { container, getByText, findByText } = render(<ResumenDePago pedido={PEDIDO_PASE} />)
    await waitFor(() => expect(container.querySelector('[data-total]')).toBeTruthy())
    fireEvent.click(container.querySelector('[data-declaracion-adulto] input') as HTMLInputElement)
    pedirMock.mockResolvedValueOnce({ error: 'cambió', codigo: 'monto_cambio' } as never)
    pedirMock.mockResolvedValueOnce({ data: { ...base, cobro: { ...base.cobro, monto: 1000, descuentoInstituto: null }, descuentoInstituto: null, codigo: null } } as never)
    fireEvent.click(getByText('Pagar con Mercado Pago'))
    await findByText(T.montoCambio)
    await waitFor(() => expect(container.querySelector('[data-total]')?.getAttribute('data-total')).toBe('1000'))
    expect(pedirMock).toHaveBeenCalledTimes(3)
    expect(pedirMock.mock.calls[2][0]).toBe('/api/pagos/resumen')
  })
})
