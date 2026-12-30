// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ContadorDelPlan, textoDelContador } from './contador-del-plan'
import type { ResumenDelPlan } from '@/lib/planes'
import { estadoEnElAvatar } from '@/lib/distintivo-del-plan'

/** G6: "12 de 15 alumnos · tu plan vence el 15/12/2026", y nada para la exenta. */
const plan: ResumenDelPlan = {
  estado: 'activo',
  nivel: 3,
  cupo: 15,
  alumnos: 12,
  venceEl: '2026-12-15T15:00:00Z',
  diasRestantes: 29,
  avisoDePruebaPendiente: false,
  cupoGratis: 2,
  topeCuestionarios: 20,
  cuestionarios: null,
  docenteNuevo: false,
  tipo: 'particular',
  aulaCursos: 0,
  alumnosPorCurso: 35,
  permiteIndividual: true,
  permiteImprimirYMoodle: true,
  fundadoraDesde: null,
}

afterEach(cleanup)

describe('textoDelContador', () => {
  it('alumnos contra el cupo y el vencimiento', () => {
    expect(textoDelContador({ plan, renovar: null })).toBe('12 de 15 alumnos · tu plan vence el 15/12/2026')
  })
  it('en prueba dice cuántos días quedan', () => {
    expect(
      textoDelContador({ plan: { ...plan, estado: 'prueba', nivel: 0, cupo: 10, alumnos: 6, diasRestantes: 18 }, renovar: null }),
    ).toBe('6 de 10 alumnos · prueba, quedan 18 días')
    expect(
      textoDelContador({ plan: { ...plan, estado: 'prueba', nivel: 0, cupo: 10, alumnos: 6, diasRestantes: 1 }, renovar: null }),
    ).toBe('6 de 10 alumnos · prueba, queda 1 día')
  })
  it('H7, en gratis: plan gratis, sin fecha', () => {
    expect(
      textoDelContador({
        plan: { ...plan, estado: 'gratis', nivel: 0, cupo: 2, alumnos: 2, venceEl: null, diasRestantes: null },
        renovar: null,
      }),
    ).toBe('2 de 2 alumnos · plan gratis')
  })
  it('vencido dice que venció', () => {
    expect(textoDelContador({ plan: { ...plan, estado: 'vencido' }, renovar: null })).toBe(
      '12 alumnos · tu plan venció el 15/12',
    )
    expect(textoDelContador({ plan: { ...plan, estado: 'vencido', nivel: 0, cupo: 10, alumnos: 3 }, renovar: null })).toBe(
      '3 alumnos · tu prueba terminó el 15/12',
    )
  })
  it('prueba sin arrancar: los alumnos y que es la prueba', () => {
    expect(
      textoDelContador({ plan: { ...plan, estado: 'prueba', nivel: 0, cupo: 10, venceEl: null, diasRestantes: null }, renovar: null }),
    ).toBe('12 de 10 alumnos · prueba')
  })
  it('la cuenta exenta (o sin la 026) no ve nada', () => {
    expect(textoDelContador({ plan: { ...plan, estado: 'exento', cupo: null }, renovar: null })).toBeNull()
    expect(textoDelContador(null)).toBeNull()
  })
})

describe('ContadorDelPlan', () => {
  it('no dibuja nada para la exenta', () => {
    const { container } = render(<ContadorDelPlan datos={{ plan: { ...plan, estado: 'exento', cupo: null }, renovar: null }} />)
    expect(container.textContent).toBe('')
  })
  it('se dibuja con el texto', () => {
    const { container } = render(<ContadorDelPlan datos={{ plan, renovar: null }} />)
    expect(container.textContent).toBe('12 de 15 alumnos · tu plan vence el 15/12/2026')
  })
})

describe('AC3 · el contador del gratis según la modalidad', () => {
  const gratis = { ...plan, estado: 'gratis' as const, nivel: 0 as const, cupo: 2, venceEl: null, diasRestantes: null }
  const texto = (p: Partial<ResumenDelPlan>) => textoDelContador({ plan: { ...gratis, ...p }, renovar: null })

  it('particular: «2 de 2 alumnos · plan gratis» (los del link cuentan como particulares)', () => {
    expect(texto({ modalidad: 'particular', alumnos: 2, lugares: { particulares: 2, curso: 0 } })).toBe('2 de 2 alumnos · plan gratis')
    expect(texto({ modalidad: 'particular', alumnos: 1, lugares: { particulares: 1, curso: 0 } })).toBe('1 de 2 alumnos · plan gratis')
  })

  it('curso: los dos cupos se llaman por cómo entraron, no «Particulares» (EQB28.3)', () => {
    expect(texto({ modalidad: 'curso', alumnos: 19, lugares: { particulares: 1, curso: 18 } })).toBe('19 alumnos en tu curso (entran hasta 35 con el link) · plan gratis')
  })

  it('C497 · con uno solo, en singular; el cupo por nombre no se dice', () => {
    expect(texto({ modalidad: 'curso', alumnos: 1, lugares: { particulares: 0, curso: 1 } })).toBe('1 alumno en tu curso (entran hasta 35 con el link) · plan gratis')
    expect(texto({ modalidad: 'curso', alumnos: 3, lugares: { particulares: 2, curso: 1 } })).not.toMatch(/por nombre|grupo/)
  })

  it('C497 · curso sin nadie por link (la docente recién llegada): la misma frase, sin el cupo por nombre', () => {
    expect(texto({ modalidad: 'curso', alumnos: 0, lugares: { particulares: 0, curso: 0 } })).toBe('0 alumnos en tu curso (entran hasta 35 con el link) · plan gratis')
    expect(texto({ modalidad: 'curso', alumnos: 2, lugares: { particulares: 2, curso: 0 } })).toBe('2 alumnos en tu curso (entran hasta 35 con el link) · plan gratis')
  })

  it('C497 · en aviso, el texto dice por qué', () => {
    expect(texto({ modalidad: 'curso', alumnos: 4, lugares: { particulares: 3, curso: 1 } })).toBe(
      '4 alumnos en tu curso (entran hasta 35 con el link) · plan gratis (cargaste 3 por nombre; el plan gratis permite 2)',
    )
    expect(texto({ modalidad: 'curso', alumnos: 37, lugares: { particulares: 2, curso: 35 } })).toBe(
      '37 alumnos en tu curso (entran hasta 35 con el link) · plan gratis (el link ya está completo)',
    )
  })

  it('sin dato (null), la regla B1: igual que curso; sin alumnos de curso, como antes', () => {
    expect(texto({ modalidad: null, alumnos: 5, lugares: { particulares: 2, curso: 3 } })).toBe('Particulares 2 de 2 · Curso 3 de 35')
    expect(texto({ modalidad: null, alumnos: 1, lugares: { particulares: 1, curso: 0 } })).toBe('1 de 2 alumnos · plan gratis')
    // Un resumen viejo, sin lugares: lo de siempre.
    expect(texto({ alumnos: 2 })).toBe('2 de 2 alumnos · plan gratis')
  })

  it('nunca «5 de 2»: el particular que conserva más de 2 ve cuántos tiene, sin el cupo', () => {
    const t = texto({ modalidad: 'particular', alumnos: 5, lugares: { particulares: 5, curso: 0 } })
    expect(t).toBe('5 alumnos · plan gratis (permite 2)')
    for (const caso of [
      { modalidad: null, alumnos: 5, lugares: { particulares: 2, curso: 3 } },
      { modalidad: 'curso' as const, alumnos: 5, lugares: { particulares: 2, curso: 3 } },
    ]) {
      expect(texto(caso)).not.toMatch(/5 de 2/)
    }
  })

  it('naranja sólo en el tope', () => {
    const lleno = (p: Partial<ResumenDelPlan>) => {
      render(<ContadorDelPlan datos={{ plan: { ...gratis, ...p }, renovar: null }} />)
      const v = document.querySelector('[data-lleno]')?.getAttribute('data-lleno')
      cleanup()
      return v
    }
    expect(lleno({ modalidad: 'particular', alumnos: 1, lugares: { particulares: 1, curso: 0 } })).toBe('no')
    expect(lleno({ modalidad: 'particular', alumnos: 2, lugares: { particulares: 2, curso: 0 } })).toBe('si')
    expect(lleno({ modalidad: 'curso', alumnos: 19, lugares: { particulares: 1, curso: 18 } })).toBe('no')
    expect(lleno({ modalidad: 'curso', alumnos: 37, lugares: { particulares: 2, curso: 35 } })).toBe('si')
  })
})

describe('AT3 · la barra y el menú cuentan lo mismo', () => {
  it.each([
    ['activo', { estado: 'activo' as const, nivel: 3 as ResumenDelPlan['nivel'], cupo: 15, alumnos: 12 }],
    ['prueba', { estado: 'prueba' as const, nivel: 0 as ResumenDelPlan['nivel'], cupo: 10, alumnos: 6 }],
  ])('plan %s: el número de alumnos de la barra es el del menú (invitaciones sin usar incluidas)', (_nombre, parcial) => {
    const resumen = { ...plan, ...parcial }
    const barra = textoDelContador({ plan: resumen, renovar: null }) ?? ''
    const menu = estadoEnElAvatar(resumen).cupo?.texto ?? ''
    expect(menu).toBe(`${resumen.alumnos} de ${resumen.cupo} alumnos`)
    expect(barra.startsWith(menu)).toBe(true)
  })
})

describe('EQB29.2 · el contador de un curso no parece un error', () => {
  const gratis = { ...plan, estado: 'gratis' as const, nivel: 0 as const, cupo: 2, venceEl: null, diasRestantes: null }
  const dibujar = (p: Partial<ResumenDelPlan>) => render(<ContadorDelPlan datos={{ plan: { ...gratis, ...p }, renovar: null }} />).container.querySelector('p')!

  it.each([
    ['2 de 2 por nombre y lugar por link', { alumnos: 3, lugares: { particulares: 2, curso: 1 } }],
    ['2 por nombre y nadie por link', { alumnos: 2, lugares: { particulares: 2, curso: 0 } }],
  ])('curso, %s: suave y con «Ver qué incluye»', (_n, p) => {
    const linea = dibujar({ modalidad: 'curso', ...p })
    expect(linea.className).toContain('text-texto-suave')
    expect(linea.className).not.toContain('text-flojo')
    expect(screen.getByRole('link', { name: 'Ver qué incluye' }).getAttribute('href')).toBe('/precios')
  })

  it.each([
    ['curso lleno', { alumnos: 37, lugares: { particulares: 2, curso: 35 } }],
    ['pasado por nombre', { alumnos: 4, lugares: { particulares: 3, curso: 1 } }],
  ])('curso, %s: mantiene el aviso y suma «Ver qué incluye»', (_n, p) => {
    expect(dibujar({ modalidad: 'curso', ...p }).className).toContain('text-flojo')
    expect(screen.getByRole('link', { name: 'Ver qué incluye' }).getAttribute('href')).toBe('/precios')
  })

  it('particular: como estaba', () => {
    const linea = dibujar({ modalidad: 'particular', alumnos: 2, lugares: { particulares: 2, curso: 0 } })
    expect(linea.className).toContain('text-flojo')
    expect(linea.textContent).toBe('2 de 2 alumnos · plan gratis')
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('L43 · C557: «Ver planes» al pasarse del tope', () => {
  const gratis: ResumenDelPlan = { ...plan, estado: 'gratis', nivel: 0, cupo: 2, alumnos: 4, venceEl: null, diasRestantes: null, modalidad: 'particular' }
  const enlace = () => screen.queryByRole('link', { name: 'Ver planes' })

  it('pasada del tope: el enlace a /precios, con lugar para tocar', () => {
    render(<ContadorDelPlan datos={{ plan: gratis, renovar: null }} />)
    expect(enlace()?.getAttribute('href')).toBe('/precios')
    expect(enlace()?.className).toContain('min-h-11')
    expect(enlace()?.className).toContain('underline')
  })
  it('justo en el tope o por debajo: sin enlace', () => {
    for (const alumnos of [1, 2]) {
      render(<ContadorDelPlan datos={{ plan: { ...gratis, alumnos }, renovar: null }} />)
      expect(enlace()).toBeNull()
      cleanup()
    }
  })
  it('en curso ya está el enlace del curso: no se agrega otro', () => {
    render(<ContadorDelPlan datos={{ plan: { ...gratis, modalidad: 'curso', lugares: { particulares: 4, curso: 0 } }, renovar: null }} />)
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })
})

describe('ContadorDelPlan · con las tareas agotadas', () => {
  const agotado = { ...plan, estado: 'gratis' as const, nivel: 0 as const, cupo: 2, alumnos: 1, venceEl: null, cuestionarios: 10, topeCuestionarios: 10 }
  const linea = (vuelveEl: string | null) =>
    render(<ContadorDelPlan datos={{ plan: { ...agotado, vuelveEl }, renovar: null }} conTareas />).container.textContent

  it('dice cuándo vuelve a armar, en día de Argentina', () => {
    expect(linea('2027-01-03T02:00:00Z')).toContain('Te quedan 0 de 10 tareas (cada 30 días) · MaestrIA vuelve a armar el 2/1')
  })
  it('sin la fecha, no promete ninguna', () => {
    expect(linea(null)).not.toMatch(/vuelve a armar/)
  })
})
