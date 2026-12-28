// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PracticarAMedida } from './practicar-a-medida'
import { AUTODIDACTA } from '@/lib/textos'
import { temasParaPracticar } from '@/lib/autodidacta'
import { MARGEN_LATERAL_EN_CELULAR } from '@/lib/reserva-del-reporte'

const T = AUTODIDACTA.practicar
afterEach(cleanup)

const unidades = [
  { id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }] },
  { id: 'u2', name: 'Geometría', topics: [{ id: 't3', name: 'Ángulos' }] },
]
const estados = [{ tema: 'Fracciones', estado: 'reforzar' as const }]

function montar(extra: Partial<Parameters<typeof PracticarAMedida>[0]> = {}) {
  const onEmpezar = vi.fn()
  render(<PracticarAMedida unidades={unidades} estados={estados} onEmpezar={onEmpezar} {...extra} />)
  return onEmpezar
}
const empezar = () => fireEvent.click(screen.getByRole('button', { name: /^Generar/ }))

describe('BI1 · Practicar a medida', () => {
  it('lista las unidades numeradas y «Todo el programa»', () => {
    montar()
    expect(screen.getByLabelText(/Unidad 1 · Números/)).toBeTruthy()
    expect(screen.getByLabelText(/Unidad 2 · Geometría/)).toBeTruthy()
    expect(screen.getByLabelText(T.todoElPrograma)).toBeTruthy()
  })

  it('sin elegir nada, no se puede empezar', () => {
    const onEmpezar = montar()
    expect((screen.getByRole('button', { name: /^Generar/ }) as HTMLButtonElement).disabled).toBe(true)
    empezar()
    expect(onEmpezar).not.toHaveBeenCalled()
  })

  it('una unidad: pide sus temas y la cantidad por defecto', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    empezar()
    expect(onEmpezar).toHaveBeenCalledWith([{ id: 't3', name: 'Ángulos' }], 10, expect.any(Array))
  })

  it('varias unidades: pide los temas de todas', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    empezar()
    expect(onEmpezar.mock.calls[0][0].map((t: { id: string }) => t.id)).toEqual(['t1', 't2', 't3'])
  })

  it('«Todo el programa» es un estado propio: las unidades se ven destildadas y pide todo', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).checked).toBe(false)
    empezar()
    expect(onEmpezar.mock.calls[0][0]).toHaveLength(3)
  })

  it('la cantidad elegida llega, y con menos preguntas que temas se eligen los flojos', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    fireEvent.click(screen.getByRole('button', { name: T.cuantas(5) }))
    empezar()
    expect(onEmpezar.mock.calls[0][1]).toBe(5)
    expect(screen.getByRole('button', { name: T.cuantas(5) }).getAttribute('aria-pressed')).toBe('true')
  })

  it('sin la prop, no se muestra «Trabajo práctico»', () => {
    montar()
    expect(screen.queryByRole('button', { name: T.trabajoPractico })).toBeNull()
  })

  it('con la prop, se muestra y lleva los temas elegidos al trabajo práctico', () => {
    const alTP = vi.fn()
    const onEmpezar = montar({ alTrabajoPractico: alTP })
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
    fireEvent.click(screen.getByRole('button', { name: T.empezarTP }))
    expect(onEmpezar).not.toHaveBeenCalled()
    expect(alTP).toHaveBeenCalledWith([{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }], 'variado')
  })

  it('deshabilitado: no empieza y muestra el aviso del pase', () => {
    const onEmpezar = montar({ deshabilitado: true, aviso: <p>Ya usaste lo gratis</p> })
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    expect((screen.getByRole('button', { name: /^Generar/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Ya usaste lo gratis')).toBeTruthy()
    empezar()
    expect(onEmpezar).not.toHaveBeenCalled()
  })

  it('con «Todo el programa», tocar una unidad la tilda y destilda «Todo»; la pide sola', () => {
    const onEmpezar = montar()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText(/Unidad 2/) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(false)
    empezar()
    expect(onEmpezar.mock.calls[0][0].map((t: { id: string }) => t.id)).toEqual(['t1', 't2'])
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(false)
  })

  it('el botón deshabilitado apunta a su explicación y la pista se ve junto al aviso', () => {
    montar({ deshabilitado: true, aviso: <p>Ya usaste lo gratis</p> })
    const boton = screen.getByRole('button', { name: /^Generar/ })
    const ids = (boton.getAttribute('aria-describedby') ?? '').split(' ')
    expect(ids.some((id) => document.getElementById(id)?.textContent === 'Ya usaste lo gratis')).toBe(true)
    expect(screen.getByText(T.elegiAlgo)).toBeTruthy()
  })
})

describe('BK2 · el tipo de trabajo práctico', () => {
  const elegirTP = () => {
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
  }

  it('solo con «Trabajo práctico» se ofrecen los tipos; con cuestionario no', () => {
    montar({ alTrabajoPractico: vi.fn() })
    expect(screen.queryByText(T.tipoDeTrabajoLegend)).toBeNull()
    elegirTP()
    expect(screen.getByText(T.tipoDeTrabajoLegend)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Resolución con procedimiento/ })).toBeTruthy()
  })

  it('el sugerido por el área viene elegido y se marca; el alumno puede cambiarlo', () => {
    const alTP = vi.fn()
    montar({ alTrabajoPractico: alTP, tipoSugerido: 'procedimiento' })
    elegirTP()
    expect(screen.getByRole('button', { name: new RegExp(`Resolución con procedimiento · ${T.sugerido}`) })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.empezarTP }))
    expect(alTP).toHaveBeenLastCalledWith(expect.anything(), 'procedimiento')
    fireEvent.click(screen.getByRole('button', { name: /Comentario de un texto/ }))
    fireEvent.click(screen.getByRole('button', { name: T.empezarTP }))
    expect(alTP).toHaveBeenLastCalledWith(expect.anything(), 'comentario')
  })
})

describe('LS33 · áreas táctiles', () => {
  it('cada casilla va dentro de un label de fila entera con al menos 44 px de alto', () => {
    montar()
    const casillas = screen.getAllByRole('checkbox')
    expect(casillas).toHaveLength(3)
    for (const c of casillas) {
      const fila = c.closest('label')
      expect(fila).not.toBeNull()
      expect(fila!.className).toContain('min-h-11')
      expect(fila!.className).toContain('flex')
    }
  })
})

describe('LS205 · lo elegido no depende solo del color', () => {
  const tildes = (g: HTMLElement) => g.querySelectorAll('[data-opcion-elegida="true"]').length
  it('la cantidad elegida lleva tilde y aria-pressed, y se mueve al elegir otra', () => {
    montar()
    const diez = screen.getByRole('button', { name: T.cuantas(10) })
    expect(diez.getAttribute('aria-pressed')).toBe('true')
    expect(tildes(diez)).toBe(1)
    const veinte = screen.getByRole('button', { name: T.cuantas(20) })
    expect(tildes(veinte)).toBe(0)
    fireEvent.click(veinte)
    expect(veinte.getAttribute('aria-pressed')).toBe('true')
    expect(tildes(veinte)).toBe(1)
    expect(tildes(diez)).toBe(0)
  })
  it('cuestionario / trabajo práctico: el elegido lleva tilde', () => {
    montar({ alTrabajoPractico: vi.fn() })
    const cuestionario = screen.getByRole('button', { name: T.cuestionario })
    const trabajo = screen.getByRole('button', { name: T.trabajoPractico })
    expect(tildes(cuestionario)).toBe(1)
    expect(tildes(trabajo)).toBe(0)
    fireEvent.click(trabajo)
    expect(tildes(trabajo)).toBe(1)
    expect(tildes(cuestionario)).toBe(0)
  })
})

describe('BV5b · en el portal (conTema) todo arranca tildado y se destilda', () => {
  const alTP = vi.fn()
  const abrir = (n: number) => fireEvent.click(screen.getAllByRole('button', { name: /^Ver (los \d+ temas|el tema)$/ })[n])

  it('«Todo el programa» viene tildado y las unidades destildadas (las cubre «Todo»), sin los chips de alcance', () => {
    montar({ conTema: true })
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByLabelText(/Unidad 2/) as HTMLInputElement).checked).toBe(false)
    expect(screen.queryByRole('button', { name: 'Una unidad' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Un tema' })).toBeNull()
  })

  it('todo el programa: pide los temas de todas las unidades', () => {
    const onEmpezar = montar({ conTema: true })
    empezar()
    expect(onEmpezar).toHaveBeenCalledTimes(1)
    expect(onEmpezar.mock.calls[0][0].map((t: { id: string }) => t.id).sort()).toEqual(['t1', 't2', 't3'])
  })

  it('una unidad: destildar «Todo» y tildar una pide sus temas; sin nada tildado no se puede', () => {
    const onEmpezar = montar({ conTema: true })
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    expect((screen.getByRole('button', { name: /^Generar/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    empezar()
    expect(onEmpezar.mock.calls[0][0].map((t: { id: string }) => t.id)).toEqual(['t3'])
  })

  it('un tema: se abren los temas de la unidad y se tilda solo uno; la unidad queda a medias', () => {
    const onEmpezar = montar({ conTema: true })
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    abrir(0)
    fireEvent.click(screen.getByLabelText('Decimales'))
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).indeterminate).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: T.cuantas(5) }))
    empezar()
    expect(onEmpezar).toHaveBeenCalledWith([{ id: 't2', name: 'Decimales' }], 5, expect.any(Array))
  })

  it('el botón de los temas dice si está abierto', () => {
    montar({ conTema: true })
    const boton = screen.getAllByRole('button', { name: /^Ver los 2 temas$/ })[0]
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByLabelText('Fracciones')).toBeTruthy()
  })

  it('un tema con trabajo práctico: el trabajo se arma con ese solo tema y el tipo elegido', () => {
    const onEmpezar = montar({ conTema: true, alTrabajoPractico: alTP })
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    abrir(1)
    fireEvent.click(screen.getByLabelText('Ángulos'))
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
    fireEvent.click(screen.getByRole('button', { name: T.empezarTP }))
    expect(onEmpezar).not.toHaveBeenCalled()
    expect(alTP).toHaveBeenCalledWith([{ id: 't3', name: 'Ángulos' }], expect.any(String))
  })

  it('BV10: en modo portal la cantidad arranca en 5; en la cuenta, en 10', () => {
    const portal = montar({ conTema: true })
    empezar()
    expect(portal.mock.calls[0][1]).toBe(5)
    cleanup()
    const cuenta = montar()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    empezar()
    expect(cuenta.mock.calls[0][1]).toBe(10)
  })

  it('BV10b: el botón «Empezar» describe solo ids que existen, en cada caso', () => {
    montar({ conTema: true })
    const boton = () => screen.getByRole('button', { name: /^Generar/ })
    const existentes = () => (boton().getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).every((id) => document.getElementById(id))
    expect(boton().getAttribute('aria-describedby')).toBeNull()
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    expect(boton().getAttribute('aria-describedby') ?? '').toContain('pista')
    expect(existentes()).toBe(true)
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    expect(boton().getAttribute('aria-describedby')).toBeNull()
  })

  it('sin conTema (la cuenta) no arranca nada tildado', () => {
    montar()
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(false)
  })
})

describe('P3-16 · «Todo el programa» como estado propio (C298)', () => {
  const todo = () => screen.getByLabelText(T.todoElPrograma) as HTMLInputElement
  const boton = () => screen.getByRole('button', { name: /^Generar/ }) as HTMLButtonElement
  const viva = () => document.querySelector('[data-temas-elegidos]') as HTMLElement
  const ids = (m: ReturnType<typeof montar>, n = 0) => m.mock.calls[n][0].map((t: { id: string }) => t.id)

  it('en el portal «Generar» está habilitado de entrada y el pedido es el programa entero (como antes)', () => {
    const onEmpezar = montar({ conTema: true })
    expect(boton().disabled).toBe(false)
    empezar()
    expect(ids(onEmpezar)).toEqual(['t1', 't2', 't3'])
    expect(onEmpezar.mock.calls[0][1]).toBe(5)
    expect(onEmpezar.mock.calls[0][0]).toEqual(temasDelPedidoDeHoy())
  })

  it('un toque a una unidad deja solo esa unidad, «Todo» destildado y «Generar» habilitado', () => {
    const onEmpezar = montar({ conTema: true })
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    expect(todo().checked).toBe(false)
    expect((screen.getByLabelText(/Unidad 2/) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).checked).toBe(false)
    expect(boton().disabled).toBe(false)
    empezar()
    expect(ids(onEmpezar)).toEqual(['t3'])
  })

  it('un tema son dos toques: abrir la unidad y tildarlo; con «Todo» los temas se ven destildados', () => {
    const onEmpezar = montar({ conTema: true })
    fireEvent.click(screen.getAllByRole('button', { name: /^Ver los 2 temas$/ })[0])
    expect((screen.getByLabelText('Decimales') as HTMLInputElement).checked).toBe(false)
    fireEvent.click(screen.getByLabelText('Decimales'))
    expect(todo().checked).toBe(false)
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).indeterminate).toBe(true)
    expect(todo().indeterminate).toBe(true)
    empezar()
    expect(ids(onEmpezar)).toEqual(['t2'])
  })

  it('tildar a mano todas las unidades: «Todo» queda destildado y sin estado intermedio, el pedido es el de hoy, y tocar «Todo» limpia lo manual', () => {
    const onEmpezar = montar({ conTema: true })
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    expect(todo().checked).toBe(false)
    expect(todo().indeterminate).toBe(false)
    empezar()
    expect(onEmpezar.mock.calls[0][0]).toEqual(temasDelPedidoDeHoy())
    fireEvent.click(todo())
    expect(todo().checked).toBe(true)
    expect(todo().indeterminate).toBe(false)
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByLabelText(/Unidad 2/) as HTMLInputElement).checked).toBe(false)
    empezar()
    expect(onEmpezar.mock.calls[1][0]).toEqual(temasDelPedidoDeHoy())
  })

  it('tocar «Todo» con algo elegido a mano vuelve al programa entero y destilda lo demás', () => {
    const onEmpezar = montar({ conTema: true })
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(todo())
    expect(todo().checked).toBe(true)
    expect((screen.getByLabelText(/Unidad 1/) as HTMLInputElement).checked).toBe(false)
    empezar()
    expect(ids(onEmpezar)).toEqual(['t1', 't2', 't3'])
  })

  it('«N temas elegidos» está en una región aria-live siempre montada, y con «Todo» cuenta todos', () => {
    montar({ conTema: true })
    expect(viva().getAttribute('aria-live')).toBe('polite')
    expect(viva().textContent).toBe(T.temasElegidos(3))
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    expect(viva().textContent).toBe(T.temasElegidos(1))
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    // Sin nada elegido la región sigue ahí y anuncia qué falta (una sola vez en pantalla, y el botón la apunta).
    expect(viva().textContent).toBe(T.elegiAlgo)
    expect(screen.getAllByText(T.elegiAlgo)).toHaveLength(1)
    expect(boton().getAttribute('aria-describedby')).toBe(viva().id)
  })

  it('en la cuenta nada cambia: arranca sin nada y tocar una unidad la suma', () => {
    const onEmpezar = montar()
    expect(boton().disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    empezar()
    expect(ids(onEmpezar)).toEqual(['t1', 't2', 't3'])
  })

  it('la ayuda: con datos, la de siempre; sin datos no promete «lo que más te cuesta» (portal y cuenta)', () => {
    montar({ conTema: true })
    expect(screen.getByText(T.detallePortal)).toBeTruthy()
    // Con una selección manual, la de siempre; al volver a «Todo», otra vez la del portal.
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    expect(screen.getByText(T.detalle)).toBeTruthy()
    fireEvent.click(todo())
    expect(screen.getByText(T.detallePortal)).toBeTruthy()
    cleanup()
    // L20-a (C408): en la cuenta el texto también sigue a «Todo»; destildado a mano, la de siempre.
    montar()
    fireEvent.click(todo())
    expect(screen.getByText(T.detallePortal)).toBeTruthy()
    fireEvent.click(todo())
    expect(screen.getByText(T.detalle)).toBeTruthy()
    cleanup()
    montar({ conTema: true, conDatos: false })
    expect(screen.getByText(T.detalleSinDatosPortal)).toBeTruthy()
    expect(T.detalleSinDatosPortal).not.toMatch(/más te cuestan/)
    cleanup()
    montar({ conDatos: false })
    expect(screen.getByText(T.detalleSinDatos)).toBeTruthy()
    expect(T.detalleSinDatos).not.toMatch(/más te cuestan/)
  })
})

/** Lo que pedía «Todo el programa» antes del cambio: `temasParaPracticar` sobre todas las unidades, con los estados de la prueba. */
function temasDelPedidoDeHoy() {
  return temasParaPracticar({ unidades, estados, cantidad: 5 })
}

describe('BW2 · cantidad y tipos de pregunta', () => {
  const tildarTodo = () => fireEvent.click(screen.getByLabelText(T.todoElPrograma))
  const campo = () => screen.getByLabelText(/Otra cantidad/) as HTMLInputElement
  const boton = () => screen.getByRole('button', { name: /^Generar/ }) as HTMLButtonElement

  it('se puede borrar y escribir otro número, que es el que llega', () => {
    const onEmpezar = montar()
    tildarTodo()
    fireEvent.change(campo(), { target: { value: '' } })
    expect(boton().disabled).toBe(true)
    expect(screen.getByText(T.cantidadFuera)).toBeTruthy()
    fireEvent.change(campo(), { target: { value: '30' } })
    expect(boton().disabled).toBe(false)
    empezar()
    expect(onEmpezar.mock.calls[0][1]).toBe(30)
  })

  it('0, 31 y los decimales no dejan generar y lo dicen', () => {
    montar()
    tildarTodo()
    for (const malo of ['0', '31', '2,5']) {
      fireEvent.change(campo(), { target: { value: malo } })
      expect(boton().disabled).toBe(true)
      expect(screen.getByText(T.cantidadFuera)).toBeTruthy()
    }
  })

  it('los atajos escriben el número en el campo', () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.cuantas(20) }))
    expect(campo().value).toBe('20')
  })

  it('con el área de la materia vienen tildados sus tipos, y llegan al pedir', () => {
    const onEmpezar = montar({ area: 'psicologia', unidades: unidades.map((u) => ({ ...u, caracter: 'conceptual' })) })
    tildarTodo()
    expect(screen.getByRole('button', { name: /Opción múltiple/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('button', { name: /Respuesta numérica/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    empezar()
    expect([...onEmpezar.mock.calls[0][2]].sort()).toEqual(['multiple_choice', 'short_answer'])
  })

  it('la numérica solo aparece si una unidad elegida es cuantitativa, y entonces se puede sumar y llega', () => {
    const conCuenta = [
      { id: 'u1', name: 'Números', caracter: 'cuantitativo', topics: [{ id: 't1', name: 'Fracciones' }] },
      { id: 'u2', name: 'Historia', caracter: 'conceptual', topics: [{ id: 't3', name: 'Ángulos' }] },
    ]
    const onEmpezar = montar({ area: 'psicologia', unidades: conCuenta })
    fireEvent.click(screen.getByLabelText(/Unidad 2/))
    expect(screen.queryByRole('button', { name: /Respuesta numérica/ })).toBeNull()
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    fireEvent.click(screen.getByRole('button', { name: /Respuesta numérica/ }))
    empezar()
    expect(onEmpezar.mock.calls[0][2]).toContain('numeric')
    // Al sacar la unidad cuantitativa, la numérica ya no viaja.
    fireEvent.click(screen.getByLabelText(/Unidad 1/))
    empezar()
    expect(onEmpezar.mock.calls[1][2]).not.toContain('numeric')
  })

  it('sin ningún tipo no deja generar, dice por qué y el botón lo apunta', () => {
    const onEmpezar = montar({ area: 'psicologia', unidades: unidades.map((u) => ({ ...u, caracter: 'conceptual' })) })
    tildarTodo()
    for (const nombre of [/Opción múltiple/, /Verdadero o falso/, /Respuesta corta/]) fireEvent.click(screen.getByRole('button', { name: nombre }))
    expect(boton().disabled).toBe(true)
    const pista = screen.getByText(T.sinTipos)
    expect(boton().getAttribute('aria-describedby')).toContain(pista.id)
    empezar()
    expect(onEmpezar).not.toHaveBeenCalled()
  })

  it('con trabajo práctico no se piden cantidad ni tipos', () => {
    montar({ alTrabajoPractico: vi.fn() })
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
    expect(screen.queryByLabelText(/Otra cantidad/)).toBeNull()
    expect(screen.queryByText(T.tiposLegend)).toBeNull()
  })
})

describe('BW3 · cuestionario o trabajo práctico: qué es cada uno', () => {
  it('cada opción trae su texto y el botón lo referencia', () => {
    montar({ alTrabajoPractico: vi.fn() })
    for (const [nombre, texto] of [[T.cuestionario, T.cuestionarioDetalle], [T.trabajoPractico, T.trabajoPracticoDetalle]] as const) {
      const p = screen.getByText(texto)
      expect(screen.getByRole('button', { name: nombre }).getAttribute('aria-describedby')).toBe(p.id)
    }
  })
})

describe('PracticarAMedida · COM9b · el botón flotante no tapa la descripción', () => {
  it('la descripción del trabajo práctico reserva el lugar del botón de reportar en un celular', () => {
    montar({ alTrabajoPractico: vi.fn() })
    expect(screen.getByText(T.trabajoPracticoDetalle).className).toContain(MARGEN_LATERAL_EN_CELULAR)
  })
})

describe('COM9c · «Respuesta corta» (la corrige la IA) en el portal', () => {
  const corta = () => screen.getByRole('button', { name: /Respuesta corta/ })
  it('en el portal arranca destildada y la ayuda dice que la corrige la IA', () => {
    const onEmpezar = montar({ conTema: true })
    expect(corta().getAttribute('aria-pressed')).toBe('false')
    expect(corta().textContent).toMatch(/la IA la corrige/)
    empezar()
    expect(onEmpezar.mock.calls[0][2]).not.toContain('short_answer')
  })
  it('se puede tildar a mano en el portal', () => {
    const onEmpezar = montar({ conTema: true })
    fireEvent.click(corta())
    empezar()
    expect(onEmpezar.mock.calls[0][2]).toContain('short_answer')
  })
  it('fuera del portal sigue como estaba (tildada por defecto)', () => {
    montar()
    expect(corta().getAttribute('aria-pressed')).toBe('true')
  })
})

describe('L20-a (C408) · «Todo el programa» elegido de entrada', () => {
  it('con `todoTildado` llega marcado y «Generar» habilitado, con la cantidad de siempre', () => {
    montar({ todoTildado: true })
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('button', { name: /^Generar/ }) as HTMLButtonElement).disabled).toBe(false)
  })
  it('sin la prop, como siempre: nada marcado', () => {
    montar()
    expect((screen.getByLabelText(T.todoElPrograma) as HTMLInputElement).checked).toBe(false)
  })
})

describe('L20-a · el texto sigue a «Todo el programa»', () => {
  it('con `todoTildado`, el detalle es el de «Viene todo el programa»', () => {
    montar({ todoTildado: true })
    expect(screen.getByText(T.detallePortal)).toBeTruthy()
  })
})

describe('L21-a (C413) · «Generar» secundario', () => {
  it.each([
    ['sin la prop, es primario', {}, true],
    ['con `secundario`, no', { secundario: true }, false],
  ])('%s', (_caso, extra, primario) => {
    montar(extra)
    expect(/(^|\s)bg-accion(\s|$)/.test(screen.getByRole('button', { name: /^Generar/ }).className)).toBe(primario)
  })
})

describe('C428 · el motivo que ya está a la vista', () => {
  it('deshabilitado y sin aviso, «Generar» referencia el texto de afuera', () => {
    montar({ deshabilitado: true, idDelMotivo: 'motivo', todoTildado: true })
    expect(screen.getByRole('button', { name: /^Generar/ }).getAttribute('aria-describedby')).toBe('motivo')
  })

  it('habilitado no lo referencia', () => {
    montar({ idDelMotivo: 'motivo', todoTildado: true })
    expect(screen.getByRole('button', { name: /^Generar/ }).getAttribute('aria-describedby')).toBeNull()
  })
})

describe('L34-a · C484: empezar con un toque el primer día', () => {
  const primerDia = { conTema: true, todoTildado: true, conDatos: false }
  const boton = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
  const esPrimario = (b: Element) => /(^|\s)bg-accion(\s|$)/.test(b.className)

  it('va bajo la descripción, antes de las casillas, y genera con lo marcado', () => {
    const onEmpezar = montar(primerDia)
    const b = boton('Empezar con 5 preguntas')
    expect(esPrimario(b)).toBe(true)
    expect(esPrimario(boton('Generar 5 preguntas'))).toBe(false)
    expect(Boolean(b.compareDocumentPosition(screen.getByLabelText(T.todoElPrograma)) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    fireEvent.click(b)
    expect(onEmpezar).toHaveBeenCalledTimes(1)
    expect(onEmpezar.mock.calls[0][0]).toHaveLength(3)
    expect(onEmpezar.mock.calls[0][1]).toBe(5)
    expect(onEmpezar.mock.calls[0][2]).not.toContain('short_answer')
  })

  it('dice la cantidad que esté marcada', () => {
    const onEmpezar = montar(primerDia)
    fireEvent.click(screen.getByRole('button', { name: T.cuantas(10) }))
    fireEvent.click(boton('Empezar con 10 preguntas'))
    expect(onEmpezar.mock.calls[0][1]).toBe(10)
  })

  it('sin nada elegido queda deshabilitado y dice qué falta', () => {
    montar(primerDia)
    fireEvent.click(screen.getByLabelText(T.todoElPrograma))
    const b = boton('Empezar con 5 preguntas')
    expect(b.disabled).toBe(true)
    expect(document.getElementById(b.getAttribute('aria-describedby') ?? '')?.textContent).toBe(T.elegiAlgo)
  })

  it.each([
    ['con datos', { conDatos: true }],
    ['sin tema (fuera del portal)', { conTema: false }],
    ['si la pantalla ya tiene principal', { secundario: true }],
  ])('%s no está', (_caso, extra) => {
    montar({ ...primerDia, ...extra })
    expect(screen.queryByRole('button', { name: /^Empezar con/ })).toBeNull()
  })

  it('C490 y C491 · con «Trabajo práctico» el de arriba se queda, es el único con ese nombre y arma el trabajo', () => {
    const alTrabajoPractico = vi.fn()
    const onEmpezar = montar({ ...primerDia, alTrabajoPractico })
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
    expect(screen.queryByRole('button', { name: /^Empezar con/ })).toBeNull()
    const [arriba, ...otros] = screen.getAllByRole('button', { name: T.empezarTP })
    expect(otros).toHaveLength(0)
    expect(arriba.closest('[data-empezar-ya]')).not.toBeNull()
    expect(esPrimario(arriba)).toBe(true)
    fireEvent.click(arriba)
    expect(onEmpezar).not.toHaveBeenCalled()
    expect(alTrabajoPractico).toHaveBeenCalledTimes(1)
  })

  it('C491 · con datos (sin botón de arriba), «Empezar el trabajo práctico» vuelve abajo como principal', () => {
    montar({ ...primerDia, conDatos: true, alTrabajoPractico: vi.fn() })
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
    const botones = screen.getAllByRole('button', { name: T.empezarTP })
    expect(botones).toHaveLength(1)
    expect(esPrimario(botones[0])).toBe(true)
  })

  it('C490 · cambiar de tipo devuelve la espera y el error a «abajo»', () => {
    const props = { unidades, estados, onEmpezar: vi.fn(), alTrabajoPractico: vi.fn(), idEstado: 'estado', ...primerDia }
    const { rerender } = render(<PracticarAMedida {...props} />)
    fireEvent.click(boton('Empezar con 5 preguntas'))
    fireEvent.click(screen.getByRole('button', { name: T.trabajoPractico }))
    rerender(<PracticarAMedida {...props} error="No se pudo armar." />)
    const error = document.querySelector('[data-error-de-generacion]') as HTMLElement
    expect(document.querySelector('[data-empezar-ya]')?.contains(error)).toBe(false)
  })

  it('la espera y el error salen junto al botón que se apretó', () => {
    const props = { unidades, estados, onEmpezar: vi.fn(), idEstado: 'estado', ...primerDia }
    const { rerender, container } = render(<PracticarAMedida {...props} />)
    fireEvent.click(boton('Empezar con 5 preguntas'))
    rerender(<PracticarAMedida {...props} esperando deshabilitado />)
    const casillas = screen.getByLabelText(T.todoElPrograma)
    const antes = (a: Element) => Boolean(a.compareDocumentPosition(casillas) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(antes(document.getElementById('estado') as HTMLElement)).toBe(true)
    expect(boton('Empezar con 5 preguntas').getAttribute('aria-describedby')).toContain('estado')
    expect(boton('Generar 5 preguntas').getAttribute('aria-describedby') ?? '').not.toContain('estado')
    rerender(<PracticarAMedida {...props} error="No se pudo armar." />)
    const errores = container.querySelectorAll('[data-error-de-generacion]')
    expect(errores).toHaveLength(1)
    expect(antes(errores[0])).toBe(true)
  })

  it('desde «Generar», la espera sale abajo, como siempre', () => {
    const props = { unidades, estados, onEmpezar: vi.fn(), idEstado: 'estado', ...primerDia }
    const { rerender } = render(<PracticarAMedida {...props} />)
    fireEvent.click(boton('Generar 5 preguntas'))
    rerender(<PracticarAMedida {...props} esperando deshabilitado />)
    expect(Boolean(boton('Generar 5 preguntas').compareDocumentPosition(document.getElementById('estado') as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
  })
})
