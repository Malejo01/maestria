// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { act, cleanup, render, screen } from '@testing-library/react'
import { TarjetaDeTarea } from './tarjeta-de-tarea'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import { minutosEstimados, resumirPlan, tamanoDeTarea } from '@/lib/diagnostico'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const tarea = (questionCount: number) => ({
  title: 'Fracciones',
  questionCount,
  state: 'disponible' as const,
  dueAt: null,
  opensAt: null,
  attemptsUsed: 0,
  maxAttempts: null,
  bestScore: null,
})

function dibujar(preguntas: number) {
  render(
    <ul>
      <TarjetaDeTarea assignment={tarea(preguntas)} materia="Matemática" docente="Irina" principal abriendo={false} alEmpezar={() => {}} />
    </ul>,
  )
}

describe('L5 · la tarjeta dice cuántas preguntas tiene la tarea', () => {
  it('con una sola pregunta, en singular', () => {
    dibujar(1)
    expect(screen.getByText(/^1 pregunta · unos 5 min/)).toBeTruthy()
  })

  it('con 40 preguntas', () => {
    dibujar(40)
    expect(screen.getByText(/^40 preguntas · unos 50 min/)).toBeTruthy()
  })

  it('el tiempo es la misma estimación que el resumen del diagnóstico', () => {
    for (const n of [1, 6, 15, 28, 40]) {
      const plan = [{ unidadId: null, titulo: '', temas: [], total: n }]
      expect(minutosEstimados(n)).toBe(resumirPlan(plan).minutos)
    }
    expect(tamanoDeTarea(15)).toBe('15 preguntas · unos 20 min')
  })
})

describe('AU6c · «Ver cómo me fue»', () => {
  const con = (extra: Record<string, unknown>) =>
    render(
      <ul>
        <TarjetaDeTarea assignment={{ ...tarea(5), bestScore: 7, attemptsUsed: 1, ...extra }} materia="Matemática" docente="Irina" principal abriendo={false} alEmpezar={() => {}} />
      </ul>,
    )
  it('con un intento, el link abre ese intento en Mi progreso', () => {
    con({ ultimoIntentoId: '41' })
    expect(screen.getByRole('link', { name: /^Ver cómo me fue/ }).getAttribute('href')).toBe('/history?intento=41')
  })
  it('sin intento, no hay link', () => {
    con({ ultimoIntentoId: null })
    expect(screen.queryByRole('link', { name: /^Ver cómo me fue/ })).toBeNull()
  })
  it('en un diagnóstico nunca (el alumno no ve el resultado)', () => {
    con({ ultimoIntentoId: '41', tipo: 'diagnostico' })
    expect(screen.queryByRole('link', { name: /^Ver cómo me fue/ })).toBeNull()
  })
})

describe('LS47 · una tarea vencida', () => {
  // El cierre muestra el año solo si es otro que el actual: la hora va fija en 2026 o desde el 1/1/2027 cambia el texto.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-10T12:00:00.000Z'))
  })
  type Tarea = Parameters<typeof TarjetaDeTarea>[0]['assignment']
  const vencida = (extra: Partial<Tarea> = {}): Tarea => ({
    ...tarea(5),
    state: 'vencida',
    dueAt: '2026-11-29T15:00:00.000Z',
    maxAttempts: 1,
    ...extra,
  })
  const dibujarVencida = (a: Tarea) =>
    render(
      <ul>
        <TarjetaDeTarea assignment={a} materia="Lengua" docente="Irina" principal={false} abriendo={false} alEmpezar={() => {}} />
      </ul>,
    )

  it('dice cuándo se cerró, no «Te queda… intento», y no tiene un botón apagado', () => {
    dibujarVencida(vencida())
    expect(screen.getByText(/Se cerró el 29\/11/)).toBeTruthy()
    expect(screen.queryByText(/Te queda/)).toBeNull()
    expect(screen.queryByText(/Vencida/)).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('si la había hecho, lo dice sin contar intentos que ya no se pueden usar', () => {
    dibujarVencida(vencida({ attemptsUsed: 1, maxAttempts: 3 }))
    expect(screen.getByText(/Se cerró el 29\/11 · la hiciste 1 vez/)).toBeTruthy()
    expect(screen.queryByText(/quedan/)).toBeNull()
  })

  it('LS47b · el año sólo aparece si el cierre es de otro año que el actual', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-10T12:00:00.000Z'))
    dibujarVencida(vencida({ dueAt: '2025-11-29T15:00:00.000Z' }))
    expect(screen.getByText(/Se cerró el 29\/11\/2025/)).toBeTruthy()
    cleanup()
    dibujarVencida(vencida({ dueAt: '2026-11-29T15:00:00.000Z' }))
    expect(screen.getByText(/Se cerró el 29\/11(?!\/)/)).toBeTruthy()
  })

  it('LS47b · vencida con intentos hechos: «Ver cómo me fue» sigue y lleva a ese intento', () => {
    dibujarVencida(vencida({ attemptsUsed: 2, maxAttempts: 3, ultimoIntentoId: '2070' }))
    const link = screen.getByRole('link', { name: /^Ver cómo me fue/ })
    expect(link.getAttribute('href')).toBe('/history?intento=2070')
  })

  it('una tarea disponible sigue como siempre', () => {
    render(
      <ul>
        <TarjetaDeTarea assignment={{ ...tarea(5), maxAttempts: 1 }} materia="Lengua" docente="Irina" principal abriendo={false} alEmpezar={() => {}} />
      </ul>,
    )
    expect(screen.getByText(/Te queda 1 de 1 intento/)).toBeTruthy()
    // EQC14.3: el nombre dice de cuál, empezando por el texto visible.
    const boton = screen.getByRole('button', { name: `Empezar tarea: ${tarea(5).title}` })
    expect(boton.textContent).toBe('Empezar tarea')
  })
})

describe('EQB36.1 · la tarjeta de una tarea sin nada calificado', () => {
  it('dice que espera a la docente, sin «mejor nota»', () => {
    const { container } = render(
      <ul>
        <TarjetaDeTarea assignment={{ ...tarea(3), attemptsUsed: 1, sinCalificar: true }} materia="Matemática" docente="Irina" principal abriendo={false} alEmpezar={() => {}} />
      </ul>,
    )
    expect(container.textContent).toContain('Espera que tu docente la corrija')
    expect(container.textContent).not.toMatch(/nota|de 10/)
  })
})

describe('EQB39.2 · la tarjeta con la nota a medias', () => {
  it('dice «Nota por ahora» y lo que falta, no «tu mejor nota»', () => {
    const { container } = render(
      <ul>
        <TarjetaDeTarea
          assignment={{ title: 'T', questionCount: 5, state: 'disponible', dueAt: null, opensAt: null, attemptsUsed: 1, maxAttempts: null, bestScore: 10, tipo: 'tarea', ultimoIntentoId: null, porCorregir: 2 }}
          materia="Lengua" docente="Irina" principal={false} abriendo={false} alEmpezar={() => {}}
        />
      </ul>,
    )
    expect(container.textContent).toContain('Nota por ahora: 10 de 10 · faltan 2 que corrige tu docente')
    expect(container.textContent).not.toMatch(/mejor nota/i)
  })
})

describe('EQC2.2 · un toque antes de que la página responda', () => {
  const tarjeta = (alEmpezar: () => void, estado: 'disponible' | 'programada' = 'disponible') => (
    <ul>
      <TarjetaDeTarea
        assignment={{ title: 'Fracciones', questionCount: 3, state: estado, dueAt: null, opensAt: null, attemptsUsed: 0, maxAttempts: null, bestScore: null, tipo: 'tarea', ultimoIntentoId: null, sinCalificar: false, porCorregir: 0 } as never}
        materia="Mate" docente="Profe" principal abriendo={false} alEmpezar={alEmpezar}
      />
    </ul>
  )
  it('el botón llega del servidor listo para anotarlo, y al activarse abre la tarea una vez', async () => {
    const alEmpezar = vi.fn()
    const caja = document.body.appendChild(document.createElement('div'))
    caja.innerHTML = renderToString(tarjeta(alEmpezar))
    const boton = caja.querySelector('button')!
    const aviso = document.getElementById(boton.getAttribute('popovertarget')!)!
    expect(aviso.textContent).toBe(MIS_TAREAS_ALUMNO.toqueRecibido)
    let abierto = true
    const matches = aviso.matches.bind(aviso)
    aviso.matches = (s: string) => (s === ':popover-open' ? abierto : matches(s))
    aviso.hidePopover = () => void (abierto = false)
    let raiz!: ReturnType<typeof hydrateRoot>
    await act(async () => {
      raiz = hydrateRoot(caja, tarjeta(alEmpezar))
    })
    expect(alEmpezar).toHaveBeenCalledTimes(1)
    act(() => raiz.unmount())
    caja.remove()
  })
  it('sin botón (programada) no hay nada que anotar', () => {
    expect(renderToString(tarjeta(() => {}, 'programada'))).not.toContain('popovertarget')
  })
})

describe('EQC7.3 · un diagnóstico ya rendido se dice una vez', () => {
  it('solo «Ya lo rendiste»', () => {
    render(
      <ul>
        <TarjetaDeTarea assignment={{ ...tarea(3), state: 'sin_intentos', tipo: 'diagnostico', attemptsUsed: 1, maxAttempts: 1 } as never} materia="Mate" docente="Profe" principal={false} abriendo={false} alEmpezar={() => {}} />
      </ul>,
    )
    expect(screen.getByText('Ya lo rendiste')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Sin intentos|Usaste/)
  })
  it('una tarea sin intentos sigue diciéndolo', () => {
    render(
      <ul>
        <TarjetaDeTarea assignment={{ ...tarea(3), state: 'sin_intentos', attemptsUsed: 1, maxAttempts: 1 } as never} materia="Mate" docente="Profe" principal={false} abriendo={false} alEmpezar={() => {}} />
      </ul>,
    )
    expect(document.body.textContent).toContain('Sin intentos disponibles · Usaste tu único intento')
  })
})

describe('EQC14.3 · cada botón de la tarjeta dice de qué tarea es', () => {
  it('«Hacer otro intento» también, empezando por el texto visible', () => {
    const t = { ...tarea(5), maxAttempts: 3, attemptsUsed: 1 }
    render(
      <ul>
        <TarjetaDeTarea assignment={t} materia="Lengua" docente="Irina" principal abriendo={false} alEmpezar={() => {}} />
      </ul>,
    )
    const boton = screen.getByRole('button', { name: `Hacer otro intento: ${t.title}` })
    expect(boton.textContent).toBe('Hacer otro intento')
  })
})
