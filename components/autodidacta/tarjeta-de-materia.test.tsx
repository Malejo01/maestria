// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TarjetaDeMateria } from './tarjeta-de-materia'

const AHORA = new Date('2026-12-20T15:00:00Z')
const materia = { id: 4, nombre: 'Biología', fechaExamen: '2027-01-09', temas: 2 }
const datos = { temasTotal: 2, bien: 0, hayResultados: true, practicados: 1, hoy: { temas: ['A'], simulacro: false }, ultimaPractica: AHORA.toISOString() }

afterEach(cleanup)

describe('CI2 · la tarjeta de la lista', () => {
  it('con la práctica de hoy: «Hoy: listo · Mañana: B» y sin «Practicar hoy»', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...datos, practicoHoy: true, manana: { tipo: 'temas', temas: ['B'] } }} />)
    expect(screen.getByText('Hoy: listo · Mañana: B')).toBeTruthy()
    expect(screen.queryByText('Practicar hoy')).toBeNull()
  })
  it('sin la práctica de hoy: «Hoy: A» y «Practicar hoy», como siempre', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={datos} />)
    expect(screen.getByText('Hoy: A')).toBeTruthy()
    expect(screen.getByText('Practicar hoy')).toBeTruthy()
  })
})

describe('CJ7b · la tarjeta sin pase', () => {
  const listo = { ...datos, practicoHoy: true, manana: { tipo: 'simulacro' as const } }
  it('sin pase: «Hoy: listo · Mañana: repasá lo flojo»; con pase, «Mañana: simulacro»', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...listo, sinPase: true }} />)
    expect(screen.getByText('Hoy: listo · Mañana: repasá lo que tenés que reforzar')).toBeTruthy()
    cleanup()
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...listo, sinPase: false }} />)
    expect(screen.getByText('Hoy: listo · Mañana: simulacro')).toBeTruthy()
  })
})

describe('L25-c (C437) · día de simulacro sin pase', () => {
  const simulacro = { ...datos, hoy: { temas: ['A'], simulacro: true, corto: true } }
  it('sin pase: «Practicar hoy» lleva a #para-hoy; con pase, solo «Abrir»', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...simulacro, sinPase: true }} />)
    expect(screen.getByText('Practicar hoy').closest('a')?.getAttribute('href')).toBe('/autodidacta/4#para-hoy')
    cleanup()
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...simulacro, sinPase: false }} />)
    expect(screen.queryByText('Practicar hoy')).toBeNull()
    expect(screen.getByText('Abrir')).toBeTruthy()
  })
})

describe('CK7a · la tarjeta', () => {
  it('sin fecha de examen lo dice', () => {
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: null }} ahora={AHORA} />)
    expect(screen.getByText(/Sin fecha de examen/)).toBeTruthy()
  })
  it('con el examen pasado y práctica de hoy, los botones van en un contenedor con separación', () => {
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: '2026-12-19' }} ahora={AHORA} datos={datos} />)
    const contenedor = screen.getByRole('link', { name: 'Contar cómo me fue: Biología' }).parentElement!
    expect(contenedor.className).toContain('flex')
    expect(contenedor.className).toContain('flex-wrap')
    expect(contenedor.className).toContain('gap-2')
  })
})

describe('CJ2 · «Contar cómo me fue»', () => {
  it('con el examen pasado: botón secundario a #como-te-fue con el nombre de la materia', () => {
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: '2026-12-19' }} ahora={AHORA} datos={datos} />)
    const enlace = screen.getByRole('link', { name: 'Contar cómo me fue: Biología' })
    expect(enlace.getAttribute('href')).toBe('/autodidacta/4#como-te-fue')
    expect(enlace.className).toContain('min-h-11')
    expect(enlace.className).toContain('border-borde-control')
  })
  it('no con examen futuro ni sin fecha', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={datos} />)
    expect(screen.queryByRole('link', { name: /Contar cómo me fue/ })).toBeNull()
    cleanup()
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: null }} ahora={AHORA} datos={datos} />)
    expect(screen.queryByRole('link', { name: /Contar cómo me fue/ })).toBeNull()
  })
})

describe('CP1 · «Seguir donde estaba» en la tarjeta', () => {
  const cuestionario = { tipo: 'cuestionario' as const, respondidas: 3, total: 5 }
  const sinPractica = { ...datos, ultimaPractica: '2026-12-18T15:00:00Z' }

  it('con «Practicar hoy» visible: un solo botón «Seguir donde estaba» a la materia, sin #para-hoy', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={sinPractica} empezado={cuestionario} />)
    expect(screen.queryByText('Practicar hoy')).toBeNull()
    const enlace = screen.getByRole('link', { name: 'Seguir donde estaba: Biología (3 de 5 respondidas)' })
    expect(enlace.textContent).toBe('Seguir donde estaba')
    expect(enlace.getAttribute('href')).toBe('/autodidacta/4')
    expect(enlace.className).toContain('min-h-11')
    expect(screen.getAllByText('Seguir donde estaba')).toHaveLength(1)
  })
  it('con un trabajo práctico empezado, el nombre dice las consignas', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={sinPractica} empezado={{ tipo: 'trabajo', conRespuesta: 2, total: 3 }} />)
    expect(screen.getByRole('link', { name: 'Seguir donde estaba: Biología (2 de 3 consignas con respuesta)' })).toBeTruthy()
  })
  it('sobre «Empezar con el diagnóstico» pasa lo mismo', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...datos, hayResultados: false }} empezado={cuestionario} />)
    expect(screen.queryByText('Empezar con el diagnóstico')).toBeNull()
    const enlace = screen.getByRole('link', { name: 'Seguir donde estaba: Biología (3 de 5 respondidas)' })
    expect(enlace.getAttribute('href')).toBe('/autodidacta/4')
    expect(enlace.className).toContain('min-h-11')
  })
  it('«Seguir donde estaba» se dibuja una sola vez, sin resultados (aun con un plan de hoy) y con resultados', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...datos, hayResultados: false }} empezado={cuestionario} />)
    expect(screen.getAllByRole('link', { name: /^Seguir donde estaba/ })).toHaveLength(1)
    cleanup()
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={sinPractica} empezado={cuestionario} />)
    expect(screen.getAllByRole('link', { name: /^Seguir donde estaba/ })).toHaveLength(1)
  })
  it('sin botón (ya practicó hoy) no aparece nada nuevo: los mismos nodos que sin `empezado`', () => {
    const listo = { ...datos, practicoHoy: true, manana: { tipo: 'temas' as const, temas: ['B'] } }
    const { container } = render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={listo} />)
    const antes = container.querySelectorAll('*').length
    cleanup()
    const { container: con } = render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={listo} empezado={cuestionario} />)
    expect(con.querySelectorAll('*').length).toBe(antes)
    expect(screen.queryByText('Seguir donde estaba')).toBeNull()
  })
  it('sin `empezado`, «Practicar hoy» va a #para-hoy como siempre', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={sinPractica} />)
    expect(screen.getByRole('link', { name: 'Practicar hoy: Biología' }).getAttribute('href')).toBe('/autodidacta/4#para-hoy')
  })
})

describe('L30-a · C457 · la tarjeta sin cupo', () => {
  const sinCupo = { ...datos, ultimaPractica: '2026-12-18T15:00:00Z', sinCupo: true }
  it('queda con «Abrir» y la línea', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={sinCupo} />)
    expect(screen.getByText('Ya usaste las prácticas gratis.')).toBeTruthy()
    expect(screen.queryByText('Practicar hoy')).toBeNull()
    expect(screen.getByText('Abrir')).toBeTruthy()
  })
  it('la práctica que dejó a medias (ya descontada del cupo) se puede seguir', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={sinCupo} empezado={{ tipo: 'cuestionario', respondidas: 3, total: 5 }} />)
    expect(screen.getByRole('link', { name: 'Seguir donde estaba: Biología (3 de 5 respondidas)' }).getAttribute('href')).toBe('/autodidacta/4')
  })
})

describe('C473 · pasado el examen la tarjeta no ofrece el diagnóstico', () => {
  const sinResultados = { ...datos, hayResultados: false }
  const nombre = { name: /^Empezar con el diagnóstico/ }
  it('pasado el examen no está; el día del examen y sin fecha, sí', () => {
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: '2026-12-19' }} ahora={AHORA} datos={sinResultados} />)
    expect(screen.queryByRole('link', nombre)).toBeNull()
    expect(screen.getByRole('link', { name: 'Contar cómo me fue: Biología' })).toBeTruthy()
    for (const fechaExamen of ['2026-12-20', null]) {
      cleanup()
      render(<TarjetaDeMateria materia={{ ...materia, fechaExamen }} ahora={AHORA} datos={sinResultados} />)
      expect(screen.getByRole('link', nombre)).toBeTruthy()
    }
  })
  it('lo que quedó empezado se sigue ofreciendo', () => {
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: '2026-12-19' }} ahora={AHORA} datos={sinResultados} empezado={{ tipo: 'cuestionario', respondidas: 1, total: 5 }} />)
    expect(screen.getByRole('link', { name: /^Seguir donde estaba/ })).toBeTruthy()
  })
})

describe('C535 · con pase, el simulacro de la semana del final tiene botón en la lista', () => {
  const nombre = `Hacer el simulacro: ${materia.nombre}`
  const semana = { ...datos, practicoHoy: false, hoy: { temas: ['A'], simulacro: true, corto: true }, sinPase: false }

  it('lleva a «Para hoy» y es el principal', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={semana} />)
    const enlace = screen.getByRole('link', { name: nombre })
    expect(enlace.textContent).toBe('Hacer el simulacro')
    expect(enlace.getAttribute('href')).toBe(`/autodidacta/${materia.id}#para-hoy`)
    expect(enlace.className).toMatch(/(^|\s)bg-accion(\s|$)/)
  })

  it.each([
    ['con lo de hoy hecho', { practicoHoy: true }],
    ['sin saber si tiene pase', { sinPase: undefined }],
    ['fuera de la semana del final', { hoy: { temas: ['A'], simulacro: true } }],
  ])('%s no se dibuja', (_caso, extra) => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...semana, ...extra }} />)
    expect(screen.queryByRole('link', { name: nombre })).toBeNull()
  })
})
