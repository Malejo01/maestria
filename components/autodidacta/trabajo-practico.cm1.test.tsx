// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { TrabajoPractico } from './trabajo-practico'
import { TRABAJO_PRACTICO as T } from '@/lib/textos'
import { armarBorradorDelTP, claveDelTP, leerBorradorDelTP, type BorradorDelTP } from '@/lib/borrador-del-trabajo-practico'

vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumna-1' }))

const consigna = (id: string, tema: string) => ({ id, tema, tipo: 'explicar' as const, enunciado: `Explicá ${tema} con tus palabras.`, guia: 'g', criterios: ['Define el concepto', 'Da un ejemplo'] })
const consignas = [consigna('c1', 'Fracciones'), consigna('c2', 'Proporcionalidad')]
const correcciones = [
  { consignaId: 'c1', tema: 'Fracciones', nivel: 'logrado', bien: 'Definiste bien.', falto: 'Nada.', sugerencia: 'Otro ejemplo.' },
  { consignaId: 'c2', tema: 'Proporcionalidad', nivel: 'inicial', bien: 'Intentaste.', falto: 'La constante.', sugerencia: 'Repasá.' },
]
const largo = 'Una respuesta escrita con bastante detalle.'
const CLAVE = claveDelTP('alumna-1', 7)

let alTerminar: ReturnType<typeof vi.fn<() => void>>
beforeEach(() => {
  window.localStorage.clear()
  alTerminar = vi.fn<() => void>()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const borradorGuardado = (textos: Record<string, string> = {}): BorradorDelTP =>
  armarBorradorDelTP({ programId: 7, temas: ['Fracciones', 'Proporcionalidad'], tipoDeTrabajo: 'caso', consignas, firma: 'firma-guardada', emitidoEn: Date.now() - 60_000, textos }, { ahora: new Date() })

function simular(corregir: () => Response | Promise<Response> = () => Response.json({ correcciones, porTema: [] })) {
  const f = vi.fn(async (_url: string, init?: RequestInit) => {
    const cuerpo = JSON.parse(String(init?.body))
    return cuerpo.accion === 'generar' ? Response.json({ consignas, firma: 'f1', emitidoEn: 123 }) : corregir()
  })
  vi.stubGlobal('fetch', f)
  return f
}
const acciones = (f: ReturnType<typeof simular>) => f.mock.calls.filter((c) => (c as unknown as [string, RequestInit | undefined])[1]?.body).map((c) => JSON.parse(String((c as unknown as [string, RequestInit])[1].body)))
const guardado = () => leerBorradorDelTP(window.localStorage.getItem(CLAVE), 7)

function conBorrador(b: BorradorDelTP = borradorGuardado({ c1: largo })) {
  return render(<TrabajoPractico materia={{ id: 7, nombre: 'Didáctica' }} temas={b.temas} tipoDeTrabajo={b.tipoDeTrabajo} borrador={b} alTerminar={alTerminar} />)
}

describe('CM1 · TrabajoPractico retomado', () => {
  it('con borrador no pide generar y muestra lo guardado', async () => {
    const f = simular()
    conBorrador()
    const campos = screen.getAllByRole('textbox', { hidden: true }) as HTMLTextAreaElement[]
    expect(campos).toHaveLength(2)
    expect(campos[0].value).toBe(largo)
    expect(campos[1].value).toBe('')
    expect(screen.getByText('Explicá Proporcionalidad con tus palabras.')).toBeTruthy()
    await waitFor(() => expect((screen.getByRole('button', { name: T.volverALaMateria }) as HTMLButtonElement).disabled).toBe(false))
    expect(f).not.toHaveBeenCalled()
  })

  it('escribir guarda, con la firma y los temas del borrador', async () => {
    simular()
    conBorrador(borradorGuardado())
    expect(guardado()).toBeNull()
    fireEvent.change(screen.getAllByRole('textbox', { hidden: true })[1], { target: { value: largo } })
    await waitFor(() => expect(guardado()?.textos).toEqual({ c2: largo }))
    const b = guardado()!
    expect(b.firma).toBe('firma-guardada')
    expect(b.tipoDeTrabajo).toBe('caso')
    expect(b.temas).toEqual(['Fracciones', 'Proporcionalidad'])
    expect(b.consignas).toHaveLength(2)
  })

  it('un trabajo recién armado también se guarda al escribir, con lo que devolvió generar', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones', 'Proporcionalidad']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    fireEvent.change(campos[0], { target: { value: largo } })
    await waitFor(() => expect(guardado()?.textos).toEqual({ c1: largo }))
    expect(guardado()).toMatchObject({ firma: 'f1', emitidoEn: 123 })
  })

  it('entregar corrige con la firma guardada, sin llamar a generar, y la devolución borra el borrador', async () => {
    const f = simular()
    conBorrador(borradorGuardado({ c1: largo, c2: largo }))
    fireEvent.change(screen.getAllByRole('textbox', { hidden: true })[0], { target: { value: `${largo} más` } })
    await waitFor(() => expect(guardado()).not.toBeNull())
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    await screen.findByText(T.devolucionTitulo)
    const enviados = acciones(f)
    expect(enviados.map((a) => a.accion)).toEqual(['corregir'])
    expect(enviados[0]).toMatchObject({ firma: 'firma-guardada' })
    expect(window.localStorage.getItem(CLAVE)).toBeNull()
  })

  it('un error de la corrección no borra el borrador', async () => {
    simular(() => Response.json({ error: T.noSePudoCorregir }, { status: 502 }))
    conBorrador(borradorGuardado({ c1: largo, c2: largo }))
    fireEvent.change(screen.getAllByRole('textbox', { hidden: true })[0], { target: { value: `${largo} más` } })
    await waitFor(() => expect(guardado()).not.toBeNull())
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    await screen.findByRole('alert')
    expect(guardado()?.textos.c1).toBe(`${largo} más`)
  })

  it('CQ3: «Volver a la materia» sale sin diálogo y guarda el borrador (0 removeItem; CQ7a: más la marca de salida)', async () => {
    simular()
    conBorrador(borradorGuardado({ c1: largo }))
    fireEvent.change(screen.getAllByRole('textbox', { hidden: true })[0], { target: { value: `${largo} más` } })
    await waitFor(() => expect(guardado()).not.toBeNull())
    const volver = screen.getByRole('button', { name: T.volverALaMateria })
    await waitFor(() => expect((volver as HTMLButtonElement).disabled).toBe(false))
    const poner = vi.spyOn(Storage.prototype, 'setItem')
    const sacar = vi.spyOn(Storage.prototype, 'removeItem')
    fireEvent.click(volver)
    expect(alTerminar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(poner).toHaveBeenCalledTimes(2)
    expect(poner.mock.calls.map((c) => String(c[0])).some((k) => k.startsWith('maestria:trabajo-practico:salio:'))).toBe(true)
    expect(sacar).not.toHaveBeenCalled()
    expect(guardado()?.textos.c1).toBe(`${largo} más`)
    poner.mockRestore()
    sacar.mockRestore()
  })

  it('CQ3: un trabajo recién armado y sin escribir también se guarda al volver a la materia', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7, nombre: 'Didáctica' }} temas={['Fracciones']} alTerminar={alTerminar} />)
    await screen.findAllByRole('textbox', { hidden: true })
    const volver = screen.getByRole('button', { name: T.volverALaMateria })
    await waitFor(() => expect((volver as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(volver)
    expect(alTerminar).toHaveBeenCalledTimes(1)
    expect(guardado()?.firma).toBe('f1')
    expect(guardado()?.consignas).toHaveLength(2)
  })

  it('CQ3: con la firma ya entregada (409) se descarta el borrador y se avisa, sin reintento', async () => {
    simular(() => Response.json({ error: T.yaEntregado, entregado: true, codigo: 'ya_entregado' }, { status: 409 }))
    conBorrador(borradorGuardado({ c1: largo, c2: largo }))
    fireEvent.change(screen.getAllByRole('textbox', { hidden: true })[0], { target: { value: `${largo} más` } })
    await waitFor(() => expect(guardado()).not.toBeNull())
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    expect((await screen.findByRole('alert')).textContent).toContain(T.yaEntregado)
    expect(guardado()).toBeNull()
    expect(screen.queryByRole('button', { name: T.entregar })).toBeNull()
    // C485 · «Probar de nuevo» es solo para el armado: acá armaría otro trabajo y contaría otra práctica.
    expect(screen.queryByRole('button', { name: T.probarDeNuevo })).toBeNull()
    expect(screen.getAllByRole('button', { name: T.volverALaMateria })).toHaveLength(1)
  })

  it('CQ3: con la entrega corrigiéndose (409 corrigiendo) se avisa y el borrador se conserva para reintentar', async () => {
    simular(() => Response.json({ error: T.entregaEnCurso, codigo: 'corrigiendo' }, { status: 409 }))
    conBorrador(borradorGuardado({ c1: largo, c2: largo }))
    fireEvent.change(screen.getAllByRole('textbox', { hidden: true })[0], { target: { value: `${largo} más` } })
    await waitFor(() => expect(guardado()).not.toBeNull())
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    expect((await screen.findByRole('alert')).textContent).toContain(T.entregaEnCurso)
    expect(guardado()).not.toBeNull()
    expect(screen.getByRole('button', { name: T.entregar })).toBeTruthy()
  })

  describe('CV2 · el foco al seguir un trabajo empezado', () => {
    it('con la consigna 1 completa y la 2 vacía, el foco termina en el segundo campo', () => {
      simular()
      conBorrador(borradorGuardado({ c1: largo }))
      expect(document.activeElement).toBe(screen.getAllByRole('textbox', { hidden: true })[1])
    })

    it('con todas completas, el foco va al primero', () => {
      simular()
      conBorrador(borradorGuardado({ c1: largo, c2: largo }))
      expect(document.activeElement).toBe(screen.getAllByRole('textbox', { hidden: true })[0])
    })

    it('sin borrador (recién pedido), ningún campo tiene el foco', async () => {
      simular()
      render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
      const campos = await screen.findAllByRole('textbox', { hidden: true })
      await vaciarPromesas()
      expect(campos.includes(document.activeElement as HTMLElement)).toBe(false)
    })

    it('montado dos veces (StrictMode) enfoca una sola vez', () => {
      simular()
      const enfocar = vi.spyOn(HTMLTextAreaElement.prototype, 'focus')
      try {
        const b = borradorGuardado({ c1: largo })
        render(
          <StrictMode>
            <TrabajoPractico materia={{ id: 7, nombre: 'Didáctica' }} temas={b.temas} tipoDeTrabajo={b.tipoDeTrabajo} borrador={b} alTerminar={alTerminar} />
          </StrictMode>,
        )
        expect(enfocar).toHaveBeenCalledTimes(1)
      } finally {
        enfocar.mockRestore()
      }
    })
  })

  it('un localStorage lleno no rompe lo que se escribe', async () => {
    simular()
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('lleno')
    })
    try {
      conBorrador(borradorGuardado())
      fireEvent.change(screen.getAllByRole('textbox', { hidden: true })[0], { target: { value: largo } })
      expect((screen.getAllByRole('textbox', { hidden: true })[0] as HTMLTextAreaElement).value).toBe(largo)
      expect(setItem).toHaveBeenCalled()
    } finally {
      setItem.mockRestore()
    }
  })
})
