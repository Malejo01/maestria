// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const { refrescar } = vi.hoisted(() => ({ refrescar: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refrescar }) }))

import { BancoDelPrograma, type PropsDelBanco } from './banco-del-programa'
import { formatearUsd } from '@/lib/gasto-ia'
import { BANCO_DEL_PROGRAMA as T } from '@/lib/textos'

// Datos ficticios.
const preguntas = [
  { id: 5, temaClave: 'tema a', tipo: 'multiple_choice', texto: '¿Cuánto es 2 más 2?', huella: 'abcdef1234567890', respuesta: '4' },
  { id: 6, temaClave: 'tema a', tipo: 'multiple_choice', texto: '¿Cuánto es 3 más 3?', huella: '1234567890abcdef', respuesta: '6' },
]
const base: PropsDelBanco = {
  programaClave: 'ficticio',
  unidades: [
    { numero: 1, nombre: 'Límites', faltan: 3, estimado: { medianaUsd: 0.4, p90Usd: 0.8, sinMedir: false }, temas: [{ clave: 'tema a', nombre: 'Tema A', activas: 12, retiradas: 1, preguntas, listaRetiradas: [{ id: 9, temaClave: 'tema a', tipo: 'true_false', texto: '¿El cero es par?', huella: 'ffff000011112222', respuesta: 'Verdadero' }] }] },
    { numero: 2, nombre: 'Derivadas', faltan: 15, estimado: { medianaUsd: 0.2, p90Usd: 0.4, sinMedir: true }, temas: [{ clave: 'tema c', nombre: 'Tema C', activas: 0, retiradas: 0, preguntas: [], listaRetiradas: [] }] },
  ],
  sinTema: [{ clave: 'tema viejo', nombre: 'Tema viejo', activas: 2, retiradas: 0, preguntas: [], listaRetiradas: [] }],
  tope: 0.5,
  gastadoHoyUsd: 1.25,
}

let fetchEspiado: ReturnType<typeof vi.fn>
beforeEach(() => {
  refrescar.mockClear()
  fetchEspiado = vi.fn(async () => new Response(JSON.stringify({ estado: 'terminado', preguntasNuevas: 4, gastadoUsd: 0.31, faltan: 0 }), { status: 200 }))
  vi.stubGlobal('fetch', fetchEspiado)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('BancoDelPrograma: el stock', () => {
  it('muestra por unidad y tema cuántas activas y cuántas retiradas, y lo que quedó sin tema', () => {
    const { container } = render(<BancoDelPrograma {...base} />)
    const u1 = container.querySelector('[data-unidad="1"]') as HTMLElement
    expect(within(u1).getByText(T.unidad(1, 'Límites'))).toBeTruthy()
    expect(within(u1).getByText(T.stock(12, 1))).toBeTruthy()
    expect(within(container.querySelector('[data-unidad="2"]') as HTMLElement).getByText(T.stock(0, 0))).toBeTruthy()
    const sin = container.querySelector('[data-sin-tema]') as HTMLElement
    expect(within(sin).getByText('Tema viejo')).toBeTruthy()
    expect(within(sin).getByText(T.stock(2, 0))).toBeTruthy()
  })

  it('dice cuánto falta para completar cada unidad', () => {
    render(<BancoDelPrograma {...base} />)
    // Unidad 1: 1 tema, meta 15, faltan 3 → tiene 12. Unidad 2: faltan 15 → tiene 0.
    expect(screen.getByText('Tiene 12 de 15 preguntas. Faltan 3.')).toBeTruthy()
    expect(screen.getByText(T.faltan(0, 15, 15))).toBeTruthy()
  })

  it('«Faltan» dice la meta: «Tiene 24 de 30 preguntas. Faltan 6.»', () => {
    expect(T.faltan(24, 30, 6)).toBe('Tiene 24 de 30 preguntas. Faltan 6.')
    expect(T.faltan(14, 15, 1)).toBe('Tiene 14 de 15 preguntas. Falta 1.')
  })

  it('un tema sin preguntas muestra «vacía» y no un enlace «Ver 0 preguntas»', () => {
    const { container } = render(<BancoDelPrograma {...base} />)
    const tema = container.querySelector('[data-unidad="2"] [data-tema="tema c"]') as HTMLElement
    expect(within(tema).getByText(T.preguntas.vacia)).toBeTruthy()
    expect(tema.querySelector('summary')).toBeNull()
    expect(within(tema).queryByText(/Ver 0/)).toBeNull()
  })
})

describe('BancoDelPrograma: sin la variable del tope', () => {
  it('muestra el stock y ningún botón «Armar banco»', () => {
    render(<BancoDelPrograma {...base} tope={null} />)
    expect(screen.getByText(T.stock(12, 1))).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Armar banco/ })).toBeNull()
    expect(screen.getByText(T.sinTope)).toBeTruthy()
    // Retirar sigue estando.
    expect(screen.getAllByRole('button', { name: /Retirar la pregunta/ }).length).toBe(2)
  })
})

describe('BancoDelPrograma: armar', () => {
  const abrir = (numero = 2) => fireEvent.click(screen.getByRole('button', { name: T.armarUnidad(numero) }))

  it('el diálogo muestra el estimado, el tope y lo gastado hoy ANTES de llamar a nada', async () => {
    render(<BancoDelPrograma {...base} topeDiarioUsd={15} />)
    abrir(2)
    const dialogo = await screen.findByRole('alertdialog')
    const texto = dialogo.textContent ?? ''
    expect(texto).toContain(T.dialogo.titulo(2, 'Derivadas'))
    expect(texto).toContain('Se piden 15 preguntas nuevas para completar la unidad.')
    expect(texto).toMatch(/Estimado, caso típico: US\$\s*0,20/)
    expect(texto).toMatch(/Estimado, caso caro: US\$\s*0,40/)
    expect(texto).toMatch(/Tope de este lote: US\$\s*0,50/)
    expect(texto).toContain(T.dialogo.pozo(formatearUsd(1.25, 4), formatearUsd(15, 4), formatearUsd(13.75, 4)))
    expect(texto).toContain(T.dialogo.sinMedir) // la unidad 2 viene «sin medir»
    expect(fetchEspiado).not.toHaveBeenCalled()
  })

  it('«Confirmar y armar» es el primario relleno y «Cancelar» el secundario', async () => {
    render(<BancoDelPrograma {...base} />)
    abrir(2)
    const confirmar = await screen.findByRole('button', { name: T.dialogo.confirmar })
    const cancelar = screen.getByRole('button', { name: T.dialogo.cancelar })
    expect(confirmar.className).toContain('bg-accion')
    expect(cancelar.className).not.toContain('bg-accion')
  })

  it('los textos del diálogo son los del Borrador COM2g', () => {
    expect(T.dialogo.tope('US$ 0,50')).toContain('US$ 0,50')
    expect(T.dialogo.tope('US$ 0,50')).toContain('Cuando se llegue a ese monto, se frena: las preguntas que ya se generaron quedan guardadas.')
    expect(T.detalle).toBe('Preguntas ya verificadas que se muestran a las alumnas sin usar IA.')
    expect(T.dialogo.detalle(1)).toMatch(/^Se pide 1 pregunta nueva para completar la unidad\./)
  })

  it('«Cancelar» cierra el diálogo y no hace ningún pedido', async () => {
    render(<BancoDelPrograma {...base} />)
    abrir(2)
    fireEvent.click(await screen.findByRole('button', { name: T.dialogo.cancelar }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(fetchEspiado).not.toHaveBeenCalled()
    expect(refrescar).not.toHaveBeenCalled()
  })

  it('«Confirmar» manda la unidad y el estimado que vio, y después refresca y cuenta el resultado', async () => {
    render(<BancoDelPrograma {...base} />)
    abrir(2)
    fireEvent.click(await screen.findByRole('button', { name: T.dialogo.confirmar }))
    await waitFor(() => expect(fetchEspiado).toHaveBeenCalledTimes(1))
    const [url, init] = fetchEspiado.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/admin/programas/ficticio/banco')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ unidad: 2, estimadoVisto: 0.4 })
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Lote terminado: 4 preguntas nuevas/))
    expect(refrescar).toHaveBeenCalled()
  })

  it('si el servidor dice que ya hay un lote corriendo, lo cuenta sin cerrar el diálogo', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ error: T.errores.yaCorriendo, codigo: 'lote_corriendo' }), { status: 409 }))
    render(<BancoDelPrograma {...base} />)
    abrir(1)
    fireEvent.click(await screen.findByRole('button', { name: T.dialogo.confirmar }))
    expect((await screen.findAllByText(T.errores.yaCorriendo)).length).toBeGreaterThan(0)
    expect(screen.getByRole('alertdialog')).toBeTruthy()
  })

  it('ante un 409 estimado_cambio refresca (no reenvía el estimado viejo), cierra el diálogo y avisa', async () => {
    const texto = T.errores.estimadoCambio('US$ 0,90')
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ error: texto, codigo: 'estimado_cambio', p90Usd: 0.9 }), { status: 409 }))
    render(<BancoDelPrograma {...base} />)
    abrir(1)
    fireEvent.click(await screen.findByRole('button', { name: T.dialogo.confirmar }))
    await waitFor(() => expect(refrescar).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.getByRole('status').textContent).toContain(texto)
    expect(fetchEspiado).toHaveBeenCalledTimes(1)
  })

  it('un lote cortado dice cuánto falta', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ estado: 'cortado', preguntasNuevas: 9, gastadoUsd: 0.5, faltan: 6 }), { status: 200 }))
    render(<BancoDelPrograma {...base} />)
    abrir(1)
    fireEvent.click(await screen.findByRole('button', { name: T.dialogo.confirmar }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/El lote se cortó: 9 preguntas nuevas.*Faltan 6 preguntas/))
  })
})

describe('BancoDelPrograma: lo que se ve de un tema lleno', () => {
  it('si el tema tiene más activas que las listadas, dice que se ven las primeras N', () => {
    render(<BancoDelPrograma {...base} />) // Tema A: 12 activas, 2 listadas
    expect(screen.getByText(T.preguntas.primeras(2))).toBeTruthy()
  })
})

describe('BancoDelPrograma: retirar', () => {
  it('el título del diálogo nombra la pregunta por su enunciado, sin el id técnico, y el enunciado va debajo', async () => {
    render(<BancoDelPrograma {...base} />)
    fireEvent.click(screen.getByRole('button', { name: T.retirar.botonDe(T.preguntas.clave(5, 'abcdef1234567890')) }))
    const dialogo = await screen.findByRole('alertdialog')
    expect(within(dialogo).getByText('¿Retirar «¿Cuánto es 2 más 2?»?')).toBeTruthy()
    expect(dialogo.textContent).not.toContain('#5')
    expect(within(dialogo).getByText('¿Cuánto es 2 más 2?')).toBeTruthy()
  })

  it('cada fila dice el tipo de pregunta debajo del enunciado', () => {
    render(<BancoDelPrograma {...base} />)
    expect(screen.getAllByText(T.preguntas.tipos.multiple_choice).length).toBe(2)
  })

  it('lista las preguntas por tema con la clave a la vista, y «Retirar» pide confirmar y manda el id', async () => {
    render(<BancoDelPrograma {...base} />)
    expect(screen.getByText('¿Cuánto es 2 más 2?')).toBeTruthy()
    expect(screen.getByText(T.preguntas.clave(5, 'abcdef1234567890'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.retirar.botonDe(T.preguntas.clave(5, 'abcdef1234567890')) }))
    expect(fetchEspiado).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: T.retirar.confirmar }))
    await waitFor(() => expect(fetchEspiado).toHaveBeenCalledTimes(1))
    const [url, init] = fetchEspiado.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/admin/programas/ficticio/banco')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ preguntaId: 5 })
    await waitFor(() => expect(refrescar).toHaveBeenCalled())
  })

  it('«Cancelar» al retirar no hace ningún pedido', async () => {
    render(<BancoDelPrograma {...base} />)
    fireEvent.click(screen.getByRole('button', { name: T.retirar.botonDe(T.preguntas.clave(6, '1234567890abcdef')) }))
    fireEvent.click(await screen.findByRole('button', { name: T.retirar.cancelar }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(fetchEspiado).not.toHaveBeenCalled()
  })
})

describe('BancoDelPrograma: respuesta correcta a la vista (COM9d)', () => {
  it('cada fila muestra la respuesta correcta debajo del enunciado, en nota suave', () => {
    render(<BancoDelPrograma {...base} />)
    const r = screen.getByText(T.preguntas.respuesta('4'))
    expect(r.className).toContain('nota')
    expect(r.className).toContain('text-texto-suave')
    expect(screen.getByText(T.preguntas.respuesta('6'))).toBeTruthy()
  })

  it('sin respuesta escrita lo dice, no deja la fila muda', () => {
    const sin = { ...base, unidades: [{ ...base.unidades[0], temas: [{ ...base.unidades[0].temas[0], preguntas: [{ ...preguntas[0], respuesta: '' }] }] }] }
    render(<BancoDelPrograma {...sin} />)
    expect(screen.getByText(T.preguntas.sinRespuesta)).toBeTruthy()
  })
})

describe('BancoDelPrograma: reactivar una retirada (COM9d)', () => {
  const abrirRetiradas = () => fireEvent.click(screen.getByText(T.retiradas.resumen(1)))

  it('«Ver 1 retirada» está plegada y solo aparece en el tema que tiene retiradas', () => {
    const { container } = render(<BancoDelPrograma {...base} />)
    expect(screen.getAllByText(/Ver \d+ retiradas?/).length).toBe(1)
    const detalle = screen.getByText(T.retiradas.resumen(1)).closest('details') as HTMLDetailsElement
    expect(detalle.open).toBe(false)
    expect(container.querySelector('[data-unidad="2"] [data-retiradas]')).toBeNull()
  })

  it('cada retirada tiene «Reactivar», con su enunciado, tipo y respuesta', () => {
    render(<BancoDelPrograma {...base} />)
    abrirRetiradas()
    expect(screen.getByText('¿El cero es par?')).toBeTruthy()
    expect(screen.getByText(T.preguntas.respuesta('Verdadero'))).toBeTruthy()
    expect(screen.getByRole('button', { name: T.retiradas.reactivarDe(T.preguntas.clave(9, 'ffff000011112222')) })).toBeTruthy()
  })

  it('«Reactivar» manda el id con la acción, anuncia el resultado y refresca', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    render(<BancoDelPrograma {...base} />)
    abrirRetiradas()
    fireEvent.click(screen.getByRole('button', { name: T.retiradas.reactivarDe(T.preguntas.clave(9, 'ffff000011112222')) }))
    await waitFor(() => expect(fetchEspiado).toHaveBeenCalledTimes(1))
    const [url, init] = fetchEspiado.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/admin/programas/ficticio/banco')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ preguntaId: 9, accion: 'reactivar' })
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(T.retiradas.reactivada))
    expect(refrescar).toHaveBeenCalled()
  })

  /** Las props que llegan del `router.refresh()`: el tema A con estas retiradas. */
  const conRetiradas = (lista: PropsDelBanco['sinTema'][number]['listaRetiradas']): PropsDelBanco => ({
    ...base,
    unidades: [{ ...base.unidades[0], temas: [{ ...base.unidades[0].temas[0], retiradas: lista.length, listaRetiradas: lista }] }, base.unidades[1]],
  })
  const nueve = base.unidades[0].temas[0].listaRetiradas[0]
  const diez = { ...nueve, id: 10, texto: '¿El uno es primo?', huella: 'eeee000011112222' }
  const reactivarLaNueve = async () => {
    fireEvent.click(screen.getByRole('button', { name: T.retiradas.reactivarDe(T.preguntas.clave(9, 'ffff000011112222')) }))
    await waitFor(() => expect(refrescar).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText(T.retiradas.reactivando)).toBeNull())
  }

  it('si era la última retirada, al llegar el refresco el foco va al tema', async () => {
    const { container, rerender } = render(<BancoDelPrograma {...base} />)
    abrirRetiradas()
    await reactivarLaNueve()
    rerender(<BancoDelPrograma {...conRetiradas([])} />)
    expect(document.activeElement).toBe(container.querySelector('[data-tema="tema a"]'))
  })

  it('si quedan otras, al llegar el refresco el foco va a «Ver N retiradas»', async () => {
    const { rerender } = render(<BancoDelPrograma {...conRetiradas([nueve, diez])} />)
    fireEvent.click(screen.getByText(T.retiradas.resumen(2)))
    await reactivarLaNueve()
    rerender(<BancoDelPrograma {...conRetiradas([diez])} />)
    expect(document.activeElement).toBe(screen.getByText(T.retiradas.resumen(1)))
  })

  it('con la lista recortada (entra otra en el lugar de la reactivada) el foco igual vuelve a «Ver N retiradas»', async () => {
    const { rerender } = render(<BancoDelPrograma {...base} />)
    abrirRetiradas()
    await reactivarLaNueve()
    rerender(<BancoDelPrograma {...conRetiradas([diez])} />)
    expect(document.activeElement).toBe(screen.getByText(T.retiradas.resumen(1)))
  })

  it('si falla, lo dice en el aviso y no refresca', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 500 }))
    render(<BancoDelPrograma {...base} />)
    abrirRetiradas()
    fireEvent.click(screen.getByRole('button', { name: /Reactivar la pregunta/ }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(T.errores.reactivar))
    expect(refrescar).not.toHaveBeenCalled()
  })
})

describe('BancoDelPrograma: el último lote y el que corre (L9-1)', () => {
  const lote = { estado: 'fallido' as const, gastadoUsd: 0.12, preguntasNuevas: 0, empezadoEl: '2026-12-27T02:05:00.000Z' }

  it('la unidad muestra estado, gastado y fecha en hora argentina; la que no tiene lote, nada', () => {
    const { container } = render(<BancoDelPrograma {...base} lotes={{ 1: lote }} />)
    const linea = container.querySelector('[data-unidad="1"] [data-ultimo-lote]') as HTMLElement
    expect(linea.textContent).toBe(T.ultimoLote.linea('falló', 0, formatearUsd(0.12, 4), '26 dic · 23:05'))
    expect(container.querySelector('[data-unidad="2"] [data-ultimo-lote]')).toBeNull()
  })

  it('con un lote corriendo dice desde cuándo, esconde «Armar banco» y ofrece volver a leer', () => {
    render(<BancoDelPrograma {...base} corriendoDesde="2026-12-26T17:18:00.000Z" />)
    expect(screen.queryByRole('button', { name: /Armar banco/ })).toBeNull()
    expect(screen.getAllByText(T.ultimoLote.corriendo('14:18'))).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: T.ultimoLote.volverALeerDe(1) }))
    expect(refrescar).toHaveBeenCalledTimes(1)
  })
})

describe('BancoDelPrograma: un error que no mienta (L9-1)', () => {
  const confirmar = () => {
    fireEvent.click(screen.getByRole('button', { name: T.armarUnidad(1) }))
    fireEvent.click(screen.getByRole('button', { name: T.dialogo.confirmar }))
  }

  it.each([
    ['la red se cae', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['500', async () => new Response(JSON.stringify({ error: T.errores.sinSaber, codigo: 'sin_saber' }), { status: 500 })],
    ['504 con HTML', async () => new Response('<html>timeout</html>', { status: 504 })],
    ['200 que no es JSON', async () => new Response('<html></html>', { status: 200 })],
  ])('%s: avisa que puede haber gastado, cierra el diálogo y vuelve a leer', async (_nombre, responder) => {
    fetchEspiado.mockImplementationOnce(responder)
    render(<BancoDelPrograma {...base} />)
    confirmar()
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.errores.sinSaber))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(refrescar).toHaveBeenCalledTimes(1)
  })

  it('un 400 sigue diciendo lo de hoy, sin refrescar', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ error: T.errores.generico }), { status: 400 }))
    render(<BancoDelPrograma {...base} />)
    confirmar()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(T.errores.generico))
    expect(refrescar).not.toHaveBeenCalled()
  })
})

describe('BancoDelPrograma: el margen del día (L9-2)', () => {
  const abrir = () => fireEvent.click(screen.getByRole('button', { name: T.armarUnidad(1) }))

  it('con margen: el tope diario, lo que quedaría en el peor caso y el botón de confirmar', () => {
    render(<BancoDelPrograma {...base} topeDiarioUsd={15} />)
    abrir()
    const dialogo = screen.getByRole('alertdialog')
    expect(within(dialogo).getByText(T.dialogo.pozo(formatearUsd(1.25, 4), formatearUsd(15, 4), formatearUsd(13.75, 4)))).toBeTruthy()
    expect(within(dialogo).getByText(T.dialogo.quedaria(formatearUsd(13.25, 4)))).toBeTruthy()
    expect(within(dialogo).getByRole('button', { name: T.dialogo.confirmar })).toBeTruthy()
  })

  it('sin lectura de lo gastado sigue mostrando el tope diario', () => {
    render(<BancoDelPrograma {...base} gastadoHoyUsd={null} topeDiarioUsd={15} />)
    abrir()
    const dialogo = screen.getByRole('alertdialog')
    expect(within(dialogo).getByText(T.dialogo.topeDiario(formatearUsd(15, 4)))).toBeTruthy()
    expect(dialogo.textContent).not.toContain('ya se gastaron')
    expect(within(dialogo).getByRole('button', { name: T.dialogo.confirmar })).toBeTruthy()
  })

  it('sin margen: lo explica y no ofrece confirmar', () => {
    render(<BancoDelPrograma {...base} topeDiarioUsd={1.5} />)
    abrir()
    const dialogo = screen.getByRole('alertdialog')
    expect(within(dialogo).getByText(T.errores.sinMargen(formatearUsd(1.25, 4), formatearUsd(1.5, 4), formatearUsd(0.5, 4)))).toBeTruthy()
    expect(within(dialogo).queryByRole('button', { name: T.dialogo.confirmar })).toBeNull()
    expect(refrescar).not.toHaveBeenCalled()
    fireEvent.click(within(dialogo).getByRole('button', { name: T.dialogo.cancelar }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(fetchEspiado).not.toHaveBeenCalled()
    // Al cerrarlo vuelve a leer: el gasto de 24 h pudo haber bajado.
    expect(refrescar).toHaveBeenCalledTimes(1)
  })

  it('si el servidor responde «sin_margen», cierra, avisa y vuelve a leer', async () => {
    const texto = T.errores.sinMargen('USD 14,9000', 'USD 15,0000', 'USD 0,5000')
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ error: texto, codigo: 'sin_margen' }), { status: 409 }))
    render(<BancoDelPrograma {...base} />)
    abrir()
    fireEvent.click(screen.getByRole('button', { name: T.dialogo.confirmar }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(texto))
    expect(refrescar).toHaveBeenCalledTimes(1)
  })
})

