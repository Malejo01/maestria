// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import type { QuestionType } from '@/lib/types'
import { QuestionTypeSelector } from './question-type-selector'

afterEach(cleanup)

describe('F8 · QuestionTypeSelector: "Más tipos (como en Moodle)"', () => {
  it('sin conMasTipos (el alumno): sólo los cuatro de siempre', () => {
    render(<QuestionTypeSelector value={['multiple_choice']} onChange={vi.fn()} />)
    expect(screen.getAllByRole('button')).toHaveLength(4)
    expect(screen.queryByText('Más tipos (como en Moodle)')).toBeNull()
  })

  it('el docente: el grupo cerrado; al abrirlo, los siete tipos de Moodle, y elegir uno lo suma', () => {
    const onChange = vi.fn()
    render(<QuestionTypeSelector conMasTipos value={['multiple_choice']} onChange={onChange} />)
    const grupo = screen.getByRole('button', { name: /Más tipos \(como en Moodle\)/ })
    expect(grupo.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: /Emparejamiento/ })).toBeNull()
    fireEvent.click(grupo)
    expect(grupo.getAttribute('aria-expanded')).toBe('true')
    for (const tipo of ['Varias correctas', 'Emparejamiento', 'Ordenamiento', 'Seleccionar la palabra', 'Arrastrar al texto', 'Palabra faltante', 'Calculada']) {
      expect(screen.getByRole('button', { name: new RegExp(tipo) })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('button', { name: /Emparejamiento/ }))
    expect(onChange).toHaveBeenLastCalledWith(['multiple_choice', 'matching'])
  })

  it('con alguno de Moodle ya elegido, el grupo arranca abierto y dice cuántos', () => {
    render(<QuestionTypeSelector conMasTipos value={['multiple_choice', 'ordering', 'calculated']} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Más tipos \(como en Moodle\)/ }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('2 elegidos')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Ordenamiento/ }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('BM2d · «Respuesta larga» a la vista, junto a «Respuesta corta»', () => {
  it('el docente la ve sin abrir «Más tipos», con su descripción, justo después de la corta', () => {
    render(<QuestionTypeSelector conMasTipos value={['multiple_choice']} onChange={vi.fn()} />)
    const nombres = screen.getAllByRole('button').map((b) => b.getAttribute('data-tipo-de-pregunta'))
    expect(nombres.slice(0, 5)).toEqual(['multiple_choice', 'true_false', 'short_answer', 'essay', 'numeric'])
    expect(screen.getByRole('button', { name: /Respuesta larga/ })).toBeTruthy()
    expect(screen.getByText('Consignas para desarrollar. Vos confirmás la nota que sugiere MaestrIA.')).toBeTruthy()
    expect(screen.queryByText(/ensayo/i)).toBeNull()
  })

  it('elegirla no cuenta como uno de «Más tipos» y no lo abre', () => {
    render(<QuestionTypeSelector conMasTipos value={['multiple_choice', 'essay']} onChange={vi.fn()} />)
    const grupo = screen.getByRole('button', { name: /Más tipos \(como en Moodle\)/ })
    expect(grupo.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText(/elegido/)).toBeNull()
  })

  it('el alumno no la ve', () => {
    render(<QuestionTypeSelector value={['multiple_choice']} onChange={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /Respuesta larga/ })).toBeNull()
  })
})

describe('BO4 · el primer toque reemplaza al tipo de defecto (solo la docente en Armar)', () => {
  function Controlado({ inicial = ['multiple_choice'] as QuestionType[], reemplaza = true, conMasTipos = true }) {
    const [v, setV] = useState<QuestionType[]>(inicial)
    return (
      <>
        <QuestionTypeSelector conMasTipos={conMasTipos} primerToqueReemplaza={reemplaza} value={v} onChange={setV} />
        <output data-testid="v">{v.join(',')}</output>
      </>
    )
  }
  const valor = () => screen.getByTestId('v').textContent
  const pulsado = (n: RegExp) => screen.getByRole('button', { name: n }).getAttribute('aria-pressed')

  it('el primer toque reemplaza, el segundo suma, el tercero quita y nunca queda vacío', () => {
    render(<Controlado />)
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(valor()).toBe('true_false')
    expect(pulsado(/Opción múltiple/)).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: /Respuesta corta/ }))
    expect(valor()).toBe('true_false,short_answer')
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(valor()).toBe('short_answer')
    fireEvent.click(screen.getByRole('button', { name: /Respuesta corta/ }))
    expect(valor()).toBe('short_answer')
  })

  it('anuncia el reemplazo en una región viva siempre montada', () => {
    const { container } = render(<Controlado />)
    const region = container.querySelector('[data-aviso-de-reemplazo]')!
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(region.textContent).toMatch(/Elegiste Verdadero o falso\. Sacamos Opción múltiple/)
    fireEvent.click(screen.getByRole('button', { name: /Respuesta corta/ }))
    expect(region.textContent).toBe('')
  })

  it('tocar el de defecto no cuenta como primer toque', () => {
    render(<Controlado />)
    fireEvent.click(screen.getByRole('button', { name: /Opción múltiple/ }))
    expect(valor()).toBe('multiple_choice')
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(valor()).toBe('true_false')
  })

  it('sin la opción (el alumno): suma como siempre', () => {
    render(<Controlado reemplaza={false} conMasTipos={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(valor()).toBe('multiple_choice,true_false')
  })

  it('si la selección no es la de defecto, suma', () => {
    render(<Controlado inicial={['numeric']} />)
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(valor()).toBe('numeric,true_false')
  })

  it('los botones de la docente miden al menos 44 px; el chip del alumno no se toca', () => {
    const { unmount } = render(<QuestionTypeSelector esDocente value={['multiple_choice']} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Verdadero o falso/ }).className).toMatch(/min-h-11/)
    unmount()
    render(<QuestionTypeSelector value={['multiple_choice']} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Verdadero o falso/ }).className).not.toMatch(/min-h-11/)
  })

  it('si el padre dice que ya tocó, al volver a montar el primer toque suma', () => {
    function Padre() {
      const [v, setV] = useState<QuestionType[]>(['multiple_choice'])
      const [tocado, setTocado] = useState(false)
      const [visible, setVisible] = useState(true)
      return (
        <>
          <button type="button" onClick={() => setVisible((x) => !x)}>alternar</button>
          {visible && (
            <QuestionTypeSelector
              esDocente
              primerToqueReemplaza
              tocado={tocado}
              onTocar={() => setTocado(true)}
              value={v}
              onChange={setV}
            />
          )}
          <output data-testid="v">{v.join(',')}</output>
        </>
      )
    }
    render(<Padre />)
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(valor()).toBe('true_false')
    // La docente vuelve al de defecto (suma) y cierra y reabre el selector.
    fireEvent.click(screen.getByRole('button', { name: /Opción múltiple/ }))
    expect(valor()).toBe('true_false,multiple_choice')
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(valor()).toBe('multiple_choice')
    fireEvent.click(screen.getByText('alternar'))
    fireEvent.click(screen.getByText('alternar'))
    // Otra vez la de defecto sola: sin el estado del padre, este toque reemplazaría de nuevo.
    fireEvent.click(screen.getByRole('button', { name: /Respuesta corta/ }))
    expect(valor()).toBe('multiple_choice,short_answer')
  })

  it('el anuncio no queda viejo si el valor cambia por fuera', () => {
    function Padre() {
      const [v, setV] = useState<QuestionType[]>(['multiple_choice'])
      return (
        <>
          <button type="button" onClick={() => setV(['numeric'])}>sugerir</button>
          <button type="button" onClick={() => setV(['multiple_choice'])}>reiniciar</button>
          <QuestionTypeSelector esDocente primerToqueReemplaza value={v} onChange={setV} />
        </>
      )
    }
    const { container } = render(<Padre />)
    const region = container.querySelector('[data-aviso-de-reemplazo]')!
    fireEvent.click(screen.getByRole('button', { name: /Verdadero o falso/ }))
    expect(region.textContent).toMatch(/Elegiste/)
    fireEvent.click(screen.getByText('sugerir'))
    expect(region.textContent).toBe('')
    fireEvent.click(screen.getByText('reiniciar'))
    expect(region.textContent).toBe('')
  })
})

describe('BO4b · cableado: solo la docente recibe el primer toque que reemplaza', () => {
  it('curriculum-selector y quiz-mode-dialog lo derivan de esDocente / el rol', async () => {
    const { readFileSync } = await import('node:fs')
    const curr = readFileSync('components/curriculum-selector.tsx', 'utf8')
    expect(curr).toMatch(/primerToqueReemplaza=\{isDocente\}/)
    expect(curr).toMatch(/esDocente=\{isDocente\}/)
    const dialogo = readFileSync('components/quiz-mode-dialog.tsx', 'utf8')
    expect(dialogo).toMatch(/primerToqueReemplaza=\{esDocente\}/)
    expect(dialogo).toMatch(/esDocente=\{esDocente\}/)
  })
})

describe('LS179 · tokens del sistema', () => {
  it('ni los chips ni el grupo «Más tipos» traen tamaños, radios o colores sueltos', () => {
    const { container } = render(<QuestionTypeSelector esDocente conMasTipos sugeridos={['ordering']} value={['multiple_choice', 'ordering']} onChange={vi.fn()} />)
    expect(container.innerHTML).not.toMatch(/\btext-sm\b|\btext-xs\b|\brounded-xl\b|\bbg-card\b|\bborder-border\b|\bborder-primary\b|\bbg-primary\b/)
  })

  it('los selectores data-* de los chips y de la región viva siguen ahí (los usa el e2e bo4-tipos)', () => {
    const { container } = render(<QuestionTypeSelector value={['multiple_choice']} onChange={vi.fn()} />)
    expect(container.querySelector('[data-tipo-de-pregunta="multiple_choice"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('[data-aviso-de-reemplazo]')?.getAttribute('role')).toBe('status')
  })

  it('el chip seleccionado y el no seleccionado se distinguen por borde y fondo del sistema', () => {
    render(<QuestionTypeSelector value={['multiple_choice']} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Opción múltiple/ }).className).toMatch(/border-accion/)
    expect(screen.getByRole('button', { name: /Verdadero o falso/ }).className).toMatch(/border-borde\b/)
  })
})
