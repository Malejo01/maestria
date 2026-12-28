// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const { refrescar } = vi.hoisted(() => ({ refrescar: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refrescar }) }))
// El máximo por pedido se baja solo en el test que lo prueba: tildar 201 casillas tarda un minuto.
const { maximo } = vi.hoisted(() => ({ maximo: { valor: 200 } }))
vi.mock('@/lib/programas-compartidos-banco', async (importar) => ({
  ...(await importar<typeof import('@/lib/programas-compartidos-banco')>()),
  get MAXIMO_DE_IDS_POR_RETIRO() {
    return maximo.valor
  },
}))

import { BancoDelPrograma, type PropsDelBanco } from './banco-del-programa'
import { formatearUsd } from '@/lib/gasto-ia'
import { BANCO_DEL_PROGRAMA as T } from '@/lib/textos'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

// Datos ficticios.
const preguntas = [
  { id: 5, temaClave: 'tema a', tipo: 'multiple_choice', texto: '¿Cuánto es 2 más 2?', huella: 'abcdef1234567890', respuesta: '4' },
  { id: 6, temaClave: 'tema a', tipo: 'multiple_choice', texto: '¿Cuánto es 3 más 3?', huella: '1234567890abcdef', respuesta: '6' },
]
const base: PropsDelBanco = {
  programaClave: 'ficticio',
  programaNombre: 'Materia ficticia',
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

  it('L13.3 · después de armar dice qué se descartó, en una línea que corta palabras', async () => {
    const desglose = { verificador: 2, vencido: 0, dedup: 1, reglas: 3, sobrante: 0 }
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ estado: 'terminado', preguntasNuevas: 9, gastadoUsd: 0.5, faltan: 0, descartadas: 6, desglose, despuesDeVerificar: 2 }), { status: 200 }))
    render(<BancoDelPrograma {...base} />)
    abrir()
    fireEvent.click(screen.getByRole('button', { name: T.dialogo.confirmar }))
    const linea = await screen.findByText(`6 descartadas: ${T.resultado.motivos.verificador} 2, ${T.resultado.motivos.dedup} 1, ${T.resultado.motivos.reglas} 3 (después de verificar: 2).`)
    expect(linea.className).toContain('break-words')
    expect(screen.getByRole('status').contains(linea)).toBe(true)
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
    expect(screen.getAllByText(T.preguntas.tipos.multiple_choice, { selector: 'p' }).length).toBe(2)
  })

  it('lista las preguntas por tema con la clave a la vista, y «Retirar» pide confirmar y manda el id', async () => {
    render(<BancoDelPrograma {...base} />)
    expect(screen.getByText('¿Cuánto es 2 más 2?')).toBeTruthy()
    expect(screen.getByText(T.preguntas.clave(5, 'abcdef1234567890'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.retirar.botonDe(T.preguntas.clave(5, 'abcdef1234567890')) }))
    expect(fetchEspiado).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('radio', { name: T.varias.motivos.clave }))
    fireEvent.click(screen.getByRole('button', { name: T.retirar.confirmar }))
    await waitFor(() => expect(fetchEspiado).toHaveBeenCalledTimes(1))
    const [url, init] = fetchEspiado.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/admin/programas/ficticio/banco')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ preguntaId: 5, motivo: 'clave' })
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
    expect(linea.textContent).toBe(T.ultimoLote.linea('falló', 0, formatearUsd(0.12, 4), '26 dic · 23:05') + T.ultimoLote.revisar)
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

// ─── L12.2 · La revisión del banco ──────────────────────────────────────────────────────────────────────────────

const completaMC = { id: 'q5', type: 'multiple_choice', difficulty: 'facil', question: '¿Cuánto es 2 más 2?', options: ['tres', 'cuatro'], correctAnswer: 1, explanation: 'Se suman las dos unidades.' }
const conTipos: PropsDelBanco = {
  ...base,
  unidades: [
    {
      ...base.unidades[0],
      temas: [
        {
          ...base.unidades[0].temas[0],
          activas: 2,
          preguntas: [{ ...preguntas[0], completa: completaMC as never }, { ...preguntas[1], tipo: 'numeric', texto: '¿Cuánto es 3 más 3?' }],
        },
      ],
    },
    { ...base.unidades[1], temas: [{ clave: 'tema c', nombre: 'Tema C', activas: 1, retiradas: 0, preguntas: [{ id: 20, temaClave: 'tema c', tipo: 'multiple_choice', texto: '¿Derivada de x?', huella: 'cccc000011112222', respuesta: '1' }], listaRetiradas: [] }] },
  ],
}
const c5 = T.preguntas.clave(5, 'abcdef1234567890')
const c6 = T.preguntas.clave(6, '1234567890abcdef')
const c20 = T.preguntas.clave(20, 'cccc000011112222')
const elegirTipo = (valor: string) => fireEvent.change(screen.getByLabelText(T.filtros.tipo), { target: { value: valor } })
const elegirTema = (valor: string) => fireEvent.change(screen.getByLabelText(T.filtros.tema), { target: { value: valor } })
const cuenta = (c: HTMLElement) => c.querySelector('[data-cuenta-del-filtro]') as HTMLElement

describe('BancoDelPrograma: filtros (L12.2)', () => {
  it('la región de la cuenta está montada, viva y vacía sin filtro', () => {
    const { container } = render(<BancoDelPrograma {...conTipos} />)
    expect(cuenta(container).getAttribute('aria-live')).toBe('polite')
    expect(cuenta(container).textContent).toBe('')
  })

  it('por tipo: deja solo ese tipo, esconde lo vacío y dice cuántas quedan', () => {
    const { container } = render(<BancoDelPrograma {...conTipos} />)
    elegirTipo('numeric')
    expect(screen.getByText('¿Cuánto es 3 más 3?')).toBeTruthy()
    expect(screen.queryByText('¿Cuánto es 2 más 2?')).toBeNull()
    expect(container.querySelector('[data-unidad="2"]')).toBeNull()
    expect(container.querySelector('[data-sin-tema]')).toBeNull()
    expect(cuenta(container).textContent).toContain(T.filtros.resultado(1, 0))
  })

  it('por tema, combinado con el tipo, y sin resultados lo dice', () => {
    const { container } = render(<BancoDelPrograma {...conTipos} />)
    elegirTema('tema c')
    expect(screen.getByText('¿Derivada de x?')).toBeTruthy()
    expect(container.querySelector('[data-unidad="1"]')).toBeNull()
    expect(cuenta(container).textContent).toContain(T.filtros.resultado(1, 0))
    elegirTipo('numeric')
    expect(screen.queryByText('¿Derivada de x?')).toBeNull()
    expect(cuenta(container).textContent).toContain(T.filtros.resultado(0, 0))
    fireEvent.click(screen.getByRole('button', { name: T.filtros.quitar }))
    expect(screen.getByText('¿Cuánto es 2 más 2?')).toBeTruthy()
    expect(cuenta(container).textContent).toBe('')
  })

  it('también filtra las retiradas', () => {
    const { container } = render(<BancoDelPrograma {...conTipos} />)
    elegirTipo('true_false')
    expect(screen.getByText('¿El cero es par?')).toBeTruthy()
    expect(cuenta(container).textContent).toContain(T.filtros.resultado(0, 1))
  })
})

describe('BancoDelPrograma: ver completa (L12.2)', () => {
  it('muestra opciones, la clave marcada y la explicación, y se pliega', async () => {
    render(<BancoDelPrograma {...conTipos} />)
    expect(screen.queryByText('Se suman las dos unidades.')).toBeNull()
    const ver = screen.getByRole('button', { name: T.completaVista.verDe(c5) })
    expect(ver.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(ver)
    await screen.findByText('Se suman las dos unidades.')
    const vista = document.querySelector('[data-pregunta="5"] [data-pregunta-completa]') as HTMLElement
    expect(vista.textContent).toContain('tres')
    expect(vista.textContent).toContain('cuatro')
    expect(vista.textContent).toContain('Se suman las dos unidades.')
    expect(vista.querySelector('.sr-only')?.closest('li')?.textContent).toContain('cuatro')
    fireEvent.click(screen.getByRole('button', { name: T.completaVista.ocultarDe(c5) }))
    expect(document.querySelector('[data-pregunta-completa]')).toBeNull()
  })

  it('una pregunta que no llegó entera lo dice en vez de romperse', () => {
    render(<BancoDelPrograma {...conTipos} />)
    fireEvent.click(screen.getByRole('button', { name: T.completaVista.verDe(c6) }))
    expect(screen.getByText(T.completaVista.noSePuede)).toBeTruthy()
  })
})

describe('BancoDelPrograma: retirar varias (L12.2)', () => {
  const elegir = (clave: string) => fireEvent.click(screen.getByRole('checkbox', { name: T.varias.elegirDe(clave) }))
  const abrir = (n: number) => fireEvent.click(screen.getByRole('button', { name: T.varias.retirar(n) }))
  const confirmar = () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: T.varias.confirmar }))

  it('sin selección no hay botón; con selección dice cuántas y «Quitar selección» la borra', () => {
    render(<BancoDelPrograma {...conTipos} />)
    expect(screen.queryByRole('button', { name: /^Retirar \d/ })).toBeNull()
    elegir(c5)
    elegir(c20)
    expect(screen.getByRole('button', { name: T.varias.retirar(2) })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.varias.quitar }))
    expect(screen.queryByRole('button', { name: /^Retirar \d/ })).toBeNull()
  })

  it('«Quitar selección» dice «Quitar» a la vista y conserva el nombre entero', () => {
    render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    const boton = screen.getByRole('button', { name: T.varias.quitar })
    expect(boton.textContent).toBe(T.varias.quitarCorto)
    expect(T.varias.quitar).toContain(T.varias.quitarCorto)
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })],
    ['«Cancelar»', () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: T.varias.cancelar }))],
  ])('cerrar sin retirar con %s devuelve el foco a «Retirar N»', async (_, cerrar) => {
    render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    abrir(1)
    cerrar()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.varias.retirar(1) })))
    expect(fetchEspiado).not.toHaveBeenCalled()
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })],
    ['«Cancelar»', () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: T.varias.cancelar }))],
  ])('después de un error de guardado, %s también devuelve el foco a «Retirar N»', async (_, cerrar) => {
    fetchEspiado.mockResolvedValueOnce(new Response('{}', { status: 500 }))
    render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    abrir(1)
    fireEvent.click(screen.getByRole('radio', { name: T.varias.motivos.clave }))
    confirmar()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(T.errores.retirarVarias))
    cerrar()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.varias.retirar(1) })))
  })

  it('lo que el filtro esconde no se retira', () => {
    render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    elegir(c20)
    elegirTema('tema c')
    expect(screen.getByRole('button', { name: T.varias.retirar(1) })).toBeTruthy()
  })

  it('pide el motivo; sin motivo o sin el texto de «otro» no llama', async () => {
    render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    abrir(1)
    confirmar()
    expect(screen.getByRole('alert').textContent).toBe(T.varias.faltaMotivo)
    fireEvent.click(screen.getByRole('radio', { name: T.varias.motivos.otro }))
    confirmar()
    expect(screen.getByRole('alert').textContent).toBe(T.varias.faltaDetalle)
    expect(fetchEspiado).not.toHaveBeenCalled()
  })

  it('manda ids y motivo, anuncia cuántas, limpia la selección y el foco va a la lista', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, cambiadas: 2 }), { status: 200 }))
    const { container } = render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    elegir(c20)
    abrir(2)
    fireEvent.click(screen.getByRole('radio', { name: T.varias.motivos.otro }))
    fireEvent.change(screen.getByLabelText(T.varias.detalleOtro), { target: { value: 'notación vieja' } })
    confirmar()
    await waitFor(() => expect(fetchEspiado).toHaveBeenCalledTimes(1))
    const [url, init] = fetchEspiado.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/admin/programas/ficticio/banco')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ preguntaIds: [5, 20], motivo: 'otro', detalle: 'notación vieja' })
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.varias.retiradas(2)))
    expect(refrescar).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /^Retirar \d/ })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector('[data-lista-del-banco]')))
  })

  it('el título nombra el tema si son todas de uno, y si no el programa', () => {
    render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    abrir(1)
    expect(screen.getByRole('alertdialog').textContent).toContain(T.varias.titulo(1, 'Tema A'))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: T.varias.cancelar }))
    elegir(c20)
    abrir(2)
    expect(screen.getByRole('alertdialog').textContent).toContain(T.varias.titulo(2, 'Materia ficticia'))
  })

  it('Enter en «otro» manda el formulario', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, cambiadas: 1 }), { status: 200 }))
    render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    abrir(1)
    fireEvent.click(screen.getByRole('radio', { name: T.varias.motivos.otro }))
    const campo = screen.getByLabelText(T.varias.detalleOtro)
    fireEvent.change(campo, { target: { value: 'vieja' } })
    fireEvent.submit(campo.closest('form')!)
    await waitFor(() => expect(fetchEspiado).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(refrescar).toHaveBeenCalled())
  })

  it('si falla, lo dice en el diálogo y conserva la selección', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response('{}', { status: 500 }))
    render(<BancoDelPrograma {...conTipos} />)
    elegir(c5)
    abrir(1)
    fireEvent.click(screen.getByRole('radio', { name: T.varias.motivos.clave }))
    confirmar()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(T.errores.retirarVarias))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: T.varias.cancelar }))
    expect(screen.getByRole('button', { name: T.varias.retirar(1) })).toBeTruthy()
    expect(refrescar).not.toHaveBeenCalled()
  })
})

describe('BancoDelPrograma: menores de la revisión (L12.2)', () => {
  const casilla = (clave: string) => screen.getByRole('checkbox', { name: T.varias.elegirDe(clave) }) as HTMLInputElement

  it('retirar de a una una tildada la saca de la selección: al reactivarla no vuelve tildada', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const { rerender } = render(<BancoDelPrograma {...conTipos} />)
    fireEvent.click(casilla(c5))
    fireEvent.click(screen.getByRole('button', { name: T.retirar.botonDe(c5) }))
    fireEvent.click(await screen.findByRole('radio', { name: T.varias.motivos.clave }))
    fireEvent.click(screen.getByRole('button', { name: T.retirar.confirmar }))
    await waitFor(() => expect(refrescar).toHaveBeenCalled())
    await vaciarPromesas()
    expect(screen.queryByRole('button', { name: /^Retirar \d/ })).toBeNull()
    // Las props de después de reactivarla: vuelve a estar entre las activas.
    rerender(<BancoDelPrograma {...conTipos} />)
    expect(casilla(c5).checked).toBe(false)
  })

  const base12 = { huella: 'abcdef1234567890', temaClave: 'tema a', texto: 't' }
  const comun = { id: 'q', difficulty: 'facil', question: 'Consigna ficticia', explanation: 'Porque sí.' }
  const tipos: [string, Record<string, unknown>][] = [
    ['multiple_choice', { options: ['a', 'b'], correctAnswer: 0 }],
    ['true_false', { correctAnswer: true }],
    ['numeric', { correctAnswer: 3, tolerance: 0 }],
    ['short_answer', { acceptedAnswers: ['a'] }],
    ['multiple_response', { options: ['a', 'b', 'c'], correctAnswers: [0, 1] }],
    ['matching', { pairs: [{ left: 'a', right: 'b' }] }],
    ['ordering', { items: ['a', 'b'] }],
    ['gapselect', { text: 'Un [[1]].', choices: ['a', 'b'] }],
    ['ddwtos', { text: 'Un [[1]].', choices: ['a', 'b'] }],
    ['missing_word', { text: 'Un [[1]].', options: ['a', 'b'], correctAnswer: 0 }],
    ['calculated', { plantilla: '{a}+1', formula: 'a+1', variables: [{ name: 'a', min: 1, max: 2, decimals: 0 }], valores: { a: 1 }, correctAnswer: 2, tolerance: 0.01 }],
    ['essay', { rubrica: [{ criterio: 'claridad' }] }],
  ]
  const conUna = (tipo: string, datos: Record<string, unknown>): PropsDelBanco => ({
    ...base,
    sinTema: [],
    unidades: [{ ...base.unidades[0], temas: [{ clave: 'tema a', nombre: 'Tema A', activas: 1, retiradas: 0, listaRetiradas: [], preguntas: [{ ...base12, id: 30, tipo, completa: { ...comun, type: tipo, ...datos } as never }] }] }],
  })

  it.each(tipos)('«Ver completa» y el filtro de tipo aceptan %s', async (tipo, datos) => {
    render(<BancoDelPrograma {...conUna(tipo, datos)} />)
    elegirTipo(tipo)
    expect((screen.getByLabelText(T.filtros.tipo) as HTMLSelectElement).value).toBe(tipo)
    fireEvent.click(screen.getByRole('button', { name: T.completaVista.verDe(T.preguntas.clave(30, base12.huella)) }))
    expect(screen.queryByText(T.completaVista.noSePuede)).toBeNull()
    await waitFor(() => expect(document.querySelector('[data-pregunta-completa]')?.textContent).toContain('Porque sí.'))
    expect(screen.getByText(ETIQUETA_DE_TIPO[tipo as keyof typeof ETIQUETA_DE_TIPO], { selector: 'p' })).toBeTruthy()
  })

  it('con más tildadas que el máximo «Retirar N» queda deshabilitado y dice por qué; al destildar una se puede', () => {
    maximo.valor = 1
    try {
      render(<BancoDelPrograma {...conTipos} />)
      fireEvent.click(casilla(c5))
      expect((screen.getByRole('button', { name: T.varias.retirar(1) }) as HTMLButtonElement).disabled).toBe(false)
      fireEvent.click(casilla(c20))
      const boton = screen.getByRole('button', { name: T.varias.retirar(2) }) as HTMLButtonElement
      expect(boton.disabled).toBe(true)
      expect(boton.getAttribute('aria-describedby')).toBe(screen.getByText(T.varias.demasiadas(1)).id)
      fireEvent.click(boton)
      expect(screen.queryByRole('alertdialog')).toBeNull()
      fireEvent.click(casilla(c20))
      expect(screen.queryByText(T.varias.demasiadas(1))).toBeNull()
    } finally {
      maximo.valor = 200
    }
  })
})

describe('L39-b · C525: un lote que no terminó', () => {
  const lote = (estado: 'fallido' | 'cortado' | 'terminado') => ({ 1: { estado, gastadoUsd: 0.1, preguntasNuevas: 0, empezadoEl: '2026-12-26T17:18:00.000Z' } })

  it.each(['fallido', 'cortado'] as const)('%s se ve en text-flojo y dice que se revise el stock', (estado) => {
    const { container } = render(<BancoDelPrograma {...base} lotes={lote(estado)} />)
    const linea = container.querySelector('[data-ultimo-lote]') as HTMLElement
    expect(linea.className).toContain('text-flojo')
    expect(linea.textContent).toContain('Falló: revisá el stock antes de volver a armar.')
  })

  it('terminado sigue igual', () => {
    const { container } = render(<BancoDelPrograma {...base} lotes={lote('terminado')} />)
    const linea = container.querySelector('[data-ultimo-lote]') as HTMLElement
    expect(linea.className).not.toContain('text-flojo')
    expect(linea.textContent).not.toContain('revisá el stock')
  })
})

describe('L39-b · C527: el motivo del retiro', () => {
  const c5 = T.preguntas.clave(5, 'abcdef1234567890')
  const abrir = () => fireEvent.click(screen.getByRole('button', { name: T.retirar.botonDe(c5) }))
  const confirmar = () => fireEvent.click(screen.getByRole('button', { name: T.retirar.confirmar }))
  const conMotivo = (motivo: string) => ({ ...base, unidades: [{ ...base.unidades[0], temas: [{ ...base.unidades[0].temas[0], listaRetiradas: [{ ...base.unidades[0].temas[0].listaRetiradas[0], motivo }] }] }] })

  it('una retirada muestra su motivo', () => {
    render(<BancoDelPrograma {...conMotivo('Está repetida')} />)
    expect(screen.getByText('Motivo: Está repetida')).toBeTruthy()
  })

  it('sin motivo dice «sin anotar», y las activas no dicen nada', () => {
    const { container } = render(<BancoDelPrograma {...conMotivo('')} />)
    expect(screen.getAllByText('Motivo: sin anotar').length).toBe(1)
    expect(container.querySelector('[data-pregunta="5"]')?.textContent).not.toContain('Motivo:')
  })

  it('el retiro de a una ofrece las mismas opciones que el de tanda y sin elegir no manda nada', async () => {
    render(<BancoDelPrograma {...base} />)
    abrir()
    const dialogo = await screen.findByRole('alertdialog')
    expect(within(dialogo).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(Object.values(T.varias.motivos))
    confirmar()
    expect(within(dialogo).getByRole('alert').textContent).toBe(T.varias.faltaMotivo)
    expect(fetchEspiado).not.toHaveBeenCalled()
  })

  it('«Otro» pide el texto, con el tope del servidor, y Enter lo manda', async () => {
    render(<BancoDelPrograma {...base} />)
    abrir()
    fireEvent.click(await screen.findByRole('radio', { name: T.varias.motivos.otro }))
    confirmar()
    expect(screen.getByRole('alert').textContent).toBe(T.varias.faltaDetalle)
    const campo = screen.getByLabelText(T.varias.detalleOtro) as HTMLInputElement
    expect(campo.maxLength).toBe(200)
    fireEvent.change(campo, { target: { value: '  notación vieja  ' } })
    fireEvent.submit(campo.closest('form')!)
    await waitFor(() => expect(fetchEspiado).toHaveBeenCalledTimes(1))
    const [, init] = fetchEspiado.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toEqual({ preguntaId: 5, motivo: 'otro', detalle: 'notación vieja' })
    await waitFor(() => expect(refrescar).toHaveBeenCalled())
  })

  it('al volver a abrir no queda el motivo anterior', async () => {
    render(<BancoDelPrograma {...base} />)
    abrir()
    fireEvent.click(await screen.findByRole('radio', { name: T.varias.motivos.clave }))
    fireEvent.click(screen.getByRole('button', { name: T.retirar.cancelar }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    abrir()
    expect((await screen.findByRole('radio', { name: T.varias.motivos.clave }) as HTMLInputElement).checked).toBe(false)
  })
})

describe('L39-b · C529: el foco vuelve al cerrar un diálogo', () => {
  const c5 = T.preguntas.clave(5, 'abcdef1234567890')
  const abrirDesde = (nombre: string) => {
    const boton = screen.getByRole('button', { name: nombre })
    boton.focus()
    fireEvent.click(boton)
    return boton
  }
  const cerrado = () => waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  it.each(['Escape', 'Cancelar'])('retirar, cerrado con %s, vuelve a su botón', async (como) => {
    render(<BancoDelPrograma {...base} />)
    const boton = abrirDesde(T.retirar.botonDe(c5))
    const dialogo = await screen.findByRole('alertdialog')
    if (como === 'Escape') fireEvent.keyDown(dialogo, { key: 'Escape' })
    else fireEvent.click(screen.getByRole('button', { name: T.retirar.cancelar }))
    await cerrado()
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('después de retirar el botón se va: el foco queda en el tema', async () => {
    fetchEspiado.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const { container } = render(<BancoDelPrograma {...base} />)
    abrirDesde(T.retirar.botonDe(c5))
    fireEvent.click(await screen.findByRole('radio', { name: T.varias.motivos.clave }))
    fireEvent.click(screen.getByRole('button', { name: T.retirar.confirmar }))
    await cerrado()
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector('[data-tema="tema a"]')))
  })

  it('armar, cancelado, vuelve a «Armar banco»', async () => {
    render(<BancoDelPrograma {...base} />)
    const boton = abrirDesde(T.armarUnidad(2))
    fireEvent.click(await screen.findByRole('button', { name: T.dialogo.cancelar }))
    await cerrado()
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('armar, confirmado, vuelve a «Armar banco»; si aparece un lote corriendo el foco no se pierde', async () => {
    const { rerender } = render(<BancoDelPrograma {...base} />)
    const boton = abrirDesde(T.armarUnidad(2))
    fireEvent.click(await screen.findByRole('button', { name: T.dialogo.confirmar }))
    await cerrado()
    await waitFor(() => expect(document.activeElement).toBe(boton))
    rerender(<BancoDelPrograma {...base} corriendoDesde="2026-12-26T17:18:00.000Z" />)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.ultimoLote.volverALeerDe(2) })))
  })

  it('el diálogo sin margen vuelve a «Armar banco»', async () => {
    render(<BancoDelPrograma {...base} topeDiarioUsd={1} />)
    const boton = abrirDesde(T.armarUnidad(2))
    fireEvent.click(await screen.findByRole('button', { name: T.dialogo.cancelar }))
    await cerrado()
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })
})
