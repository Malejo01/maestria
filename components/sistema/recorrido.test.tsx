// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Recorrido } from './recorrido'
import { declararPasosHechos, iniciarRecorrido, leerRecorrido, almacenDeSesion } from '@/lib/recorrido'
import { RECORRIDO as T } from '@/lib/textos'

const empujar = vi.hoisted(() => vi.fn())
const ubicacion = { camino: '/teacher', consulta: 'seccion=alumnos' }
vi.mock('next/navigation', () => ({
  usePathname: () => ubicacion.camino,
  useSearchParams: () => new URLSearchParams(ubicacion.consulta),
  useRouter: () => ({ push: empujar }),
}))

const PASO = { ruta: '/teacher?seccion=alumnos', objetivo: 'alumno', texto: 'Tocá «+ Alumno» y escribí su nombre.' }

/** jsdom no maqueta: el botón «se ve» sólo si se le da una caja. */
function boton(objetivo: string, visible = true) {
  const b = document.createElement('button')
  b.textContent = 'Alumno'
  b.setAttribute('data-recorrido', objetivo)
  b.getBoundingClientRect = () =>
    ({ top: 100, left: 40, width: visible ? 90 : 0, height: visible ? 44 : 0, right: 130, bottom: 144, x: 40, y: 100, toJSON: () => ({}) }) as DOMRect
  document.body.appendChild(b)
  return b
}

beforeEach(() => {
  empujar.mockClear()
  ubicacion.camino = '/teacher'
  ubicacion.consulta = 'seccion=alumnos'
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

describe('Recorrido (AM7)', () => {
  it('EQB35.1 · si la pantalla avisa que no hay nada que señalar, lo dice sin esperar', async () => {
    const vacio = document.createElement('span')
    vacio.setAttribute('data-recorrido-vacio', 'alumno')
    document.body.appendChild(vacio)
    render(<Recorrido />)
    act(() => void iniciarRecorrido([{ ...PASO, sinObjetivo: { texto: 'Primero creá uno.' } }]))
    // Sin la marca tardaría SEGUNDOS_DE_ESPERA (6 s) y `findByText` espera 1 s.
    expect(await screen.findByText('Primero creá uno.')).toBeTruthy()
  })

  it('encuentra el objetivo por data-recorrido, lo marca y lleva el foco al globo', async () => {
    const objetivo = boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    const globo = await screen.findByRole('dialog', { name: T.etiquetaDelGlobo })
    expect(globo.textContent).toContain(PASO.texto)
    // Un solo paso: el botón dice «Listo».
    expect(screen.getByRole('button', { name: T.listo })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(globo))
    expect(document.querySelector('[data-recorrido-marca]')).toBeTruthy()
    expect(objetivo.isConnected).toBe(true)
  })

  it('Escape cierra el recorrido y lo borra', async () => {
    boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    const globo = await screen.findByRole('dialog')
    fireEvent.keyDown(globo, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(leerRecorrido(almacenDeSesion())).toBeNull()
  })

  it('Escape cierra aunque el foco esté en otro lado de la pantalla', async () => {
    boton('alumno')
    const otro = document.createElement('input')
    document.body.appendChild(otro)
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    await screen.findByRole('dialog')
    otro.focus()
    fireEvent.keyDown(otro, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(leerRecorrido(almacenDeSesion())).toBeNull()
  })

  it('el foco va al globo una sola vez por paso: no se lo quita a quien ya siguió', async () => {
    const objetivo = boton('alumno')
    const otro = document.createElement('input')
    document.body.appendChild(otro)
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    const globo = await screen.findByRole('dialog')
    await waitFor(() => expect(document.activeElement).toBe(globo))
    otro.focus()
    // El objetivo desaparece y vuelve a aparecer.
    objetivo.getBoundingClientRect = () => ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
    // Sin señal en el DOM: es el ciclo de revisión del objetivo.
    await new Promise((r) => setTimeout(r, 400))
    objetivo.getBoundingClientRect = () => ({ top: 100, left: 40, width: 90, height: 44, right: 130, bottom: 144, x: 40, y: 100, toJSON: () => ({}) }) as DOMRect
    await screen.findByRole('dialog')
    // Se deja pasar un rato: comprueba que el foco NO vuelve al globo.
    await new Promise((r) => setTimeout(r, 400))
    expect(document.activeElement).toBe(otro)
  })

  it('«no lo vemos» se anuncia como estado', async () => {
    render(<Recorrido segundosDeEspera={0.05} />)
    act(() => void iniciarRecorrido([PASO]))
    expect((await screen.findByRole('status')).textContent).toContain(T.noEncontrado.titulo)
  })

  it('«Siguiente» pasa al paso siguiente y, en el último, «Listo» termina', async () => {
    boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO, { ...PASO, objetivo: 'otro', texto: 'Segundo paso.' }]))
    expect((await screen.findByRole('dialog')).textContent).toContain(T.paso(1, 2))
    fireEvent.click(screen.getByRole('button', { name: T.siguiente }))
    // El segundo objetivo no está: pasa a «no lo vemos».
    await waitFor(() => expect(leerRecorrido(almacenDeSesion())?.indice).toBe(1))
    boton('otro')
    expect((await screen.findByRole('dialog')).textContent).toContain('Segundo paso.')
    expect(screen.queryByRole('button', { name: T.siguiente })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.listo }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(leerRecorrido(almacenDeSesion())).toBeNull()
    // Los dos pasos son de la misma pantalla: no hay a dónde navegar.
    expect(empujar).not.toHaveBeenCalled()
  })

  it('LS8 · en el último paso, tocar el botón señalado cierra el recorrido sin pasar por «Listo»', async () => {
    const objetivo = boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    await screen.findByRole('dialog', { name: T.etiquetaDelGlobo })
    fireEvent.click(objetivo)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(leerRecorrido(almacenDeSesion())).toBeNull()
  })

  it('LS8 · con un paso siguiente, tocar el botón señalado no avanza: sigue «Siguiente»', async () => {
    const objetivo = boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO, { ...PASO, objetivo: 'otro', texto: 'Segundo paso.' }]))
    await screen.findByRole('dialog', { name: T.etiquetaDelGlobo })
    fireEvent.click(objetivo)
    expect(leerRecorrido(almacenDeSesion())?.indice).toBe(0)
    expect(screen.getByRole('button', { name: T.siguiente })).toBeTruthy()
  })

  it('AN2b · «Siguiente» lleva a la pantalla del paso que sigue, para que el globo aparezca allá', async () => {
    empujar.mockClear()
    boton('alumno')
    render(<Recorrido />)
    const otraPantalla = { ruta: '/teacher/grupos/7?pestana=tareas', objetivo: 'tareas-armar', texto: 'En la otra pantalla.' }
    act(() => void iniciarRecorrido([PASO, otraPantalla]))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: T.siguiente }))
    expect(empujar).toHaveBeenCalledTimes(1)
    expect(empujar).toHaveBeenCalledWith('/teacher/grupos/7?pestana=tareas')
    expect(leerRecorrido(almacenDeSesion())?.indice).toBe(1)
  })

  it('si el objetivo no aparece, lo dice y ofrece seguir', async () => {
    // AQ6: reloj falso; la espera de 50 ms no depende de lo cargada que esté la máquina.
    vi.useFakeTimers()
    try {
      render(<Recorrido segundosDeEspera={0.05} />)
      act(() => void iniciarRecorrido([PASO]))
      await act(async () => { await vi.advanceTimersByTimeAsync(100) })
      const globo = screen.getByRole('dialog')
      expect(globo.textContent).toContain(T.noEncontrado.titulo)
      expect(document.querySelector('[data-recorrido-marca]')).toBeNull()
      expect(document.activeElement).toBe(globo)
      fireEvent.click(screen.getByRole('button', { name: T.noEncontrado.seguir }))
      await act(async () => { await vi.advanceTimersByTimeAsync(500) })
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(leerRecorrido(almacenDeSesion())).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('LS66 · con una carga en curso (aria-busy) no dice «No vemos ese botón» todavía; cuando termina y no está, sí', async () => {
    vi.useFakeTimers()
    const carga = document.createElement('div')
    carga.setAttribute('aria-busy', 'true')
    document.body.appendChild(carga)
    try {
      render(<Recorrido segundosDeEspera={1} />)
      act(() => void iniciarRecorrido([PASO]))
      // Pasó la espera normal (1 s) pero la pantalla sigue cargando: ni aviso ni globo.
      await act(async () => { await vi.advanceTimersByTimeAsync(1_500) })
      expect(screen.queryByRole('dialog')).toBeNull()
      // Termina la carga y el botón no está: ahora sí avisa.
      carga.remove()
      await act(async () => { await vi.advanceTimersByTimeAsync(1_100) })
      expect(screen.getByRole('dialog').textContent).toContain(T.noEncontrado.titulo)
    } finally {
      carga.remove()
      vi.useRealTimers()
    }
  })

  it('LS66 · si la carga no termina nunca, avisa igual a las 3 esperas', async () => {
    vi.useFakeTimers()
    const carga = document.createElement('div')
    carga.setAttribute('aria-busy', 'true')
    document.body.appendChild(carga)
    try {
      render(<Recorrido segundosDeEspera={1} />)
      act(() => void iniciarRecorrido([PASO]))
      await act(async () => { await vi.advanceTimersByTimeAsync(2_900) })
      expect(screen.queryByRole('dialog')).toBeNull()
      await act(async () => { await vi.advanceTimersByTimeAsync(300) })
      expect(screen.getByRole('dialog').textContent).toContain(T.noEncontrado.titulo)
    } finally {
      carga.remove()
      vi.useRealTimers()
    }
  })

  it('LS66 · al desmontar (o cambiar de paso, que remonta el globo) el temporizador de la espera se limpia y no queda ninguno pendiente', async () => {
    vi.useFakeTimers()
    const carga = document.createElement('div')
    carga.setAttribute('aria-busy', 'true')
    document.body.appendChild(carga)
    try {
      const { unmount } = render(<Recorrido segundosDeEspera={1} />)
      act(() => void iniciarRecorrido([PASO]))
      // La espera ya venció una vez y se volvió a armar por la carga en curso.
      await act(async () => { await vi.advanceTimersByTimeAsync(1_500) })
      expect(screen.queryByRole('dialog')).toBeNull()
      unmount()
      expect(vi.getTimerCount()).toBe(0)
      // Y no queda nada por disparar: no hay avisos ni errores después.
      await act(async () => { await vi.advanceTimersByTimeAsync(5_000) })
      expect(screen.queryByRole('dialog')).toBeNull()
    } finally {
      carga.remove()
      vi.useRealTimers()
    }
  })

  it('si el paso trae su propio aviso, lo muestra en lugar del genérico y lleva al paso que falta', async () => {
    const anterior = { ruta: '/teacher?seccion=tareas&armar=1', objetivo: 'cuestionario', texto: 'Generá el cuestionario.' }
    render(<Recorrido segundosDeEspera={0.05} />)
    act(() => void iniciarRecorrido([{ ...PASO, sinObjetivo: { texto: 'Primero armá un cuestionario (paso 3).', accion: { texto: 'Ir al paso 3', paso: anterior } } }]))
    const globo = await screen.findByRole('dialog')
    expect(globo.textContent).toContain('Primero armá un cuestionario (paso 3).')
    expect(globo.textContent).not.toContain(T.noEncontrado.titulo)
    expect(screen.queryByRole('button', { name: T.noEncontrado.seguir })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ir al paso 3' }))
    expect(empujar).toHaveBeenCalledWith('/teacher?seccion=tareas&armar=1')
    expect(leerRecorrido(almacenDeSesion())?.pasos[0].objetivo).toBe('cuestionario')
  })

  it('un objetivo oculto no cuenta: se usa el que se ve', async () => {
    boton('alumno', false)
    const visible = boton('alumno', true)
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    await screen.findByRole('dialog')
    expect(document.querySelector('[data-recorrido-marca]')).toBeTruthy()
    expect(visible.isConnected).toBe(true)
  })

  it('en otra pantalla no muestra nada, y sigue esperando donde corresponde', async () => {
    boton('alumno')
    ubicacion.consulta = 'seccion=tareas'
    render(<Recorrido segundosDeEspera={0.05} />)
    act(() => void iniciarRecorrido([PASO]))
    // Se deja pasar la espera: comprueba que NO aparece el globo.
    await new Promise((r) => setTimeout(r, 120))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(leerRecorrido(almacenDeSesion())).not.toBeNull()
  })

  it('sobrevive a la navegación: un recorrido ya iniciado aparece al llegar a su pantalla', async () => {
    iniciarRecorrido([PASO])
    boton('alumno')
    render(<Recorrido />)
    expect((await screen.findByRole('dialog')).textContent).toContain(PASO.texto)
  })
})

describe('Recorrido · AT4 y AT5', () => {
  /** Un botón con la caja que se le pida (jsdom no maqueta). */
  function botonEn(objetivo: string, caja: { top: number; left: number; width: number; height: number }) {
    const b = document.createElement('button')
    b.setAttribute('data-recorrido', objetivo)
    b.getBoundingClientRect = () => ({ ...caja, right: caja.left + caja.width, bottom: caja.top + caja.height, x: caja.left, y: caja.top, toJSON: () => ({}) }) as DOMRect
    document.body.appendChild(b)
    return b
  }

  it('el globo no tapa el botón: con el botón abajo, va arriba, y con el botón arriba, va abajo', async () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
    // jsdom no mide: el globo "mide" 150 de alto.
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 150 })
    try {
      botonEn('alumno', { top: 650, left: 100, width: 160, height: 44 })
      render(<Recorrido />)
      act(() => void iniciarRecorrido([PASO]))
      const globo = await screen.findByRole('dialog')
      await waitFor(() => expect(Number.parseFloat(globo.style.top)).toBe(650 - 12 - 150))
      cleanup()
      document.body.innerHTML = ''
      botonEn('alumno', { top: 100, left: 100, width: 160, height: 44 })
      render(<Recorrido />)
      act(() => void iniciarRecorrido([PASO]))
      const otro = await screen.findByRole('dialog')
      await waitFor(() => expect(Number.parseFloat(otro.style.top)).toBe(100 + 44 + 12))
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', original)
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetHeight
    }
  })

  it('«Siguiente» en un paso con tocarAlSeguir toca el botón señalado, y no lo cierra si ya está abierto', async () => {
    const objetivo = boton('alumno')
    const tocado = vi.fn()
    objetivo.addEventListener('click', tocado)
    render(<Recorrido />)
    act(() => void iniciarRecorrido([{ ...PASO, tocarAlSeguir: true }, { ...PASO, objetivo: 'otro' }]))
    fireEvent.click(await screen.findByRole('button', { name: T.siguiente }))
    expect(tocado).toHaveBeenCalledTimes(1)
    cleanup()
    document.body.innerHTML = ''
    const abierto = boton('alumno')
    abierto.setAttribute('aria-expanded', 'true')
    const nuevo = vi.fn()
    abierto.addEventListener('click', nuevo)
    render(<Recorrido />)
    act(() => void iniciarRecorrido([{ ...PASO, tocarAlSeguir: true }, { ...PASO, objetivo: 'otro' }]))
    fireEvent.click(await screen.findByRole('button', { name: T.siguiente }))
    expect(nuevo).not.toHaveBeenCalled()
  })

  it('AT5 · el globo de un paso de «Tus primeros pasos» se va cuando el paso se completa', async () => {
    boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([{ ...PASO, completaCon: 'alumno' }]))
    await screen.findByRole('dialog')
    act(() => declararPasosHechos(['alumno']))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(leerRecorrido(almacenDeSesion())).toBeNull()
    act(() => declararPasosHechos([]))
  })
})

describe('Recorrido · LS400 · el foco al cerrar', () => {
  it('Escape cierra y el foco vuelve a donde estaba antes del globo, no a <body>', async () => {
    boton('alumno')
    const antes = document.createElement('button')
    antes.textContent = 'antes'
    document.body.appendChild(antes)
    antes.focus()
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    const globo = await screen.findByRole('dialog')
    await waitFor(() => expect(document.activeElement).toBe(globo))
    fireEvent.keyDown(globo, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(antes))
  })
})

describe('Recorrido · LS407 · Escape con otra capa encima', () => {
  async function conGlobo() {
    boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    await screen.findByRole('dialog', { name: T.etiquetaDelGlobo })
  }
  const capa = (atributos: Record<string, string>) => {
    const c = document.createElement('div')
    for (const [k, v] of Object.entries(atributos)) c.setAttribute(k, v)
    document.body.appendChild(c)
    return c
  }

  it('con un diálogo de Radix abierto encima, Escape NO cierra el recorrido; al cerrarlo, el siguiente Escape sí', async () => {
    await conGlobo()
    const dialogo = capa({ role: 'dialog', 'data-state': 'open' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: T.etiquetaDelGlobo })).toBeTruthy()
    dialogo.remove()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: T.etiquetaDelGlobo })).toBeNull())
  })

  it('con una capa modal propia (aria-modal) encima, tampoco', async () => {
    await conGlobo()
    capa({ role: 'dialog', 'aria-modal': 'true' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: T.etiquetaDelGlobo })).toBeTruthy()
  })

  it('si otra capa ya consumió el Escape (defaultPrevented), el recorrido sigue', async () => {
    await conGlobo()
    const consumido = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    consumido.preventDefault()
    await act(async () => {
      document.body.dispatchEvent(consumido)
    })
    expect(screen.getByRole('dialog', { name: T.etiquetaDelGlobo })).toBeTruthy()
  })
})
