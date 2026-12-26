// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PracticaDeInvitados } from './practica-de-invitados'
import { GUARDADO_DEL_RESULTADO, PRACTICA_SIN_CUENTA, vocabularioDe } from '@/lib/textos'

/** AG8 · La opción secundaria del grupo y su válvula (sin la 055 no se dibuja). Fetch simulado. */
const T = PRACTICA_SIN_CUENTA.docente

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function simular(get: unknown, patch?: { status: number; cuerpo: unknown }) {
  const llamadas: { url: string; metodo: string; cuerpo?: string }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url: String(url), metodo: init?.method ?? 'GET', cuerpo: init?.body as string | undefined })
      if (init?.method === 'PATCH') return new Response(JSON.stringify(patch?.cuerpo ?? {}), { status: patch?.status ?? 200 })
      return new Response(JSON.stringify(get), { status: 200 })
    }),
  )
  return llamadas
}

describe('PracticaDeInvitados (AG8)', () => {
  it('sin la 055 (disponible:false) no dibuja nada: la opción no aparece', async () => {
    const llamadas = simular({ disponible: false, activa: true })
    const { container } = render(<PracticaDeInvitados grupoId={4} />)
    await waitFor(() => expect(llamadas.length).toBe(1))
    expect(container.innerHTML).toBe('')
  })

  it('LS336b · si la lectura falla, dice por qué no está el interruptor (role=alert) y se puede reintentar', async () => {
    let falla = true
    const fetchMock = vi.fn(async () => (falla ? new Response(JSON.stringify({ error: 'x' }), { status: 500 }) : new Response(JSON.stringify({ disponible: true, activa: true }))))
    vi.stubGlobal('fetch', fetchMock)
    render(<PracticaDeInvitados grupoId={4} />)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(T.noSePudoLeer)
    expect(screen.queryByRole('switch')).toBeNull()
    falla = false
    fireEvent.click(screen.getByRole('button', { name: GUARDADO_DEL_RESULTADO.reintentar }))
    expect(await screen.findByRole('switch')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('con la 055: aparece prendida por defecto, con título y el detalle de los 3 por día', async () => {
    simular({ disponible: true, activa: true })
    render(<PracticaDeInvitados grupoId={4} />)
    const interruptor = (await screen.findByRole('switch', { name: new RegExp(T.etiqueta) })) as HTMLInputElement
    expect(interruptor.checked).toBe(true)
    expect(screen.getByText(T.titulo)).toBeTruthy()
    expect(screen.getByText(T.detalle)).toBeTruthy()
  })

  it('apagada: el interruptor llega destildado y dice que sólo hacen las tareas', async () => {
    simular({ disponible: true, activa: false })
    render(<PracticaDeInvitados grupoId={4} />)
    const interruptor = (await screen.findByRole('switch')) as HTMLInputElement
    expect(interruptor.checked).toBe(false)
    expect(screen.getByText(T.desactivada)).toBeTruthy()
  })

  it('apagarla manda PATCH {activa:false} al grupo y refleja el cambio', async () => {
    const llamadas = simular({ disponible: true, activa: true }, { status: 200, cuerpo: { activa: false } })
    render(<PracticaDeInvitados grupoId={4} />)
    fireEvent.click(await screen.findByRole('switch'))
    await waitFor(() => expect((screen.getByRole('switch') as HTMLInputElement).checked).toBe(false))
    const patch = llamadas.find((l) => l.metodo === 'PATCH')
    expect(patch?.url).toBe('/api/teacher/classrooms/4/practica-invitados')
    expect(JSON.parse(patch?.cuerpo ?? '{}')).toEqual({ activa: false })
  })

  it('si guardar falla: avisa con el texto propio y no cambia el estado', async () => {
    simular({ disponible: true, activa: true }, { status: 500, cuerpo: { error: 'x' } })
    render(<PracticaDeInvitados grupoId={4} />)
    fireEvent.click(await screen.findByRole('switch'))
    expect((await screen.findByRole('alert')).textContent).toBe(T.errorAlGuardar)
    expect((screen.getByRole('switch') as HTMLInputElement).checked).toBe(true)
  })
})

describe('PracticaDeInvitados · EQB18.3, por modalidad', () => {
  for (const activa of [true, false]) {
    it(`particular (${activa ? 'prendida' : 'apagada'}): habla de la materia, no de «grupo»`, async () => {
      simular({ disponible: true, activa })
      const { container } = render(<PracticaDeInvitados grupoId={4} particular />)
      await screen.findByRole('switch')
      expect(container.textContent).toContain(activa ? T.detalle : T.desactivadaParticular)
      expect(container.textContent).not.toMatch(/grupo/i)
    })
  }

  it('EQB23.2 · particular: el título y el interruptor no hablan de «invitados»', async () => {
    simular({ disponible: true, activa: true })
    render(<PracticaDeInvitados grupoId={4} particular />)
    await screen.findByRole('switch', { name: new RegExp(T.etiquetaParticular) })
    expect(screen.getByRole('heading', { name: T.tituloParticular })).toBeTruthy()
    expect(T.tituloParticular).toBe('Práctica sin cuenta')
    expect(T.etiquetaParticular).toBe('Dejar que tus alumnos practiquen el temario')
  })

  it('curso o sin plan leído: el texto de siempre', async () => {
    simular({ disponible: true, activa: true })
    const { container } = render(<PracticaDeInvitados grupoId={4} />)
    await screen.findByRole('switch')
    expect(container.textContent).toContain(T.detalle)
    // EQB20.3 · «pueden practicar el temario» se dice una sola vez.
    expect(container.textContent?.match(/pueden practicar el temario/g)).toHaveLength(1)
  })
})

describe('PracticaDeInvitados · EQB18.3b, en curso', () => {
  for (const activa of [true, false]) {
    it(`curso (${activa ? 'prendida' : 'apagada'}): «curso», no «grupo»`, async () => {
      simular({ disponible: true, activa })
      const { container } = render(<PracticaDeInvitados grupoId={4} vocabulario={vocabularioDe('curso')} />)
      await screen.findByRole('switch')
      expect(container.textContent).toContain(activa ? T.detalle : 'de este curso solo hacen')
      expect(container.textContent).not.toMatch(/grupo/i)
    })
  }

  it('curso, si la lectura falla: el aviso dice «curso»', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 500 })))
    render(<PracticaDeInvitados grupoId={4} vocabulario={vocabularioDe('curso')} />)
    expect((await screen.findByRole('alert')).textContent).toContain('en este curso')
  })
})

describe('PracticaDeInvitados · EQB20.3b, apagada', () => {
  for (const [nombre, props, de] of [
    ['particular', { particular: true }, 'de esta materia'],
    ['curso', { vocabulario: vocabularioDe('curso') }, 'de este curso'],
    ['sin modalidad', {}, 'de este grupo'],
  ] as const) {
    it(`${nombre}: dice qué pasa al activarla, sin «desactivala» ni frases repetidas`, async () => {
      simular({ disponible: true, activa: false })
      const { container } = render(<PracticaDeInvitados grupoId={4} {...props} />)
      await screen.findByRole('switch')
      const texto = container.textContent ?? ''
      expect(texto).toContain(`Los invitados ${de} solo hacen las tareas que mandás. Si la activás,`)
      expect(texto).not.toContain('desactivala')
      expect(texto.match(/solo ha(cen|gan) las tareas/g)).toHaveLength(1)
    })
  }
})
