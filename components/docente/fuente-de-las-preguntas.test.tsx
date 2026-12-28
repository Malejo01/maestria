// @vitest-environment jsdom
import { useState, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { repartoDeArmar, type FuenteDeArmar } from '@/lib/programas-compartidos-banco-armar'
import { BANCO_EN_ARMAR as T } from '@/lib/textos'
import { FuenteDeLasPreguntas } from './fuente-de-las-preguntas'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** Dibuja y deja pasar el turno en que la región viva recibe su texto. */
function montar(ui: Parameters<typeof render>[0]) {
  render(ui)
  act(() => {
    vi.runAllTimers()
  })
}

type Props = ComponentProps<typeof FuenteDeLasPreguntas>

function Prueba({ usadas, inicial = 'mezcla', cantidad = 10, manuales = 0, minimo = 5, cuantas = 0, estado = 'listo', onBajar = () => {}, onReintentar }: Partial<Omit<Props, 'fuente' | 'reparto'>> & { inicial?: FuenteDeArmar }) {
  const [fuente, setFuente] = useState<FuenteDeArmar>(inicial)
  const reparto = repartoDeArmar({ fuente, cantidad: cantidad ?? 0, manuales, disponibles: cuantas, minimo })
  return (
    <FuenteDeLasPreguntas usadas={usadas} fuente={fuente} onFuente={setFuente} estado={estado} cuantas={cuantas} cantidad={cantidad} manuales={manuales} reparto={reparto} minimo={minimo} onBajar={onBajar} onReintentar={onReintentar} />
  )
}

const opciones = () => screen.getAllByRole('radio')
const marcada = () => opciones().find((o) => o.getAttribute('aria-checked') === 'true')?.textContent
const region = () => screen.getByRole('status')

describe('L11-2 · De dónde salen las preguntas', () => {
  it('grupo de tres, con su título y detalle, de 44 px, y una sola región viva', () => {
    montar(<Prueba cuantas={4} />)
    expect(screen.getByRole('radiogroup', { name: T.titulo })).toBeTruthy()
    expect(opciones().map((o) => o.textContent)).toEqual([T.mezcla, T.solo, T.ia].map((o) => o.titulo + o.detalle))
    for (const o of opciones()) expect(o.className).toContain('min-h-11')
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(marcada()).toContain(T.mezcla.titulo)
    expect(region().textContent).toContain(T.hay(4))
    expect(region().textContent).toContain('Van 4 del banco del programa y la IA arma 6.')
  })

  it('cuando el banco cubre lo pedido dice solo el reparto (la respuesta trae hasta lo pedido)', () => {
    montar(<Prueba cuantas={10} />)
    expect(region().textContent).toBe('Van 10 del banco del programa. No se usa IA.')
  })

  it('sin nada en el banco, o «Con IA»', () => {
    montar(<Prueba />)
    expect(region().textContent).toBe(T.hay(0) + 'La IA arma las 10.')
    cleanup()
    montar(<Prueba inicial="ia" cuantas={4} />)
    expect(region().textContent).toBe(T.hay(4) + 'La IA arma las 10.')
  })

  it('la región viva se monta vacía y recibe el texto después, para que se anuncie', () => {
    const marca = renderToStaticMarkup(<Prueba estado="cargando" />)
    const caja = document.createElement('div')
    caja.innerHTML = marca
    expect(caja.querySelector('[role="status"]')!.textContent).toBe('')
    montar(<Prueba estado="cargando" />)
    expect(region().textContent).toBe(T.buscando)
  })

  it('las flechas mueven la selección y el foco', () => {
    montar(<Prueba />)
    expect(opciones().map((o) => o.tabIndex)).toEqual([0, -1, -1])
    fireEvent.keyDown(opciones()[0], { key: 'ArrowDown' })
    expect(marcada()).toContain(T.solo.titulo)
    expect(document.activeElement).toBe(opciones()[1])
    fireEvent.keyDown(opciones()[1], { key: 'ArrowUp' })
    fireEvent.keyDown(opciones()[0], { key: 'ArrowUp' })
    expect(marcada()).toContain(T.ia.titulo)
    fireEvent.keyDown(opciones()[2], { key: 'Home' })
    expect(marcada()).toContain(T.mezcla.titulo)
    fireEvent.keyDown(opciones()[0], { key: 'End' })
    expect(marcada()).toContain(T.ia.titulo)
  })

  it('«Solo» sin alcanzar: aviso, «Bajar a N» con las manuales y «Pasar a Mezcla»; el foco queda en la opción marcada', () => {
    const onBajar = vi.fn()
    montar(<Prueba inicial="solo" cuantas={4} manuales={2} onBajar={onBajar} />)
    expect(region().textContent).toContain(T.noAlcanza(4, 10))
    fireEvent.click(screen.getByRole('button', { name: 'Bajar a 6' }))
    expect(onBajar).toHaveBeenCalledWith(6)
    expect(document.activeElement).toBe(opciones()[1])
    fireEvent.click(screen.getByRole('button', { name: T.pasarAMezcla }))
    expect(marcada()).toContain(T.mezcla.titulo)
    expect(document.activeElement).toBe(opciones()[0])
    expect(screen.queryByRole('button', { name: T.pasarAMezcla })).toBeNull()
  })

  it('los dos botones se apilan a ancho completo en el celular', () => {
    montar(<Prueba inicial="solo" cuantas={6} />)
    const botones = [screen.getByRole('button', { name: 'Bajar a 6' }), screen.getByRole('button', { name: T.pasarAMezcla })]
    for (const b of botones) expect(b.className).toMatch(/min-h-11.*w-full.*sm:w-auto|w-full.*min-h-11/)
    expect(botones[0].parentElement?.className).toContain('flex-col')
    expect(botones[0].parentElement?.className).toContain('sm:flex-row')
  })

  it('si con el banco solo no se llega al mínimo, solo «Pasar a Mezcla»', () => {
    montar(<Prueba inicial="solo" cuantas={3} />)
    expect(region().textContent).toContain(T.noLlegaAlMinimo(5))
    expect(screen.queryByRole('button', { name: /^Bajar a/ })).toBeNull()
    expect(screen.getByRole('button', { name: T.pasarAMezcla })).toBeTruthy()
  })

  it('buscando: lo dice y no ofrece nada', () => {
    montar(<Prueba inicial="solo" estado="cargando" />)
    expect(region().textContent).toBe(T.buscando)
    expect(screen.queryByRole('button', { name: T.pasarAMezcla })).toBeNull()
  })

  it('si la lectura falló: «Solo» deshabilitada, el texto, y las flechas la saltean', () => {
    montar(<Prueba inicial="solo" estado="falla" />)
    expect((opciones()[1] as HTMLButtonElement).disabled).toBe(true)
    // La elegida pasa a ser «Mezcla»: «Solo» no se puede.
    expect(marcada()).toContain(T.mezcla.titulo)
    expect(region().textContent).toBe(T.noSePudoLeer)
    fireEvent.keyDown(opciones()[0], { key: 'ArrowDown' })
    expect(marcada()).toContain(T.ia.titulo)
  })

  it('L13.4 · «Bajar a N» y «Pasar a Mezcla» son botones secundarios del sistema', () => {
    montar(<Prueba inicial="solo" cuantas={6} />)
    for (const name of ['Bajar a 6', T.pasarAMezcla]) expect(screen.getByRole('button', { name }).className).toContain('border-borde-control')
  })

  it('L13.4 · si la lectura falló, «Reintentar» vuelve a pedirla, fuera de la región viva, y el foco queda en la opción marcada', () => {
    const onReintentar = vi.fn()
    montar(<Prueba estado="falla" onReintentar={onReintentar} />)
    const boton = screen.getByRole('button', { name: T.reintentar })
    expect(region().contains(boton)).toBe(false)
    expect(boton.className).toContain('border-borde-control')
    fireEvent.click(boton)
    expect(onReintentar).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(opciones()[0])
  })

  it('L13.4 · sin falla, o con la cantidad a medio escribir, no hay «Reintentar»', () => {
    montar(<Prueba cuantas={4} onReintentar={() => {}} />)
    expect(screen.queryByRole('button', { name: T.reintentar })).toBeNull()
    cleanup()
    montar(<Prueba estado="falla" cantidad={null} onReintentar={() => {}} />)
    expect(screen.queryByRole('button', { name: T.reintentar })).toBeNull()
  })

  it('L28 · solo si descontó usadas, el número dice «sin contar las que ya usaste»', () => {
    montar(<Prueba inicial="solo" cuantas={3} usadas />)
    expect(region().textContent).toContain('El banco del programa tiene 3 para estos temas y formatos, sin contar las que ya usaste, y pediste 10.')
    cleanup()
    montar(<Prueba cuantas={4} usadas />)
    expect(region().textContent).toContain('hay 4 preguntas para estos temas y formatos, sin contar las que ya usaste.')
    cleanup()
    montar(<Prueba cuantas={4} />)
    expect(region().textContent).not.toContain('ya usaste')
  })

  it('con la cantidad a medio escribir no dice ningún reparto', () => {
    montar(<Prueba cantidad={null} cuantas={4} />)
    expect(region().textContent).toBe('')
  })
})
