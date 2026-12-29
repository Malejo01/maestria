// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import { CortasParaRevisar } from './cortas-para-revisar'
import { CORTAS_REVISADAS, CUENTA_EN_LA_NOTA, ENSAYO } from '@/lib/textos'
import { EVENTO_PARA_CORREGIR } from '@/lib/para-corregir'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const base: CortaParaRevisar = {
  respuestaId: 5,
  intentoId: 7,
  assignmentId: 3,
  alumno: 'Ana Ejemplo',
  grupo: '3° A',
  tarea: 'Tarea 1',
  consigna: '¿Qué es la fotosíntesis?',
  respuesta: 'Cuando la planta hace comida con luz',
  aceptadas: ['Proceso por el cual las plantas producen su alimento con luz'],
  estado: 'ia',
  ia: { isCorrect: false, feedback: 'Falta nombrar la luz y el CO2.' },
  correcta: false,
  marca: null,
  respondidaEl: '2026-12-10T10:00:00.000Z',
}
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const servidor = (respuesta: () => Response) => {
  const pedidos: { url: string; cuerpo: Record<string, unknown> }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push({ url, cuerpo: JSON.parse(String(init?.body ?? '{}')) })
    return respuesta()
  }))
  return pedidos
}

describe('BO3b · Respuestas cortas para revisar', () => {
  it('muestra la pregunta, lo que escribió, lo aceptado y la corrección de la IA con su motivo', () => {
    render(<CortasParaRevisar inicial={[base]} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Respuestas cortas para revisar' })).toBeTruthy()
    expect(screen.getByText('1 espera tu revisión')).toBeTruthy()
    expect(screen.getByText('¿Qué es la fotosíntesis?')).toBeTruthy()
    expect(screen.getByText('Cuando la planta hace comida con luz')).toBeTruthy()
    expect(screen.getByText(/Proceso por el cual las plantas/)).toBeTruthy()
    expect(screen.getByText('La dio por mala')).toBeTruthy()
    expect(screen.getByText('Falta nombrar la luz y el CO2.')).toBeTruthy()
  })

  it('sin motivo guardado lo dice; sin corrección de la IA, también', () => {
    render(<CortasParaRevisar inicial={[{ ...base, ia: { isCorrect: false, feedback: null } }, { ...base, respuestaId: 6, estado: 'sin-calificar', ia: null, correcta: null }]} />)
    expect(screen.getByText('La dio por mala')).toBeTruthy()
    expect(screen.getByText('El motivo no quedó guardado.')).toBeTruthy()
    expect(screen.getByText(/La IA no llegó a corregirla/)).toBeTruthy()
  })

  it('BO3d · sin dato de la IA no le atribuye ningún veredicto, ni siquiera lo que decidió la docente', () => {
    const revisada = { ...base, ia: null, estado: 'revisada' as const, correcta: true, marca: { valoracion: 'bien' as const, nota: null, el: 'x' } }
    render(<CortasParaRevisar inicial={[{ ...base, ia: null }, revisada]} />)
    expect(screen.getAllByText('No quedó guardado lo que dijo la IA.')).toHaveLength(2)
    expect(screen.queryByText('La dio por buena')).toBeNull()
    expect(screen.queryByText('La dio por mala')).toBeNull()
  })

  it('viene marcada con lo que dijo la IA; la IA sin corregir, sin nada marcado', () => {
    render(<CortasParaRevisar inicial={[base, { ...base, respuestaId: 6, estado: 'sin-calificar', ia: null, correcta: null }]} />)
    const [a, b] = screen.getAllByRole('article')
    expect((within(a).getByRole('radio', { name: 'Mal' }) as HTMLInputElement).checked).toBe(true)
    expect(within(b).getAllByRole('radio').every((r) => !(r as HTMLInputElement).checked)).toBe(true)
  })

  it('BO3d · el «Listo: …» desaparece si se vuelve a cambiar la valoración o la nota', async () => {
    servidor(() => json({ ok: true, nota: 7.5 }))
    render(<CortasParaRevisar inicial={[base]} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Parcial (suma una parte)' }))
    fireEvent.click(screen.getByRole('button', { name: /Guardar revisión/ }))
    expect(await screen.findByText(/quedó en 7,5 sobre 10/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Bien' }))
    expect(screen.queryByText(/quedó en/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Guardar revisión/ }))
    expect(await screen.findByText(/quedó en/)).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: /Nota para el alumno/ }), { target: { value: 'otra' } })
    expect(screen.queryByText(/quedó en/)).toBeNull()
  })

  it('sin elegir Bien, Mal o Parcial no manda nada, avisa y lleva el foco a las opciones', async () => {
    const pedidos = servidor(() => json({ ok: true, nota: 5 }))
    render(<CortasParaRevisar inicial={[{ ...base, estado: 'sin-calificar', ia: null, correcta: null }]} />)
    fireEvent.click(screen.getByRole('button', { name: /Guardar revisión/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('Elegí Bien, Mal o Parcial.')
    expect(pedidos).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('radio')[0]))
  })

  it('Parcial con una nota: manda la valoración y la nota, y se ve el resultado en el momento', async () => {
    const pedidos = servidor(() => json({ ok: true, valoracion: 'parcial', nota: 7.5 }))
    render(<CortasParaRevisar inicial={[base]} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Parcial (suma una parte)' }))
    fireEvent.change(screen.getByRole('textbox', { name: /Nota para el alumno/ }), { target: { value: 'Casi: faltó la luz.' } })
    fireEvent.click(screen.getByRole('button', { name: /Guardar revisión/ }))
    expect(await screen.findByText('Listo: el intento de Ana Ejemplo quedó en 7,5 sobre 10.')).toBeTruthy()
    expect(pedidos[0].url).toBe('/api/teacher/correcciones/cortas')
    expect(pedidos[0].cuerpo).toEqual({ respuestaId: 5, valoracion: 'parcial', nota: 'Casi: faltó la luz.', puntaje: 0.5 })
    // Pasa a «revisada» y deja de esperar.
    expect(screen.getByText('Revisada por vos: Parcial')).toBeTruthy()
    expect(screen.getByText('Hoy suma la mitad de la pregunta.')).toBeTruthy()
    expect(screen.queryByText('1 espera tu revisión')).toBeNull()
  })

  it('un fallo del servidor se dice y no cambia la tarjeta', async () => {
    servidor(() => json({ error: 'x' }, 500))
    render(<CortasParaRevisar inicial={[base]} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Bien' }))
    fireEvent.click(screen.getByRole('button', { name: /Guardar revisión/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('No se pudo guardar la revisión. Probá de nuevo.')
    expect(screen.queryByText(/Revisada por vos/)).toBeNull()
    expect(screen.getByText('1 espera tu revisión')).toBeTruthy()
  })

  it('las regiones con aviso existen desde el principio (para que se anuncien)', async () => {
    servidor(() => json({ ok: true, nota: 10 }))
    render(<CortasParaRevisar inicial={[base]} />)
    const estado = document.querySelector('[data-aviso-de-revision]')!
    expect(estado.getAttribute('role')).toBe('status')
    expect(estado.textContent).toBe('')
    fireEvent.click(screen.getByRole('radio', { name: 'Bien' }))
    fireEvent.click(screen.getByRole('button', { name: /Guardar revisión/ }))
    await waitFor(() => expect(estado.textContent).toContain('quedó en 10 sobre 10'))
    expect(document.querySelector('[data-aviso-de-revision]')).toBe(estado)
  })

  it('una ya revisada se puede cambiar: viene con la valoración de la docente y su nota', () => {
    render(<CortasParaRevisar inicial={[{ ...base, estado: 'revisada', correcta: true, marca: { valoracion: 'parcial', nota: 'Casi.', el: 'x' } }]} />)
    expect(screen.getByText('Revisada por vos: Parcial')).toBeTruthy()
    expect((screen.getByRole('radio', { name: 'Parcial (suma una parte)' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('textbox', { name: /Nota para el alumno/ }) as HTMLTextAreaElement).value).toBe('Casi.')
  })

  it('sin nada para revisar: estado vacío; sin poder leerlas: lo dice', () => {
    const { unmount } = render(<CortasParaRevisar inicial={[]} />)
    expect(screen.getByText('No hay respuestas cortas para revisar')).toBeTruthy()
    unmount()
    render(<CortasParaRevisar inicial={[]} disponible={false} />)
    expect(screen.getByText(/No se pudieron leer las respuestas cortas/)).toBeTruthy()
  })
})

describe('CE3 · agrupadas por pregunta', () => {
  const ana = { ...base, respuestaId: 11, alumno: 'Ana Gómez' }
  const bruno = { ...base, respuestaId: 12, alumno: 'Bruno Ledesma', ia: { isCorrect: false, feedback: 'Muy vaga.' } }
  const carla = { ...base, respuestaId: 13, alumno: 'Carla Pérez' }
  const aceptada = { ...base, respuestaId: 14, alumno: 'Dani Ruiz', ia: { isCorrect: true, feedback: 'Correcto.' }, correcta: true }

  it('tres alumnos, una sola pregunta: una sección con tres respuestas; el contador cuenta solo las pendientes', () => {
    render(<CortasParaRevisar inicial={[ana, bruno, carla, aceptada]} />)
    const grupos = document.querySelectorAll('section[data-pregunta]')
    // Un grupo de pendientes y otro dentro de «Ya revisadas».
    expect(grupos).toHaveLength(2)
    expect(within(grupos[0] as HTMLElement).getAllByRole('article')).toHaveLength(3)
    expect(within(grupos[0] as HTMLElement).getByRole('heading', { level: 3, name: '¿Qué es la fotosíntesis?' })).toBeTruthy()
    expect(screen.getByText('3 esperan tu revisión')).toBeTruthy()
    expect(screen.getByText('Ya revisadas (1)')).toBeTruthy()
    expect(document.querySelector('details[data-ya-revisadas]')!.hasAttribute('open')).toBe(false)
  })

  it('los botones de cada respuesta nombran al alumno', () => {
    render(<CortasParaRevisar inicial={[ana, bruno]} />)
    expect(screen.getByRole('button', { name: 'Guardar revisión de Ana Gómez' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Estoy de acuerdo con la IA en la respuesta de Bruno Ledesma' })).toBeTruthy()
  })

  it('«Estoy de acuerdo con la IA» manda lo mismo que elegir ese veredicto y guardar, por la misma ruta', async () => {
    const pedidos = servidor(() => json({ ok: true, nota: 5 }))
    const { unmount } = render(<CortasParaRevisar inicial={[ana]} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Mal' }))
    fireEvent.click(screen.getByRole('button', { name: /Guardar revisión/ }))
    await screen.findByText(/quedó en/)
    unmount()
    render(<CortasParaRevisar inicial={[ana]} />)
    fireEvent.click(screen.getByRole('button', { name: /Estoy de acuerdo con la IA/ }))
    await waitFor(() => expect(pedidos).toHaveLength(2))
    expect(pedidos[1]).toEqual(pedidos[0])
    expect(pedidos[1]).toEqual({ url: '/api/teacher/correcciones/cortas', cuerpo: { respuestaId: 11, valoracion: 'mal', nota: '' } })
  })

  it('si ya marcó otro veredicto que el de la IA, «de acuerdo» se desactiva y explica por qué; al volver a la opción de la IA se reactiva', () => {
    render(<CortasParaRevisar inicial={[ana]} />)
    const boton = screen.getByRole('button', { name: /Estoy de acuerdo con la IA/ }) as HTMLButtonElement
    expect(boton.disabled).toBe(false)
    fireEvent.click(screen.getByRole('radio', { name: 'Bien' }))
    expect(boton.disabled).toBe(true)
    expect(boton.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(boton.getAttribute('aria-describedby')!)!.textContent).toBe('Marcaste otra opción: guardala con Guardar revisión.')
    fireEvent.click(screen.getByRole('radio', { name: 'Mal' }))
    expect(boton.disabled).toBe(false)
    expect(boton.getAttribute('aria-describedby')).toBeNull()
  })

  it('sin dato de la IA no se ofrece «de acuerdo»; sin dato de la IA no se ofrece', () => {
    render(<CortasParaRevisar inicial={[{ ...ana, ia: null, estado: 'sin-calificar', correcta: null }]} />)
    expect(screen.queryByRole('button', { name: /Estoy de acuerdo/ })).toBeNull()
  })

  it('al guardar una pendiente pasa a «Ya revisadas», el contador baja, el aviso queda y el foco va a la siguiente', async () => {
    servidor(() => json({ ok: true, nota: 5 }))
    render(<CortasParaRevisar inicial={[ana, bruno]} />)
    fireEvent.click(screen.getByRole('button', { name: /Estoy de acuerdo con la IA en la respuesta de Ana/ }))
    expect(await screen.findByText('Listo: el intento de Ana Gómez quedó en 5,0 sobre 10.')).toBeTruthy()
    expect(screen.getByText('1 espera tu revisión')).toBeTruthy()
    expect(screen.getByText('Ya revisadas (1)')).toBeTruthy()
    // CE7a · El foco va a algo visible y operable de la siguiente: su «Estoy de acuerdo con la IA», no al contenedor.
    const siguiente = document.querySelector('[data-corta="12"] [data-de-acuerdo-con-la-ia]')
    expect(siguiente).toBeTruthy()
    // El foco se mueve después de dibujar el aviso: con la máquina cargada llega un instante más tarde.
    await waitFor(() => expect(document.activeElement).toBe(siguiente))
    expect(document.activeElement?.tagName).toBe('BUTTON')
  })

  it('CE7a · si la siguiente no tiene propuesta de la IA, el foco va a su «Guardar revisión»', async () => {
    servidor(() => json({ ok: true, nota: 5 }))
    render(<CortasParaRevisar inicial={[ana, { ...bruno, ia: null, estado: 'sin-calificar', correcta: null }]} />)
    fireEvent.click(screen.getByRole('button', { name: /Estoy de acuerdo con la IA en la respuesta de Ana/ }))
    await screen.findByText(/quedó en/)
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-corta="12"] [data-guardar-revision]')))
  })

  it('CE7a · al guardar avisa a la pestaña «Corregir respuestas (N)» para que vuelva a contar', async () => {
    servidor(() => json({ ok: true, nota: 5 }))
    const avisos = vi.fn()
    window.addEventListener(EVENTO_PARA_CORREGIR, avisos)
    render(<CortasParaRevisar inicial={[ana]} />)
    fireEvent.click(screen.getByRole('button', { name: /Estoy de acuerdo/ }))
    await screen.findByText(/quedó en/)
    window.removeEventListener(EVENTO_PARA_CORREGIR, avisos)
    expect(avisos).toHaveBeenCalledTimes(1)
  })

  it('al guardar la última pendiente el foco va al aviso «Listo»', async () => {
    servidor(() => json({ ok: true, nota: 5 }))
    render(<CortasParaRevisar inicial={[ana]} />)
    fireEvent.click(screen.getByRole('button', { name: /Estoy de acuerdo/ }))
    await screen.findByText(/quedó en/)
    // CE7a · Al aviso «Listo: …», que es visible y dice lo que pasó.
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-aviso-de-revision]')))
    expect(document.activeElement?.textContent).toMatch(/^Listo: /)
    expect(screen.getByText('No hay respuestas cortas esperando tu revisión.')).toBeTruthy()
    expect(screen.queryByText(/esperan? tu revisión$/)).toBeNull()
  })
})

describe('EQB39.3 · la confirmación queda a la vista', () => {
  it('el aviso «Listo» acompaña el desplazamiento, bajo la barra, sin dejar de ser la misma región', async () => {
    servidor(() => json({ ok: true, nota: 7.5 }))
    render(<CortasParaRevisar inicial={[base, { ...base, respuestaId: 6, alumno: 'Beto Ejemplo' }]} />)
    const region = document.querySelector('[data-aviso-de-revision]')!
    expect(region.className).toContain('sticky')
    expect(region.className).toContain('var(--alto-barra,60px)')
    fireEvent.click(screen.getAllByRole('button', { name: /Guardar revisión/ })[0])
    await waitFor(() => expect(region.textContent).toContain('Ana Ejemplo'))
    expect(document.querySelector('[data-aviso-de-revision]')).toBe(region)
  })
})

describe('EQB40.2 · revisar la corta de alguien que ya no está en el grupo', () => {
  const ido = () => json({ error: 'Este alumno ya no está en el curso.', codigo: 'alumno_quitado' }, 404)
  const beto = { ...base, respuestaId: 6, alumno: 'Beto Ejemplo' }

  it('lo dice, saca la tarjeta y avisa para volver a contar', async () => {
    servidor(ido)
    const contar = vi.fn()
    window.addEventListener(EVENTO_PARA_CORREGIR, contar)
    render(<CortasParaRevisar inicial={[base, beto]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar revisión de Ana Ejemplo' }))
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1))
    expect(screen.getByText('Este alumno ya no está en el curso.')).toBeTruthy()
    expect(screen.queryByText('Ana Ejemplo')).toBeNull()
    expect(screen.queryByText('No se pudo guardar la revisión. Probá de nuevo.')).toBeNull()
    expect(contar).toHaveBeenCalled()
    window.removeEventListener(EVENTO_PARA_CORREGIR, contar)
  })

  it('confirmando varias a la vez, saca la suya y sigue con las demás', async () => {
    let n = 0
    const pedidos = servidor(() => (n++ === 0 ? ido() : json({ ok: true, nota: 8 })))
    render(<CortasParaRevisar inicial={[base, beto]} />)
    fireEvent.click(screen.getByRole('button', { name: /en las 2 de esta pregunta/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Sí, confirmar las 2' }))
    await waitFor(() => expect(pedidos).toHaveLength(2))
    await waitFor(() => expect(screen.queryByText('Ana Ejemplo')).toBeNull())
    await waitFor(() => expect(document.querySelector('[data-aviso-de-revision]')?.textContent).toContain('Confirmamos 1 respuesta.'))
    expect(document.querySelector('[data-aviso-de-revision]')?.textContent).toContain('Este alumno ya no está en el curso.')
  })

  it('si la quitada es la última del lote, el aviso igual lo dice', async () => {
    let n = 0
    servidor(() => (n++ === 0 ? json({ ok: true, nota: 8 }) : ido()))
    render(<CortasParaRevisar inicial={[base, beto]} />)
    fireEvent.click(screen.getByRole('button', { name: /en las 2 de esta pregunta/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Sí, confirmar las 2' }))
    await waitFor(() => expect(document.querySelector('[data-aviso-de-revision]')?.textContent).toContain('Este alumno ya no está en el curso.'))
    await waitFor(() => expect(screen.queryByText('Beto Ejemplo')).toBeNull())
  })
})

describe('EQB40.2b · el aviso al confirmar varias con una quitada', () => {
  const ido = () => json({ error: 'Este alumno ya no está en el curso.', codigo: 'alumno_quitado' }, 404)
  const cuatro = ['Ana', 'Beto', 'Cami', 'Dani'].map((alumno, i) => ({ ...base, respuestaId: 5 + i, alumno }))
  const aviso = () => document.querySelector('[data-aviso-de-revision]')?.textContent ?? ''
  const confirmar = (n: number) => {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`en las ${n} de esta pregunta`) }))
    fireEvent.click(screen.getByRole('button', { name: `Sí, confirmar las ${n}` }))
  }

  it('un error corta el lote: en el siguiente, que sale bien, no reaparece «ya no está»', async () => {
    const respuestas = [ido, () => json({ error: 'Se cortó.' }, 500)]
    let n = 0
    servidor(() => (respuestas[n++] ?? (() => json({ ok: true, nota: 8 })))())
    render(<CortasParaRevisar inicial={cuatro.slice(0, 3)} />)
    confirmar(3)
    await waitFor(() => expect(screen.getByText('Se cortó.')).toBeTruthy())
    await waitFor(() => expect(screen.getByRole('button', { name: /en las 2 de esta pregunta/ }).hasAttribute('disabled')).toBe(false))
    confirmar(2)
    await waitFor(() => expect(aviso()).toContain('Confirmamos 2 respuestas.'))
    expect(aviso()).not.toContain('ya no está')
  })

  it('una quitada y después un error, sin ninguna confirmada: igual se vuelve a contar lo pendiente', async () => {
    let n = 0
    servidor(() => (n++ === 0 ? ido() : json({ error: 'Se cortó.' }, 500)))
    const contar = vi.fn()
    window.addEventListener(EVENTO_PARA_CORREGIR, contar)
    render(<CortasParaRevisar inicial={cuatro.slice(0, 3)} />)
    confirmar(3)
    await waitFor(() => expect(screen.getByText('Se cortó.')).toBeTruthy())
    window.removeEventListener(EVENTO_PARA_CORREGIR, contar)
    expect(contar).toHaveBeenCalledTimes(1)
  })

  it('si la quitada es la última, dice también cuántas se confirmaron', async () => {
    let n = 0
    servidor(() => (n++ < 2 ? json({ ok: true, nota: 8 }) : ido()))
    render(<CortasParaRevisar inicial={cuatro.slice(0, 3)} />)
    confirmar(3)
    await waitFor(() => expect(aviso()).toContain('Este alumno ya no está en el curso.'))
    await waitFor(() => expect(aviso()).toContain('Confirmamos 2 respuestas.'))
  })
})

describe('EQB40.3 · el aviso pegado no tapa el control que recibe el foco', () => {
  it('tras guardar, la siguiente queda en el medio de la pantalla', async () => {
    const llevados: { el: Element; opciones: unknown }[] = []
    Element.prototype.scrollIntoView = function (this: Element, opciones?: unknown) {
      llevados.push({ el: this, opciones })
    }
    servidor(() => json({ ok: true, nota: 7.5 }))
    render(<CortasParaRevisar inicial={[base, { ...base, respuestaId: 6, alumno: 'Beto Ejemplo' }]} />)
    fireEvent.click(screen.getAllByRole('button', { name: /Guardar revisión/ })[0])
    await waitFor(() => expect(llevados.map((l) => l.el)).toEqual([document.activeElement]))
    expect(llevados[0].opciones).toEqual({ block: 'center' })
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
  })
})

describe('EQC13.1 · llegar con #cortas', () => {
  const ir = vi.fn()
  const con = (hash: string, y: number) => {
    ir.mockClear()
    Element.prototype.scrollIntoView = ir
    window.location.hash = hash
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
    render(<CortasParaRevisar inicial={[base]} />)
  }
  afterEach(() => {
    window.location.hash = ''
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })

  it('lleva a la sección al terminar de cargar', () => {
    con('#cortas', 0)
    expect(ir).toHaveBeenCalledTimes(1)
    expect((ir.mock.contexts[0] as HTMLElement).id).toBe('cortas')
  })

  it.each([
    ['sin el ancla', '', 0],
    ['si la persona ya se movió', '#cortas', 300],
  ])('no %s', (_caso, hash, y) => {
    con(hash, y)
    expect(ir).not.toHaveBeenCalled()
  })

  it.each([
    ['quedaron fuera de la vista: lleva', 1886, 1],
    ['ya se ven o quedaron arriba: no mueve', -400, 0],
  ])('al recargar, con el desplazamiento restaurado, si %s', (_caso, top, veces) => {
    const entradas = vi.fn(() => [{ type: 'reload' }])
    const antes = performance.getEntriesByType
    Object.defineProperty(performance, 'getEntriesByType', { value: entradas, configurable: true })
    const medida = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect)
    con('#cortas', 186)
    expect(ir).toHaveBeenCalledTimes(veces)
    medida.mockRestore()
    Object.defineProperty(performance, 'getEntriesByType', { value: antes, configurable: true })
  })
})

describe('EQC13.3 · el foco al llegar con #cortas', () => {
  afterEach(() => {
    window.location.hash = ''
  })

  it('va al título de la sección', () => {
    Element.prototype.scrollIntoView = vi.fn()
    window.location.hash = '#cortas'
    render(<CortasParaRevisar inicial={[base]} />)
    expect(document.activeElement?.id).toBe('cortas-titulo')
  })

  it('sin el ancla, el foco no se mueve', () => {
    render(<CortasParaRevisar inicial={[base]} />)
    expect(document.activeElement).toBe(document.body)
  })
})

describe('EQD6.1 · con `?tarea=`, solo las de esa tarea', () => {
  const otra = { ...base, respuestaId: 9, assignmentId: 4, alumno: 'Beto Ejemplo', tarea: 'Tarea 2' }

  it('dice qué se ve, cuántas quedan fuera y vuelve a todas', () => {
    render(<CortasParaRevisar inicial={[base, otra]} tareaInicial="3" />)
    expect(screen.getByText('1 espera tu revisión')).toBeTruthy()
    expect(screen.queryByText('Beto Ejemplo')).toBeNull()
    const filtro = document.querySelector('[data-filtro-de-cortas]')!
    expect(filtro.textContent).toContain('Tarea 1')
    expect(filtro.textContent).toContain(ENSAYO.correcciones.filtro.afuera(1))
    fireEvent.click(screen.getByRole('button', { name: CORTAS_REVISADAS.verTodas }))
    expect(screen.getByText('Beto Ejemplo')).toBeTruthy()
    expect(screen.getByText('2 esperan tu revisión')).toBeTruthy()
    expect(document.querySelector('[data-filtro-de-cortas]')).toBeNull()
    expect(document.activeElement?.id).toBe('cortas-titulo')
  })

  it('una tarea ajena o que ya no está cae en todas', () => {
    render(<CortasParaRevisar inicial={[base, otra]} tareaInicial="999" />)
    expect(screen.getByText('Beto Ejemplo')).toBeTruthy()
    expect(document.querySelector('[data-filtro-de-cortas]')).toBeNull()
  })

  it('si no queda nada fuera, no hay aviso de filtro', () => {
    render(<CortasParaRevisar inicial={[base]} tareaInicial="3" />)
    expect(document.querySelector('[data-filtro-de-cortas]')).toBeNull()
  })
})

describe('EQD7.2 · antes de guardar se lee cómo cuenta', () => {
  it('parcial suma la mitad (o lo que elija) y mal no suma; lo elegido viaja', async () => {
    const pedidos = servidor(() => json({ ok: true, nota: 7.5 }))
    const { container } = render(<CortasParaRevisar inicial={[base]} />)
    const linea = () => container.querySelector('[data-cuenta-como]')!.textContent
    fireEvent.click(screen.getByRole('radio', { name: CORTAS_REVISADAS.opciones.parcial }))
    expect(linea()).toBe(CUENTA_EN_LA_NOTA.suma(0.5))
    fireEvent.click(screen.getByRole('radio', { name: CORTAS_REVISADAS.opciones.mal }))
    expect(linea()).toBe(CUENTA_EN_LA_NOTA.suma(0))
    expect(screen.queryByRole('radio', { name: 'Tres cuartos' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: CORTAS_REVISADAS.opciones.parcial }))
    fireEvent.click(screen.getByRole('radio', { name: 'Tres cuartos' }))
    expect(linea()).toBe(CUENTA_EN_LA_NOTA.suma(0.75))
    fireEvent.click(screen.getByRole('button', { name: CORTAS_REVISADAS.guardarDe('Ana Ejemplo') }))
    await vi.waitFor(() => expect(pedidos[0]?.cuerpo).toMatchObject({ valoracion: 'parcial', puntaje: 0.75 }))
  })
})
