// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState, type ComponentProps } from 'react'
import { QuizModeDialog } from './quiz-mode-dialog'
import { CLAVE_ULTIMO_MODO } from '@/lib/modo-y-cantidad'

afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
})
beforeEach(() => window.localStorage.clear())

function Prueba({
  rol,
  alElegir,
  conCantidad = true,
}: {
  rol: 'docente' | 'alumno'
  alElegir: (modo: string, cantidad?: number) => void
  conCantidad?: boolean
}) {
  const [valor, setValor] = useState('10')
  const ajustar = (d: number) => setValor((v) => String(Math.min(50, Math.max(5, Number(v) + d))))
  return (
    <QuizModeDialog
      open
      onOpenChange={() => {}}
      rol={rol}
      onSelectMode={alElegir}
      showQuestionCountSelector={conCantidad}
      questionCountValue={valor}
      onQuestionCountValueChange={setValor}
      onDecreaseQuestionCount={() => ajustar(-1)}
      onIncreaseQuestionCount={() => ajustar(1)}
      isQuestionCountValid={Number.isInteger(Number(valor)) && Number(valor) >= 5 && Number(valor) <= 50}
    />
  )
}

const boton = () => screen.getByRole('button', { name: /^Generar/ })

describe('AM4 · el diálogo de modo y cantidad', () => {
  it('el docente abre sin ningún modo marcado y «Generar» está deshabilitado con su motivo', () => {
    render(<Prueba rol="docente" alElegir={() => {}} />)
    for (const r of screen.getAllByRole('radio')) expect(r.getAttribute('aria-checked')).toBe('false')
    expect(boton().getAttribute('aria-disabled')).toBe('true')
    // LS124b: dos veces, en la región viva y en el motivo visible.
    expect(screen.getAllByText('Elegí un enfoque para seguir')).toHaveLength(2)
  })

  it('tocar un modo no genera; recién «Generar» llama con el modo y la cantidad', () => {
    const alElegir = vi.fn()
    render(<Prueba rol="docente" alElegir={alElegir} />)
    fireEvent.click(screen.getAllByRole('radio')[0])
    expect(alElegir).not.toHaveBeenCalled()
    expect(boton().textContent).toBe('Generar 10 preguntas teóricas')
    fireEvent.click(boton())
    expect(alElegir).toHaveBeenCalledTimes(1)
    expect(alElegir).toHaveBeenCalledWith('teorico', 10)
  })

  it('− y + y los atajos cambian la cantidad dentro del rango', () => {
    const alElegir = vi.fn()
    render(<Prueba rol="docente" alElegir={alElegir} />)
    fireEvent.click(screen.getAllByRole('radio')[1])
    fireEvent.click(screen.getByRole('button', { name: 'Una pregunta más' }))
    expect(boton().textContent).toBe('Generar 11 preguntas prácticas')
    fireEvent.click(screen.getByRole('button', { name: 'Una pregunta menos' }))
    fireEvent.click(screen.getByRole('button', { name: 'Una pregunta menos' }))
    expect(boton().textContent).toBe('Generar 9 preguntas prácticas')
    fireEvent.click(screen.getByRole('button', { name: '5 preguntas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Una pregunta menos' }))
    expect(boton().textContent).toBe('Generar 5 preguntas prácticas')
    fireEvent.click(screen.getByRole('button', { name: '15 preguntas' }))
    fireEvent.click(boton())
    expect(alElegir).toHaveBeenCalledWith('practico', 15)
  })

  it('las flechas del teclado mueven la elección, sin generar', () => {
    const alElegir = vi.fn()
    render(<Prueba rol="docente" alElegir={alElegir} />)
    const radios = screen.getAllByRole('radio')
    fireEvent.keyDown(radios[0], { key: 'ArrowDown' })
    expect(radios[0].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radios[0], { key: 'ArrowDown' })
    expect(radios[1].getAttribute('aria-checked')).toBe('true')
    expect(alElegir).not.toHaveBeenCalled()
  })

  it('el alumno abre con el último modo que usó y lo recuerda al generar', () => {
    window.localStorage.setItem(CLAVE_ULTIMO_MODO, 'mixto')
    const alElegir = vi.fn()
    render(<Prueba rol="alumno" alElegir={alElegir} conCantidad={false} />)
    expect(screen.getAllByRole('radio')[2].getAttribute('aria-checked')).toBe('true')
    expect(boton().textContent).toBe('Generar preguntas mixtas')
    fireEvent.click(screen.getAllByRole('radio')[0])
    fireEvent.click(boton())
    expect(alElegir).toHaveBeenCalledWith('teorico')
    expect(window.localStorage.getItem(CLAVE_ULTIMO_MODO)).toBe('teorico')
  })

  it('el docente no hereda el modo guardado', () => {
    window.localStorage.setItem(CLAVE_ULTIMO_MODO, 'mixto')
    render(<Prueba rol="docente" alElegir={() => {}} />)
    for (const r of screen.getAllByRole('radio')) expect(r.getAttribute('aria-checked')).toBe('false')
  })

  it('el pie con «Generar» y su motivo está fuera del área con scroll', () => {
    render(<Prueba rol="docente" alElegir={() => {}} />)
    const pie = document.querySelector('[data-pie-del-dialogo]') as HTMLElement
    expect(pie).toBeTruthy()
    expect(pie.contains(boton())).toBe(true)
    const area = document.querySelector('.min-h-0.overflow-y-auto') as HTMLElement
    expect(area).toBeTruthy()
    expect(area.contains(pie)).toBe(false)
    expect(area.contains(screen.getAllByRole('radio')[0])).toBe(true)
  })

  it('tocar «Generar» sin modo lleva el foco al primer radio y no llama al callback', () => {
    const alElegir = vi.fn()
    render(<Prueba rol="docente" alElegir={alElegir} />)
    fireEvent.click(boton())
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[0])
    expect(alElegir).not.toHaveBeenCalled()
  })

  it('el error de cantidad aparece recién al salir del campo', () => {
    render(<Prueba rol="docente" alElegir={() => {}} />)
    const campo = screen.getByRole('spinbutton')
    fireEvent.change(campo, { target: { value: '3' } })
    expect(screen.queryByText(/Ingresá un número entero/)).toBeNull()
    fireEvent.blur(campo)
    expect(screen.getByText(/Ingresá un número entero entre 5 y 50/)).toBeTruthy()
  })

  it('con el campo vacío el rango se muestra en tono neutro', () => {
    render(<Prueba rol="docente" alElegir={() => {}} />)
    const campo = screen.getByRole('spinbutton')
    fireEvent.change(campo, { target: { value: '' } })
    fireEvent.blur(campo)
    expect(screen.getByText('Rango permitido: 5 a 50.')).toBeTruthy()
  })

  it('EQB9.4b · el enfoque dice «tarea» con docente y «cuestionario» con alumno', () => {
    render(<Prueba rol="alumno" alElegir={() => {}} />)
    expect(screen.getByRole('radiogroup', { name: 'Enfoque del cuestionario' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Enfoque de la tarea' })).toBeNull()
  })

  it('el grupo de modos tiene título visible y está asociado', () => {
    render(<Prueba rol="docente" alElegir={() => {}} />)
    expect(screen.getByRole('radiogroup', { name: 'Enfoque de la tarea' })).toBeTruthy()
  })
})

describe('LS9 · cada apertura arranca limpia', () => {
  function ConApertura() {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button type="button" onClick={() => setOpen((v) => !v)}>alternar</button>
        <QuizModeDialog open={open} onOpenChange={setOpen} rol="docente" onSelectMode={() => {}} />
      </>
    )
  }
  it('lo marcado en una apertura no se ve en la siguiente', async () => {
    render(<ConApertura />)
    fireEvent.click(screen.getAllByRole('radio')[0])
    expect(screen.getAllByRole('radio')[0].getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByText('alternar'))
    await waitFor(() => expect(screen.queryAllByRole('radio')).toHaveLength(0))
    fireEvent.click(screen.getByText('alternar'))
    for (const r of await screen.findAllByRole('radio')) expect(r.getAttribute('aria-checked')).toBe('false')
  })
})

describe('LS124b · el motivo de «Generar» se anuncia en una región que ya estaba', () => {
  it('la región viva es el mismo nodo cuando el motivo se va y cuando vuelve con otro texto', () => {
    render(<Prueba rol="docente" alElegir={() => {}} />)
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('Elegí un enfoque para seguir')
    fireEvent.click(screen.getAllByRole('radio')[0])
    expect(region.textContent).toBe('')
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } })
    expect(document.querySelector('[data-anuncio]')).toBe(region)
    expect(region.textContent).toMatch(/Ingresá una cantidad entre 5 y 50/)
  })
})

describe('LS184 · tokens del sistema', () => {
  it('el diálogo no trae tamaños, radios ni colores sueltos propios (los primitivos de components/ui quedan afuera), y conserva título y descripción (LS86)', () => {
    render(<Prueba rol="docente" alElegir={() => {}} />)
    const dialogo = screen.getByRole('dialog')
    expect(dialogo.innerHTML).not.toMatch(/\btext-3xl\b|\brounded-(md|xl|2xl|3xl)\b|\bborder-border\b/)
    expect(dialogo.getAttribute('aria-labelledby')).toBeTruthy()
    expect(dialogo.getAttribute('aria-describedby')).toBeTruthy()
  })
})

describe('CQ7b · el repaso de las erradas con lo que ya llegó', () => {
  function Repaso({ llegaron, alElegir, inicial }: { llegaron: number; alElegir: (m: string, c?: number) => void; inicial: string }) {
    const [valor, setValor] = useState(inicial)
    return (
      <QuizModeDialog
        open
        onOpenChange={() => {}}
        rol="docente"
        onSelectMode={alElegir}
        description="Elegí cuántas preguntas querés y sobre qué."
        questionCountValue={valor}
        onQuestionCountValueChange={setValor}
        isQuestionCountValid={Number(valor) >= 1 && Number(valor) <= 50}
        minQuestionCount={1}
        repasoLlegaron={llegaron}
      />
    )
  }

  it('con la cantidad igual a lo cargado: no se usa IA, sin enfoque y el botón dice «Revisar las 2 preguntas»', () => {
    const alElegir = vi.fn()
    render(<Repaso llegaron={2} inicial="2" alElegir={alElegir} />)
    expect(screen.getByText('Son las preguntas que ya cargamos: no se usa IA.')).toBeTruthy()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.queryByText('Enfoque de la tarea')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Generar/ })).toBeNull()
    const revisar = screen.getByRole('button', { name: 'Revisar las 2 preguntas' })
    expect(revisar.getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(revisar)
    expect(alElegir).toHaveBeenCalledTimes(1)
    expect(alElegir.mock.calls[0][1]).toBe(2)
  })

  it('con más cantidad: dice cuántas arma MaestrIA, vuelve el enfoque y hay que elegirlo', () => {
    const alElegir = vi.fn()
    render(<Repaso llegaron={2} inicial="4" alElegir={alElegir} />)
    expect(screen.getByText('MaestrIA arma 2 más y se mantienen las 2 cargadas.')).toBeTruthy()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: /^Generar/ }))
    expect(alElegir).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('radio')[0])
    fireEvent.click(screen.getByRole('button', { name: /^Generar 4/ }))
    expect(alElegir).toHaveBeenCalledTimes(1)
  })

  it('L27 (C443) · con menos que lo cargado tampoco hace falta IA: abajo «Revisar las 2 preguntas», no «Generar»', () => {
    const alElegir = vi.fn()
    render(<Repaso llegaron={3} inicial="2" alElegir={alElegir} />)
    expect(screen.queryByRole('button', { name: /^Generar/ })).toBeNull()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.getByText('Son las preguntas que ya cargamos: no se usa IA.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Revisar las 2 preguntas' }))
    expect(alElegir).toHaveBeenCalledTimes(1)
    expect(alElegir.mock.calls[0][1]).toBe(2)
  })

  it('con una sola cargada, el botón va en singular', () => {
    render(<Repaso llegaron={1} inicial="1" alElegir={() => {}} />)
    expect(screen.getByRole('button', { name: 'Revisar la pregunta' })).toBeTruthy()
  })
})

describe('L11-2 · la prop `fuente` («De dónde salen las preguntas»)', () => {
  type Fuente = ComponentProps<typeof QuizModeDialog>['fuente']
  const conFuente = (fuente: Fuente, alElegir = vi.fn(), rol: 'docente' | 'alumno' = 'docente') => {
    render(
      <QuizModeDialog open onOpenChange={() => {}} rol={rol} onSelectMode={alElegir} questionCountValue="10" showQuestionTypeSelector fuente={fuente} />,
    )
    return alElegir
  }
  const botonPrincipal = () => document.querySelector('[data-pie-del-dialogo] button') as HTMLButtonElement
  const enfoque = () => screen.queryByRole('radiogroup', { name: /Enfoque/ })

  it('el bloque va primero en el cuerpo, arriba de «Cantidad», y el foco sigue entrando por la cantidad', async () => {
    conFuente({ bloque: <p data-bloque>Fuente</p> })
    const bloque = document.querySelector('[data-bloque]') as HTMLElement
    expect(bloque.parentElement?.firstElementChild).toBe(bloque)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('spinbutton')))
  })

  it('L13.4 · con las fuentes del banco, el foco entra por el radio de la marcada y no por la cantidad', async () => {
    conFuente({
      bloque: (
        <div data-banco-en-armar>
          <div role="radiogroup" aria-label="Fuente">
            <button type="button" role="radio" aria-checked="false">Mezcla</button>
            <button type="button" role="radio" aria-checked="true">Solo</button>
          </div>
        </div>
      ),
    })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Solo' })))
  })

  it('con `sinEnfoque`: sin enfoque, con «Formato», el texto del botón y sin pedir un modo', () => {
    const alElegir = conFuente({ bloque: null, sinEnfoque: true, textoDelBoton: 'Revisar las 10 preguntas' }, vi.fn(), 'alumno')
    expect(enfoque()).toBeNull()
    expect(screen.getByText('Formato:', { exact: false })).toBeTruthy()
    expect(botonPrincipal().textContent).toBe('Revisar las 10 preguntas')
    fireEvent.click(botonPrincipal())
    expect(alElegir).toHaveBeenCalledWith('mixto', 10)
    expect(window.localStorage.getItem(CLAVE_ULTIMO_MODO)).toBeNull()
  })

  it('con `motivo`, «Generar» queda bloqueado y lo dice', () => {
    const alElegir = conFuente({ bloque: null, sinEnfoque: true, motivo: 'Falta algo' })
    expect(botonPrincipal().getAttribute('aria-disabled')).toBe('true')
    expect(screen.getAllByText('Falta algo')).toHaveLength(2)
    fireEvent.click(botonPrincipal())
    expect(alElegir).not.toHaveBeenCalled()
  })

  it('con `motivoYaAnunciado` el motivo se ve pero el diálogo no lo anuncia (ya lo dice el bloque)', () => {
    conFuente({ bloque: null, sinEnfoque: true, motivo: 'Buscando', motivoYaAnunciado: true })
    expect(document.querySelector('[data-anuncio]')!.textContent).toBe('')
    expect(screen.getAllByText('Buscando')).toHaveLength(1)
    expect(botonPrincipal().getAttribute('aria-disabled')).toBe('true')
  })

  it('`tituloDelEnfoque` cambia el título del grupo; sin `sinEnfoque` hay que elegir un modo', () => {
    conFuente({ bloque: null, tituloDelEnfoque: 'Enfoque de las que arma la IA' })
    expect(screen.getByRole('radiogroup', { name: 'Enfoque de las que arma la IA' })).toBeTruthy()
    expect(botonPrincipal().getAttribute('aria-disabled')).toBe('true')
  })
})

describe('C492 · el enfoque de la materia llega marcado', () => {
  const conEnfoque = (rol: 'docente' | 'alumno', enfoque: string | null | undefined, alElegir = vi.fn()) => {
    render(<QuizModeDialog open onOpenChange={() => {}} rol={rol} onSelectMode={alElegir} showQuestionCountSelector={false} enfoqueDeLaMateria={enfoque} />)
    return alElegir
  }
  const marcados = () => screen.getAllByRole('radio').map((r) => r.getAttribute('aria-checked'))

  it('para la docente arranca marcado y «Generar» lo manda sin tocar nada', () => {
    const alElegir = conEnfoque('docente', 'practico')
    expect(marcados()).toEqual(['false', 'true', 'false'])
    expect(boton().getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(boton())
    expect(alElegir).toHaveBeenCalledWith('practico')
  })

  it('si elige otro, se manda el elegido', () => {
    const alElegir = conEnfoque('docente', 'practico')
    fireEvent.click(screen.getAllByRole('radio')[0])
    fireEvent.click(boton())
    expect(alElegir).toHaveBeenCalledWith('teorico')
  })

  it.each([undefined, null, '', 'otra cosa'])('sin enfoque en la materia (%j) se sigue pidiendo', (enfoque) => {
    conEnfoque('docente', enfoque)
    expect(marcados()).toEqual(['false', 'false', 'false'])
    expect(boton().getAttribute('aria-disabled')).toBe('true')
  })

  it('el alumno sigue con su último modo, no con el de la materia', () => {
    window.localStorage.setItem(CLAVE_ULTIMO_MODO, 'mixto')
    conEnfoque('alumno', 'practico')
    expect(marcados()).toEqual(['false', 'false', 'true'])
  })
})
