// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FeedbackButton } from './feedback-button'
import { REPORTAR } from '@/lib/textos'
import { anunciarCapa, anunciarControlEnPantalla } from '@/lib/reserva-del-reporte'
import { CLAVE_ALGO_NO_ANDUVO, EVENTO_ABRIR_REPORTE, MS_DE_LA_PILDORA, MS_DE_LA_PILDORA_REDUCIDA } from '@/lib/algo-no-anduvo'

let reducido = false
vi.mock('next/navigation', () => ({ usePathname: () => '/materias' }))
vi.mock('framer-motion', async (original) => {
  const real = await original<typeof import('framer-motion')>()
  return { ...real, useReducedMotion: () => reducido }
})

const PILDORA = '¿Algo no anduvo? Contanos acá'

beforeEach(() => {
  window.localStorage.clear()
  reducido = false
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const disparador = () => document.querySelector('button[aria-controls]') as HTMLButtonElement

describe('AM6 · el botón de reportar se encuentra', () => {
  it('la primera vez entra como píldora con el texto y a los 3 s queda el círculo', () => {
    render(<FeedbackButton />)
    expect(screen.getByText(PILDORA)).toBeTruthy()
    expect(window.localStorage.getItem(CLAVE_ALGO_NO_ANDUVO)).toBe('1')
    act(() => {
      vi.advanceTimersByTime(MS_DE_LA_PILDORA + 50)
    })
    expect(screen.queryByText(PILDORA)).toBeNull()
    expect(disparador()).toBeTruthy()
  })

  it('la segunda vez es el círculo directo', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    expect(screen.queryByText(PILDORA)).toBeNull()
    expect(screen.queryByText('Algo no anduvo')).toBeNull()
  })

  it('con el puntero se despliega el texto y al salir se achica', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.pointerEnter(disparador(), { pointerType: 'mouse' })
    expect(screen.getByText('Algo no anduvo')).toBeTruthy()
    fireEvent.pointerLeave(disparador(), { pointerType: 'mouse' })
    expect(screen.queryByText('Algo no anduvo')).toBeNull()
  })

  it('un toque en el celular no deja el texto desplegado', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.pointerEnter(disparador(), { pointerType: 'touch' })
    expect(screen.queryByText('Algo no anduvo')).toBeNull()
  })

  it('con el foco del teclado se despliega; con foco de mouse, no', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const matches = vi.spyOn(HTMLElement.prototype, 'matches')
    matches.mockImplementation(() => false)
    render(<FeedbackButton />)
    fireEvent.focus(disparador())
    expect(screen.queryByText('Algo no anduvo')).toBeNull()
    matches.mockImplementation((q: string) => q === ':focus-visible')
    fireEvent.focus(disparador())
    expect(screen.getByText('Algo no anduvo')).toBeTruthy()
    fireEvent.blur(disparador())
    expect(screen.queryByText('Algo no anduvo')).toBeNull()
  })

  it('el nombre accesible contiene el texto visible', () => {
    render(<FeedbackButton />)
    expect(screen.getByRole('button', { name: PILDORA })).toBeTruthy()
  })

  it('el temporizador de los 3 s no se reinicia si cambia el movimiento reducido', () => {
    const { rerender } = render(<FeedbackButton />)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    reducido = true
    rerender(<FeedbackButton />)
    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(screen.queryByText(PILDORA)).toBeNull()
  })

  it('al desmontar se limpia el temporizador', () => {
    const limpiar = vi.spyOn(window, 'clearTimeout')
    const { unmount } = render(<FeedbackButton />)
    unmount()
    expect(limpiar).toHaveBeenCalled()
    expect(() => vi.advanceTimersByTime(MS_DE_LA_PILDORA * 2)).not.toThrow()
  })

  it('con el almacenamiento roto no explota y cuenta como primera vez', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    expect(() => render(<FeedbackButton />)).not.toThrow()
    expect(screen.getByText(PILDORA)).toBeTruthy()
  })

  it('con movimiento reducido la píldora no se achica a los 3 s, pero sí pasa al círculo a los 6 s', () => {
    reducido = true
    render(<FeedbackButton />)
    act(() => {
      vi.advanceTimersByTime(MS_DE_LA_PILDORA + 500)
    })
    expect(screen.getByText(PILDORA)).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(MS_DE_LA_PILDORA_REDUCIDA)
    })
    expect(screen.queryByText(PILDORA)).toBeNull()
  })

  it('con movimiento reducido, el primer toque o scroll la pasa al círculo', () => {
    reducido = true
    render(<FeedbackButton />)
    expect(screen.getByText(PILDORA)).toBeTruthy()
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    expect(screen.queryByText(PILDORA)).toBeNull()
  })

  it('la píldora y el rótulo dicen lo mismo: «Algo no anduvo»', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.pointerEnter(disparador(), { pointerType: 'mouse' })
    expect(PILDORA.startsWith('¿Algo no anduvo?')).toBe(true)
    expect(screen.getByText('Algo no anduvo')).toBeTruthy()
  })

  it('el formulario se abre con un toque', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.click(disparador())
    const panel = screen.getByRole('dialog', { name: 'Reportar un problema' })
    // LS451: el nombre sale del título visible y la descripción, del texto de abajo.
    expect(document.getElementById(panel.getAttribute('aria-labelledby')!)?.textContent).toBe('Reportar un problema')
    expect(document.getElementById(panel.getAttribute('aria-describedby')!)?.textContent).toMatch(/Lo leemos a mano/)
    expect(screen.getByLabelText('Descripción del problema')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enviar reporte' })).toBeTruthy()
  })

  it('el formulario se envía como antes', async () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    vi.stubGlobal('fetch', fetchMock)
    render(<FeedbackButton />)
    fireEvent.click(disparador())
    fireEvent.change(screen.getByLabelText('Descripción del problema'), { target: { value: 'Se trabó' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/feedback', expect.objectContaining({ method: 'POST' }))
    expect(screen.getByText('Gracias. Quedó registrado.')).toBeTruthy()
  })
})

describe('LS184 · tokens del sistema', () => {
  const SUELTAS = /\btext-xs\b|\brounded-(xl|2xl|3xl)\b|\bbg-card\b|\bbg-primary\b|\bbg-secondary\b|\bborder-border\b|\btext-primary\b|\bbg-background\b|text-\[\d+px\]/

  it('el panel abierto y el botón no traen tamaños, radios ni colores sueltos', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const { container } = render(<FeedbackButton />)
    fireEvent.click(disparador())
    expect(container.innerHTML).not.toMatch(SUELTAS)
  })

  it('la «X» de cerrar mide al menos 44 px (min-h-11 y min-w-11) y la pantalla de «Gracias» también', async () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }))
    const { container } = render(<FeedbackButton />)
    fireEvent.click(disparador())
    expect(screen.getAllByRole('button', { name: REPORTAR.cerrar })[0].className).toMatch(/min-h-11/)
    expect(screen.getAllByRole('button', { name: REPORTAR.cerrar })[0].className).toMatch(/min-w-11/)
    fireEvent.change(screen.getByLabelText('Descripción del problema'), { target: { value: 'Se trabó' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))
    })
    expect(screen.getByText('Cerrar', { selector: 'button' }).className).toMatch(/min-h-11/)
    expect(container.innerHTML).not.toMatch(SUELTAS)
  })
})

describe('LS412 · el error del reporte es del campo', () => {
  it('enviar vacío (con Enter en el formulario): el error queda unido a la descripción y el foco va a ella', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.click(disparador())
    const campo = screen.getByLabelText('Descripción del problema') as HTMLTextAreaElement
    expect(campo.getAttribute('aria-required')).toBe('true')
    expect(campo.getAttribute('aria-invalid')).toBeNull()
    campo.blur()
    fireEvent.submit(campo.closest('form') as HTMLFormElement)
    const aviso = screen.getByRole('alert')
    expect(aviso.textContent).toBe('Contanos qué pasó antes de enviar.')
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(campo.getAttribute('aria-describedby')).toBe(aviso.id)
    expect(document.activeElement).toBe(campo)
  })
})

describe('LS400 · el foco en el panel de reportar', () => {
  const abrir = () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    disparador().focus()
    fireEvent.click(disparador())
  }

  it('al abrir, el foco entra en el campo; Escape cierra y vuelve al botón que lo abrió', () => {
    abrir()
    expect(document.activeElement).toBe(screen.getByLabelText('Descripción del problema'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.activeElement).toBe(disparador())
  })

  it('al enviar, el foco pasa al botón «Cerrar» del «Gracias» (no se pierde en <body>) y cerrar lo devuelve al botón', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }))
    abrir()
    fireEvent.change(screen.getByLabelText('Descripción del problema'), { target: { value: 'Se trabó' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))
    })
    const cerrar = screen.getByText('Cerrar', { selector: 'button' })
    expect(document.activeElement).toBe(cerrar)
    fireEvent.click(cerrar)
    expect(document.activeElement).toBe(disparador())
  })
})

describe('LS477 · Escape y el texto que aparece al pasar el puntero o al enfocar (WCAG 1.4.13)', () => {
  it('Escape achica el rótulo desplegado sin mover el mouse, y no vuelve hasta que el puntero salga y entre', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.pointerEnter(disparador(), { pointerType: 'mouse' })
    expect(screen.getByText('Algo no anduvo')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByText('Algo no anduvo')).toBeNull()
    // El puntero sigue encima: no hay un pointerenter nuevo, así que no se vuelve a desplegar.
    expect(screen.queryByText('Algo no anduvo')).toBeNull()
    fireEvent.pointerLeave(disparador(), { pointerType: 'mouse' })
    fireEvent.pointerEnter(disparador(), { pointerType: 'mouse' })
    expect(screen.getByText('Algo no anduvo')).toBeTruthy()
  })

  it('Escape también descarta la píldora de la primera vez', () => {
    render(<FeedbackButton />)
    expect(screen.getByText(PILDORA)).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByText(PILDORA)).toBeNull()
  })

  it('el Escape que descartó el rótulo no sigue de largo: queda con defaultPrevented para que el cuestionario no abra «¿Salís?»', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.pointerEnter(disparador(), { pointerType: 'mouse' })
    const seguido = fireEvent.keyDown(document, { key: 'Escape', cancelable: true })
    expect(seguido).toBe(false)
  })

  it('sin rótulo desplegado, Escape no se consume (lo usan otras capas)', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    expect(fireEvent.keyDown(document, { key: 'Escape', cancelable: true })).toBe(true)
  })

  it('el rótulo no desaparece mientras el puntero está encima (sólo Escape o salir lo descartan)', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.pointerEnter(disparador(), { pointerType: 'mouse' })
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(screen.getByText('Algo no anduvo')).toBeTruthy()
  })
})

describe('LS477 · el panel de reportar y una capa modal encima', () => {
  it('con un diálogo de Radix abierto encima, Escape cierra el diálogo y no el panel', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    disparador().focus()
    fireEvent.click(disparador())
    const modal = document.createElement('div')
    modal.setAttribute('role', 'dialog')
    modal.setAttribute('data-state', 'open')
    document.body.appendChild(modal)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(disparador().getAttribute('aria-expanded')).toBe('true')
    modal.remove()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(disparador().getAttribute('aria-expanded')).toBe('false')
  })
})

describe('COM9f · el reporte pedido desde el control del cuestionario', () => {
  it('abre el formulario y, al cerrarlo, el foco vuelve al control que lo pidió (no al flotante)', async () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const { ReportarDesdeElCuestionario } = await import('./reportar-desde-el-cuestionario')
    render(
      <>
        <ReportarDesdeElCuestionario />
        <FeedbackButton />
      </>,
    )
    const control = document.querySelector('[data-reportar-en-el-cuestionario]') as HTMLButtonElement
    expect(control.getAttribute('aria-label')).toBe(REPORTAR.abrir)
    control.focus()
    act(() => {
      control.click()
    })
    expect(disparador().getAttribute('aria-expanded')).toBe('true')
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(disparador().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(control)
  })

  it('con el flotante, el foco sigue volviendo al flotante', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    act(() => {
      disparador().click()
    })
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(document.activeElement).toBe(disparador())
  })
})

describe('EQC1.6 · en el cuestionario no hay botón flotante: el reporte se pide desde la capa', () => {
  afterEach(() => act(() => anunciarCapa(false)))
  const flotante = () => document.querySelector('[data-recorrido="reportar"]')

  it('con la capa montada no se dibuja, y al desmontarse vuelve', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    act(() => anunciarCapa(true))
    expect(flotante()).toBeNull()
    act(() => anunciarCapa(false))
    expect(flotante()).not.toBeNull()
  })

  it('el pedido desde la capa abre el mismo formulario, y al cerrar el foco vuelve a quien lo pidió', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    act(() => anunciarCapa(true))
    render(<><button type="button">control</button><FeedbackButton /></>)
    const control = screen.getByText('control')
    act(() => void window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_REPORTE, { detail: { volverA: control } })))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(flotante()).toBeNull()
    act(() => void fireEvent.keyDown(document, { key: 'Escape' }))
    expect(document.activeElement).toBe(control)
  })
})

describe('COM9g · el panel del reporte con la capa del cuestionario abierta', () => {
  const conCapa = () => {
    const capa = document.createElement('div')
    capa.setAttribute('data-capa-del-cuestionario', '')
    capa.setAttribute('role', 'dialog')
    capa.setAttribute('aria-modal', 'true')
    const control = document.createElement('button')
    control.setAttribute('data-reportar-en-el-cuestionario', '')
    capa.appendChild(control)
    document.body.appendChild(capa)
    return { capa, control }
  }
  const panel = () => document.querySelector('[role="dialog"][aria-labelledby]') as HTMLElement

  it('el panel es modal, la capa queda inerte y Tab da la vuelta dentro del panel', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const { capa } = conCapa()
    render(<FeedbackButton />)
    act(() => {
      disparador().click()
    })
    expect(panel().getAttribute('aria-modal')).toBe('true')
    expect(capa.hasAttribute('inert')).toBe(true)
    const ultimo = panel().querySelector('button[type="submit"]') as HTMLButtonElement
    ultimo.removeAttribute('disabled')
    ultimo.focus()
    // jsdom no dibuja: se da por visible lo que tenga cajas.
    const primero = panel().querySelector('button') as HTMLButtonElement
    const anterior = HTMLElement.prototype.getClientRects
    HTMLElement.prototype.getClientRects = function () { return [{}] as unknown as DOMRectList }
    try {
      const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      act(() => {
        document.dispatchEvent(e)
      })
    } finally {
      HTMLElement.prototype.getClientRects = anterior
    }
    expect(document.activeElement).toBe(primero)
    capa.remove()
  })

  it('al cerrar la capa deja de ser inerte y el foco vuelve al control que lo pidió', async () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const { capa, control } = conCapa()
    render(<FeedbackButton />)
    control.focus()
    act(() => {
      window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_REPORTE, { detail: { volverA: control } }))
    })
    expect(capa.hasAttribute('inert')).toBe(true)
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(capa.hasAttribute('inert')).toBe(false)
    expect(document.activeElement).toBe(control)
    capa.remove()
  })

  it('con un diálogo de Radix encima, Escape no cierra el panel ni suelta la capa', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const { capa } = conCapa()
    render(<FeedbackButton />)
    act(() => {
      disparador().click()
    })
    const radix = document.createElement('div')
    radix.setAttribute('role', 'dialog')
    radix.setAttribute('data-state', 'open')
    document.body.appendChild(radix)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(disparador().getAttribute('aria-expanded')).toBe('true')
    expect(capa.hasAttribute('inert')).toBe(true)
    radix.remove()
    capa.remove()
  })

  it('sin la capa, el panel no es modal y no marca nada como inerte', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    act(() => {
      disparador().click()
    })
    expect(panel().hasAttribute('aria-modal')).toBe(false)
    expect(document.querySelector('[inert]')).toBeNull()
  })
})

describe('EQC8.5 · una pantalla con su propio control de reporte', () => {
  it('mientras está montada no hay flotante; el pedido abre el panel sin volverlo modal', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    let soltar = () => {}
    act(() => { soltar = anunciarControlEnPantalla() })
    expect(document.querySelector('[data-recorrido="reportar"]')).toBeNull()
    act(() => void window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_REPORTE, { detail: {} })))
    expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBeNull()
    act(() => soltar())
    expect(document.querySelector('[data-recorrido="reportar"]')).not.toBeNull()
  })
})

describe('EQC14.3 · el foco al enviar el reporte', () => {
  const enviar = async (respuesta: unknown) => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta))
    render(<FeedbackButton />)
    fireEvent.click(disparador())
    fireEvent.change(screen.getByLabelText('Descripción del problema'), { target: { value: 'Se trabó' } })
    const boton = screen.getByRole('button', { name: 'Enviar reporte' })
    boton.focus()
    await act(async () => {
      fireEvent.click(boton)
    })
  }

  it('si falla, vuelve al texto', async () => {
    await enviar({ ok: false, json: async () => ({}) })
    expect(document.activeElement).toBe(screen.getByLabelText('Descripción del problema'))
  })

  it('si sale bien, «Cerrar» queda descripto por el «Gracias»', async () => {
    await enviar({ ok: true, json: async () => ({}) })
    const cerrar = screen.getByText('Cerrar', { selector: 'button' })
    const descripcion = document.getElementById(cerrar.getAttribute('aria-describedby') ?? '')
    expect(descripcion?.textContent).toContain('Gracias')
  })
})
