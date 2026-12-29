// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SemanaDelFinal, primarioDeLaSemana } from './semana-del-final'

afterEach(cleanup)

const base = { puedeSimulacro: true, puedePracticar: true, ocupado: false, hayFlojos: true, onSimulacro: () => {}, onRepasarLoFlojo: () => {} }

describe('SemanaDelFinal (BK3)', () => {
  it('con 5 días: «Te faltan 5 días: hoy, simulacro de 20 minutos» y el botón directo', async () => {
    const onSimulacro = vi.fn()
    render(<SemanaDelFinal {...base} dias={5} onSimulacro={onSimulacro} />)
    expect(screen.getByText('Te faltan 5 días: hoy, simulacro de 20 minutos')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Hacer el simulacro de 20 minutos' }))
    expect(onSimulacro).toHaveBeenCalled()
  })

  it('con 1 día, en singular', () => {
    render(<SemanaDelFinal {...base} dias={1} />)
    expect(screen.getByText('Falta 1 día: hoy, simulacro de 20 minutos')).toBeTruthy()
  })

  it('el día del examen: «Hoy es el examen: repasá lo flojo», con el botón de lo flojo', async () => {
    const onRepasar = vi.fn()
    render(<SemanaDelFinal {...base} dias={0} onRepasarLoFlojo={onRepasar} />)
    expect(screen.getByText('Hoy es el examen: repasá lo que tenés que reforzar')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /simulacro/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Repasar lo que hay que reforzar' }))
    expect(onRepasar).toHaveBeenCalled()
  })

  it('CJ7b · sin pase, con la práctica de hoy y simulacro mañana: «Mañana: repasá lo flojo» y lo gratis bajo «Repasar lo flojo»', () => {
    render(<SemanaDelFinal {...base} dias={5} puedeSimulacro={false} sinPase practicoHoy manana={{ tipo: 'simulacro' }} />)
    expect(screen.getByText('Mañana: repasá lo que tenés que reforzar')).toBeTruthy()
    expect(screen.queryByText('Mañana: simulacro')).toBeNull()
    expect(screen.getByText('Cuenta como una de tus prácticas gratis.')).toBeTruthy()
  })

  it('CJ7b · con pase, «Mañana: simulacro» y sin la línea de lo gratis; sin pase y mañana práctica, los temas', () => {
    const { unmount } = render(<SemanaDelFinal {...base} dias={5} practicoHoy manana={{ tipo: 'simulacro' }} />)
    expect(screen.getByText('Mañana: simulacro')).toBeTruthy()
    expect(screen.queryByText('Cuenta como una de tus prácticas gratis.')).toBeNull()
    unmount()
    render(<SemanaDelFinal {...base} dias={5} puedeSimulacro={false} sinPase practicoHoy manana={{ tipo: 'temas', temas: ['B'] }} />)
    expect(screen.getByText('Mañana: B')).toBeTruthy()
  })

  it('sin pase, el botón lleva a practicar lo flojo y se explica', () => {
    render(<SemanaDelFinal {...base} dias={3} puedeSimulacro={false} />)
    expect(screen.getByText('El simulacro viene con el pase.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Hacer el simulacro/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Repasar lo que hay que reforzar' })).toBeTruthy()
  })

  it('fuera de la semana del final, o con el examen pasado, no muestra nada', () => {
    for (const dias of [8, 30, -1, null]) {
      const { container, unmount } = render(<SemanaDelFinal {...base} dias={dias} />)
      expect(container.firstChild).toBeNull()
      unmount()
    }
  })

  it('CK7a · sin pase el título no promete un simulacro; con pase, como hoy', () => {
    const { unmount } = render(<SemanaDelFinal {...base} dias={5} puedeSimulacro={false} sinPase />)
    expect(screen.getByText('Te faltan 5 días: hoy, repasá lo que tenés que reforzar')).toBeTruthy()
    expect(screen.getByText('El simulacro viene con el pase.')).toBeTruthy()
    unmount()
    render(<SemanaDelFinal {...base} dias={5} />)
    expect(screen.getByText('Te faltan 5 días: hoy, simulacro de 20 minutos')).toBeTruthy()
  })

  describe('CJ2 · lo que ya hiciste hoy', () => {
    it('con pase y un simulacro de hoy: «listo por hoy», «Mañana: simulacro» y el botón secundario «Hacer otro simulacro»', () => {
      render(<SemanaDelFinal {...base} dias={5} practicoHoy manana={{ tipo: 'simulacro' }} />)
      expect(screen.getByText('Te faltan 5 días: listo por hoy.')).toBeTruthy()
      expect(screen.queryByText(/hoy, simulacro/)).toBeNull()
      expect(screen.getByText('Mañana: simulacro')).toBeTruthy()
      const boton = screen.getByRole('button', { name: 'Hacer otro simulacro de 20 minutos' })
      expect(boton.className).toContain('border-borde-control')
      expect(screen.queryByRole('button', { name: 'Hacer el simulacro de 20 minutos' })).toBeNull()
    })

    it('sin práctica de hoy, como hoy: «hoy, simulacro» y el botón principal', () => {
      render(<SemanaDelFinal {...base} dias={5} manana={{ tipo: 'simulacro' }} />)
      expect(screen.getByText('Te faltan 5 días: hoy, simulacro de 20 minutos')).toBeTruthy()
      expect(screen.queryByText('Mañana: simulacro')).toBeNull()
    })

    it('a 1 día con simulacro de hoy: «Mañana es el examen»', () => {
      render(<SemanaDelFinal {...base} dias={1} practicoHoy manana={{ tipo: 'examen' }} />)
      expect(screen.getByText('Falta 1 día: listo por hoy.')).toBeTruthy()
      expect(screen.getByText('Mañana es el examen')).toBeTruthy()
    })

    it('sin pase y sin usos no hay caja: «listo por hoy» lo dice «Para hoy» (C538)', () => {
      const { container } = render(<SemanaDelFinal {...base} dias={5} puedeSimulacro={false} puedePracticar={false} practicoHoy manana={{ tipo: 'temas', temas: ['B'] }} />)
      expect(container.firstChild).toBeNull()
    })

    it('el día del examen sin flojos: no dice «repasá lo flojo» ni dibuja botón; con flojos, como hoy', () => {
      const { unmount } = render(<SemanaDelFinal {...base} dias={0} hayFlojos={false} />)
      expect(screen.queryByText(/repasá lo que/)).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
      expect(screen.getByText(/Hoy es el examen/)).toBeTruthy()
      unmount()
      render(<SemanaDelFinal {...base} dias={0} hayFlojos />)
      expect(screen.getByText('Hoy es el examen: repasá lo que tenés que reforzar')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Repasar lo que hay que reforzar' })).toBeTruthy()
    })
  })

  it('C480 · el día del examen sin flojos y con cupo, sin botón y sin marco de acción', () => {
    const { container } = render(<SemanaDelFinal {...base} dias={0} hayFlojos={false} />)
    const clases = (container.firstChild as HTMLElement).className.split(' ')
    expect(screen.queryByRole('button')).toBeNull()
    expect(clases).not.toContain('border-accion')
    expect(clases).not.toContain('bg-accion-tenue')
    expect(clases).toContain('bg-superficie-tarjeta')
  })

  describe('L18-a · sin pase y sin temas a reforzar', () => {
    const sinNada = { ...base, puedeSimulacro: false, sinPase: true, hayFlojos: false }

    it('dice «hoy, practicá de todo el programa» y suma el botón', async () => {
      const onPracticarTodo = vi.fn()
      render(<SemanaDelFinal {...sinNada} dias={5} onPracticarTodo={onPracticarTodo} />)
      expect(screen.getByText('Te faltan 5 días: hoy, practicá de todo el programa')).toBeTruthy()
      expect(screen.getByText('El simulacro viene con el pase. Mientras, practicá de todo el programa.')).toBeTruthy()
      expect(screen.queryByText(/reforzar/)).toBeNull()
      await userEvent.click(screen.getByRole('button', { name: 'Practicar de todo el programa' }))
      expect(onPracticarTodo).toHaveBeenCalled()
      expect(screen.getByText('Cuenta como una de tus prácticas gratis.')).toBeTruthy()
    })

    it.each([
      ['sin temas a reforzar', false],
      ['con temas a reforzar', true],
    ])('C538 · sin cupo, %s: la caja no se dibuja', (_caso, hayFlojos) => {
      const { container } = render(<SemanaDelFinal {...sinNada} hayFlojos={hayFlojos} dias={5} puedePracticar={false} />)
      expect(container.firstChild).toBeNull()
    })

    it('C398 · el día del examen sin cupo tampoco dibuja el botón ni lo de las gratis', () => {
      render(<SemanaDelFinal {...sinNada} hayFlojos dias={0} puedePracticar={false} />)
      expect(screen.queryByRole('button')).toBeNull()
      expect(screen.queryByText('Cuenta como una de tus prácticas gratis.')).toBeNull()
    })

    it('con temas a reforzar o con simulacro, no sale', () => {
      const { unmount } = render(<SemanaDelFinal {...sinNada} hayFlojos dias={5} />)
      expect(screen.queryByRole('button', { name: 'Practicar de todo el programa' })).toBeNull()
      unmount()
      render(<SemanaDelFinal {...base} hayFlojos={false} dias={5} />)
      expect(screen.queryByRole('button', { name: 'Practicar de todo el programa' })).toBeNull()
    })
  })
})

describe('L21-a (C413) · primarioDeLaSemana: si la caja dibuja un botón primario', () => {
  const regla = { dias: 5, puedeSimulacro: false, puedePracticar: true, hayFlojos: true, practicoHoy: false }

  it.each([
    ['fuera de la semana del final', { dias: 20 }, false],
    ['sin fecha', { dias: null }, false],
    ['después del examen', { dias: -1 }, false],
    ['el simulacro', { puedeSimulacro: true, puedePracticar: false }, true],
    ['repasar', {}, true],
    ['practicar de todo el programa', { hayFlojos: false }, true],
    ['con lo de hoy hecho', { practicoHoy: true, puedeSimulacro: true }, false],
    ['sin cupo', { puedePracticar: false }, false],
    ['el día del examen con temas', { dias: 0 }, true],
    ['el día del examen con temas, aunque haya practicado hoy', { dias: 0, practicoHoy: true }, true],
    ['el día del examen sin temas', { dias: 0, hayFlojos: false, puedeSimulacro: true }, false],
    ['el día del examen sin cupo', { dias: 0, puedePracticar: false }, false],
    ['el día del examen, con simulacro y sin práctica («Repasar» primario y deshabilitado)', { dias: 0, puedeSimulacro: true, puedePracticar: false }, true],
  ])('%s', (_caso, extra, esperado) => {
    const p = { ...regla, ...extra }
    expect(primarioDeLaSemana(p)).toBe(esperado)
    // La función dice lo mismo que la caja dibuja.
    const { container } = render(<SemanaDelFinal {...base} {...p} />)
    const primarios = [...container.querySelectorAll('button')].filter((b) => /(^|\s)bg-accion(\s|$)/.test(b.className))
    expect(primarios.length > 0).toBe(esperado)
  })
})

describe('C538 · sin botón ni temas propios, la caja no se dibuja', () => {
  const sinCupo = { ...base, puedeSimulacro: false, puedePracticar: false }

  it.each([
    ['sin lo de hoy', false],
    ['con lo de hoy hecho', true],
  ])('faltando días y sin cupo, %s', (_caso, practicoHoy) => {
    const { container } = render(<SemanaDelFinal {...sinCupo} dias={5} practicoHoy={practicoHoy} />)
    expect(container.firstChild).toBeNull()
  })

  it('el día del examen sigue (tiene su propio texto, C472)', () => {
    const { container } = render(<SemanaDelFinal {...sinCupo} dias={0} />)
    expect(container.firstChild).not.toBeNull()
  })
})
