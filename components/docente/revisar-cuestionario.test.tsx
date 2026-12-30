// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ESPERA_DEL_ANUNCIO_MS, RevisarCuestionario, type RevisarCuestionarioProps } from './revisar-cuestionario'
import type { Question } from '@/lib/types'

afterEach(cleanup)

const pregunta = (n: number): Question =>
  ({ id: `q${n}`, type: 'true_false', question: `Enunciado ${n}`, correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema' }) as Question

function props(extra: Partial<RevisarCuestionarioProps> = {}): RevisarCuestionarioProps {
  return {
    titulo: 'Fotosíntesis',
    total: 10,
    estado: 'listo',
    preguntas: [1, 2, 3].map((n) => ({ id: `q${n}`, indice: n, pregunta: pregunta(n) })),
    onEditar: vi.fn(),
    onRehacer: vi.fn(),
    onBorrar: vi.fn(),
    onAgregar: vi.fn(),
    onCompletarFaltantes: vi.fn(),
    onGuardar: vi.fn(),
    guardando: false,
    ...extra,
  }
}

describe('RevisarCuestionario', () => {
  it('dice «Revisá y aprobá (10)» y cada pregunta trae Aprobar, Editar, Rehacer y Quitar', () => {
    render(<RevisarCuestionario {...props()} />)
    expect(screen.getByRole('heading', { name: 'Revisá y aprobá (10)' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /^Editar la pregunta/ })).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: /^Rehacer la pregunta/ })).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: /^Quitar la pregunta/ })).toHaveLength(3)
  })

  it('las acciones llaman con el id estable de la pregunta', () => {
    const p = props()
    render(<RevisarCuestionario {...p} />)
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer la pregunta 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la pregunta 3' }))
    expect(p.onRehacer).toHaveBeenCalledWith('q2')
    expect(p.onBorrar).toHaveBeenCalledWith('q3')
  })

  it('generando: las que faltan son esqueletos con «Armando la pregunta 4 de 10…» y se puede editar una que ya llegó', () => {
    const p = props({ estado: 'generando' })
    const { container } = render(<RevisarCuestionario {...p} />)
    expect(container.querySelectorAll('[data-esqueleto]')).toHaveLength(7)
    expect(screen.getByText('Armando la pregunta 4 de 10…')).toBeTruthy()
    expect(screen.getByText('Armando la pregunta 10 de 10…')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    expect(screen.getByRole('button', { name: 'Aplicar cambios' })).toBeTruthy()
  })

  it('editar aplica con el id y la pregunta cambiada', () => {
    const p = props()
    render(<RevisarCuestionario {...p} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    fireEvent.change(screen.getByDisplayValue('Enunciado 1'), { target: { value: 'Otro enunciado' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
    expect(p.onEditar).toHaveBeenCalledTimes(1)
    const [id, q] = (p.onEditar as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(id).toBe('q1')
    expect((q as Question).question).toBe('Otro enunciado')
  })

  it('sin esqueletos cuando no está generando', () => {
    const { container } = render(<RevisarCuestionario {...props({ estado: 'listo' })} />)
    expect(container.querySelectorAll('[data-esqueleto]')).toHaveLength(0)
  })

  it('«Pedir las que faltan» con cortado o error y alguna llegada', () => {
    const cortado = props({ estado: 'cortado' })
    const { unmount } = render(<RevisarCuestionario {...cortado} />)
    fireEvent.click(screen.getByRole('button', { name: 'Pedir las 7 que faltan' }))
    expect(cortado.onCompletarFaltantes).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar las 3 que llegaron' }))
    expect(cortado.onGuardar).toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Revisá y aprobá (3 de 10)' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Listo: guardar' })).toBeNull()
    unmount()

    for (const estado of ['generando', 'listo'] as const) {
      const { unmount: sacar } = render(<RevisarCuestionario {...props({ estado })} />)
      expect(screen.queryByRole('button', { name: /^Pedir las/ })).toBeNull()
      sacar()
    }
  })

  it('AS1: sin preguntas y fallido el principal es «Reintentar»; generando no; sin onReintentar queda «Listo: guardar»', () => {
    const onReintentar = vi.fn()
    const sin = props({ estado: 'error', preguntas: [], onReintentar })
    const { unmount } = render(<RevisarCuestionario {...sin} />)
    expect(screen.queryByRole('button', { name: 'Listo: guardar' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onReintentar).toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).not.toMatch(/borrador/)
    // AS8: sin ninguna pregunta, nada de «Revisá y aprobá (10)», «0 preguntas» ni «Agregar otra».
    expect(screen.getByRole('alert').textContent).toBe('No pudimos armar las preguntas' + 'Revisá tu conexión y tocá Reintentar.')
    expect(screen.queryByRole('heading', { name: /Revisá y aprobá/ })).toBeNull()
    expect(screen.queryByText('0 preguntas')).toBeNull()
    expect(screen.queryByRole('button', { name: '+ Agregar otra pregunta' })).toBeNull()
    unmount()
    render(<RevisarCuestionario {...props({ estado: 'generando', preguntas: [], onReintentar })} />)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('un solo botón principal: «Listo: guardar»; las acciones de después todavía no están', () => {
    const p = props()
    render(<RevisarCuestionario {...p} />)
    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    expect(p.onGuardar).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Probarlo yo' })).toBeNull()
    expect(screen.getByRole('button', { name: '+ Agregar otra pregunta' })).toBeTruthy()
  })

  it('guardando: el botón se deshabilita', () => {
    render(<RevisarCuestionario {...props({ guardando: true })} />)
    // L47 (C591): `aria-disabled`, para no perder el foco.
    expect(screen.getByRole('button', { name: 'Guardando…' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('ux79 · en materia de un curso del instituto sin grupo con miembros, el botón dice «Imprimir o exportar»', () => {
    const despuesDeGuardar = { onMandar: vi.fn(), onProbar: vi.fn(), soloImprimir: true }
    render(<RevisarCuestionario {...props({ despuesDeGuardar })} />)
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir o exportar' }))
    expect(despuesDeGuardar.onMandar).toHaveBeenCalled()
  })

  it('después de guardar aparecen «Mandar la tarea» (con el foco) y Probarlo yo, y se va «Listo: guardar»', () => {
    const despuesDeGuardar = { onMandar: vi.fn(), onProbar: vi.fn() }
    render(<RevisarCuestionario {...props({ despuesDeGuardar })} />)
    expect(screen.queryByRole('button', { name: 'Listo: guardar' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Mandar la tarea' }))
    expect(screen.queryByRole('button', { name: 'Compartir' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Asignar a un grupo' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Mandar la tarea' }))
    fireEvent.click(screen.getByRole('button', { name: 'Probarlo yo' }))
    expect(despuesDeGuardar.onMandar).toHaveBeenCalled()
    expect(despuesDeGuardar.onProbar).toHaveBeenCalled()
  })

  it('«Listo: guardar» queda en un pie fijo que publica --alto-barra-de-accion (para que el círculo de feedback no lo tape)', () => {
    render(<RevisarCuestionario {...props()} />)
    const pie = document.querySelector('[data-pie-de-revision]')!
    expect(pie.className).toContain('fixed')
    // En el <body>: un ancestro con transform no lo desancla.
    expect(pie.parentElement).toBe(document.body)
    expect(pie.contains(screen.getByRole('button', { name: 'Listo: guardar' }))).toBe(true)
    expect(document.documentElement.style.getPropertyValue('--alto-barra-de-accion')).not.toBe('')
  })

  it('EQB19.3 · el pie fijo tiene solo el contador y la acción principal', () => {
    render(<RevisarCuestionario {...props()} />)
    const pie = document.querySelector('[data-pie-de-revision]')!
    expect(pie.querySelector('[data-contador-revisadas]')).toBeTruthy()
    expect(Array.from(pie.querySelectorAll('button'), (b) => b.textContent)).toEqual(['Listo: guardar'])
  })

  it('EQB19.3b · guardada, en el pie fijo quedan «Mandar la tarea» y «Probarlo yo»; la pregunta va en el flujo', () => {
    render(<RevisarCuestionario {...props({ despuesDeGuardar: { onMandar: vi.fn(), onProbar: vi.fn() } })} />)
    const pie = document.querySelector('[data-pie-de-revision]')!
    expect(Array.from(pie.querySelectorAll('button'), (b) => b.textContent)).toEqual(['Mandar la tarea', 'Probarlo yo'])
    expect(pie.textContent).not.toContain('¿Qué querés hacer ahora?')
  })

  it('rehaciendo: la pregunta ocupada no se puede volver a rehacer', () => {
    render(<RevisarCuestionario {...props({ rehaciendo: ['q2'] })} />)
    // Mientras rehace, su nombre es el texto visible («Rehaciendo…», WCAG 2.5.3), no el aria-label de siempre.
    expect(screen.getByRole('button', { name: 'Rehaciendo…' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Rehacer la pregunta 2' })).toBeNull()
    expect((screen.getByRole('button', { name: 'Rehacer la pregunta 1' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('el título recibe el foco al abrir', () => {
    render(<RevisarCuestionario {...props()} />)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Revisá y aprobá (10)' }))
  })

  it('anuncia «Llegaron N de M» agrupado, no pregunta por pregunta', () => {
    vi.useFakeTimers()
    try {
      const { rerender } = render(<RevisarCuestionario {...props({ estado: 'generando', preguntas: [] })} />)
      const zona = () => document.querySelector('p.sr-only[role="status"]')!
      const tres = props({ estado: 'generando' }).preguntas
      for (const n of [1, 2, 3]) {
        rerender(<RevisarCuestionario {...props({ estado: 'generando', preguntas: tres.slice(0, n) })} />)
        act(() => { vi.advanceTimersByTime(200) })
      }
      expect(zona().textContent).toBe('')
      act(() => { vi.advanceTimersByTime(ESPERA_DEL_ANUNCIO_MS) })
      expect(zona().textContent).toBe('Llegaron 3 de 10 preguntas.')
      // Ya no se genera: «N preguntas».
      rerender(<RevisarCuestionario {...props({ estado: 'listo', preguntas: tres })} />)
      expect(zona().textContent).toBe('3 preguntas')
    } finally {
      vi.useRealTimers()
    }
  })

  it('«Listo: guardar» espera mientras se rehace o se agrega', () => {
    const { rerender } = render(<RevisarCuestionario {...props({ rehaciendo: ['q1'] })} />)
    expect((screen.getByRole('button', { name: 'Listo: guardar' }) as HTMLButtonElement).disabled).toBe(true)
    rerender(<RevisarCuestionario {...props({ agregando: true })} />)
    expect((screen.getByRole('button', { name: 'Listo: guardar' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('mientras genera: pide dejar la pantalla abierta, cuenta «(0 de 5)» y dice por qué no se puede guardar', () => {
    render(<RevisarCuestionario {...props({ estado: 'generando', total: 5, preguntas: [] })} />)
    expect(screen.getByText('Dejá esta pantalla abierta unos segundos')).toBeTruthy()
    expect(screen.getByText('Armando tus preguntas… (0 de 5)')).toBeTruthy()
    expect(screen.queryByText(/Podés ir revisando/)).toBeNull()
    expect((screen.getByRole('button', { name: 'Listo: guardar' }) as HTMLButtonElement).disabled).toBe(true)
    expect(document.querySelector('[data-motivo-de-espera]')!.textContent).toBe('Esperá que lleguen las preguntas')
  })

  it('con todo listo no hay motivo de espera ni el pedido de esperar', () => {
    render(<RevisarCuestionario {...props()} />)
    expect(document.querySelector('[data-motivo-de-espera]')).toBeNull()
    expect(screen.queryByText('Dejá esta pantalla abierta unos segundos')).toBeNull()
  })

  it('la tarjeta borrada ofrece Deshacer', () => {
    const p = props({ borrandoIds: ['q2'], onDeshacerBorrar: vi.fn() })
    render(<RevisarCuestionario {...p} />)
    expect(screen.queryByText('Enunciado 2')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(p.onDeshacerBorrar).toHaveBeenCalledWith('q2')
  })

  it('el foco pedido va al título de esa pregunta, o al título de la pantalla', () => {
    const { rerender } = render(<RevisarCuestionario {...props({ foco: null })} />)
    rerender(<RevisarCuestionario {...props({ foco: { id: 'q2', clave: 1 } })} />)
    expect(document.activeElement?.getAttribute('data-titulo-de')).toBe('q2')
    rerender(<RevisarCuestionario {...props({ foco: { id: null, clave: 2 } })} />)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Revisá y aprobá (10)' }))
  })

  it('después de guardar el título dice «Tu tarea está guardada»', () => {
    render(<RevisarCuestionario {...props({ despuesDeGuardar: { onMandar: vi.fn(), onProbar: vi.fn() } })} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Tu tarea está guardada' })).toBeTruthy()
  })

  it('«Borrar» lleva el token de acción destructiva (flojo) y el cuerpo de la pregunta un ancho de lectura', () => {
    const { container } = render(<RevisarCuestionario {...props()} />)
    expect(screen.getByRole('button', { name: 'Quitar la pregunta 1' }).className).toContain('text-flojo')
    expect(container.querySelector('.max-w-prose')).toBeTruthy()
  })
})

describe('RevisarCuestionario — al guardar (AS8)', () => {
  it('lleva el scroll al título, lo anuncia y pone «Guardado. ¿Qué querés hacer ahora?» sobre los botones', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    const { rerender } = render(<RevisarCuestionario {...props()} />)
    expect(scroll).not.toHaveBeenCalled()
    rerender(<RevisarCuestionario {...props({ despuesDeGuardar: { onMandar: vi.fn(), onProbar: vi.fn() } })} />)
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Guardado. ¿Qué querés hacer ahora?')).toBeTruthy()
    // BD12: el título y la zona viva (sólo para lector de pantalla); ninguna tercera línea igual.
    expect(screen.getAllByText('Tu tarea está guardada')).toHaveLength(2)
    expect(screen.queryByText('Tarea guardada')).toBeNull()
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe('Tu tarea está guardada')
    expect(screen.getByRole('button', { name: /Probarlo yo/ }).getAttribute('aria-describedby')).toBe('detalle-probar')
    expect(document.getElementById('detalle-probar')?.textContent).toBe('Resolvelo como si fueras el alumno')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Mandar la tarea' }))
  })
})

describe('RevisarCuestionario — «sin verificar» (AS0b)', () => {
  it('solo la pregunta marcada lleva el aviso, y después de guardar ya no se ve', async () => {
    const { REVISAR_CUESTIONARIO } = await import('@/lib/textos')
    const preguntas = [1, 2, 3].map((n) => ({ id: `q${n}`, indice: n, pregunta: pregunta(n), ...(n === 2 ? { sinVerificar: true } : {}) }))
    const { rerender } = render(<RevisarCuestionario {...props({ preguntas })} />)
    expect(screen.getAllByText(REVISAR_CUESTIONARIO.sinVerificarInsignia)).toHaveLength(1)
    const tarjeta = screen.getByText(REVISAR_CUESTIONARIO.sinVerificarInsignia).closest('li')
    expect(tarjeta?.getAttribute('data-pregunta-id')).toBe('q2')
    rerender(<RevisarCuestionario {...props({ preguntas, despuesDeGuardar: { onMandar: vi.fn(), onProbar: vi.fn() } })} />)
    expect(screen.queryByText(REVISAR_CUESTIONARIO.sinVerificarInsignia)).toBeNull()
  })
})

describe('RevisarCuestionario · la IA no responde (BA3)', () => {
  const sin = (extra: Partial<RevisarCuestionarioProps> = {}) => props({ estado: 'error', preguntas: [], onReintentar: vi.fn(), ...extra })

  it('con la IA caída, sin preguntas: el aviso dice qué pasa y ofrece el banco', () => {
    render(<RevisarCuestionario {...sin({ iaNoDisponible: true })} />)
    const aviso = screen.getByRole('alert')
    expect(aviso.textContent).toContain('La IA no responde ahora')
    expect(aviso.textContent).toContain('Mientras tanto, podés armar la tarea con tu banco.')
    expect(screen.getByRole('link', { name: 'Ir a mi banco' }).getAttribute('href')).toBe('/teacher/banco')
  })

  it('sin el aviso de IA caída, no hay link al banco', () => {
    render(<RevisarCuestionario {...sin()} />)
    expect(screen.queryByRole('link', { name: 'Ir a mi banco' })).toBeNull()
  })
})

describe('BM2f · el nombre de la tarea', () => {
  it('con `nombreDeLaTarea` hay un campo «Nombre de la tarea (opcional)» con el sugerido de placeholder', () => {
    const onCambiar = vi.fn()
    render(<RevisarCuestionario {...props({ nombreDeLaTarea: { valor: '', sugerido: 'Lengua · verdadero o falso · 10/12', onCambiar } })} />)
    const campo = screen.getByLabelText('Nombre de la tarea (opcional)') as HTMLInputElement
    expect(campo.placeholder).toBe('Lengua · verdadero o falso · 10/12')
    fireEvent.change(campo, { target: { value: 'Repaso del viernes' } })
    expect(onCambiar).toHaveBeenCalledWith('Repaso del viernes')
  })

  it('sin la prop, o ya guardado, no hay campo', () => {
    const { rerender } = render(<RevisarCuestionario {...props()} />)
    expect(screen.queryByLabelText('Nombre de la tarea (opcional)')).toBeNull()
    rerender(<RevisarCuestionario {...props({ nombreDeLaTarea: { valor: '', sugerido: 's', onCambiar: vi.fn() }, despuesDeGuardar: { onMandar: vi.fn(), onProbar: vi.fn() } })} />)
    expect(screen.queryByLabelText('Nombre de la tarea (opcional)')).toBeNull()
  })
})

describe('RevisarCuestionario · LS118 · los avisos se anuncian en una región que ya estaba', () => {
  it('la región viva existe antes del aviso y el texto entra en el mismo nodo', () => {
    const { rerender } = render(<RevisarCuestionario {...props()} />)
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    rerender(<RevisarCuestionario {...props({ avisos: ['Una pregunta repetida se sacó.'] })} />)
    expect(document.querySelector('[data-anuncio]')).toBe(region)
    expect(region.textContent).toBe('Una pregunta repetida se sacó.')
  })

  describe('CM4 · avisos de clave en la revisión en vivo', () => {
    const larga = (n: number): Question =>
      ({ id: `q${n}`, type: 'multiple_choice', question: `Enunciado ${n}`, options: ['a'.repeat(48), 'b'.repeat(12), 'c'.repeat(12), 'd'.repeat(12)], correctAnswer: 0, explanation: 'x', topic: 't', topicName: 'Tema' }) as Question
    const conLarga = () => props({ total: 2, preguntas: [{ id: 'q1', indice: 1, pregunta: pregunta(1) }, { id: 'q2', indice: 2, pregunta: larga(2) }] })

    it('el aviso sale solo en la pregunta que cumple la regla, y Guardar sigue habilitado', () => {
      render(<RevisarCuestionario {...conLarga()} />)
      const avisos = document.querySelectorAll('[data-aviso-de-clave]')
      expect(avisos).toHaveLength(1)
      expect(avisos[0].closest('li')?.getAttribute('data-pregunta-id')).toBe('q2')
      expect((screen.getByRole('button', { name: 'Listo: guardar' }) as HTMLButtonElement).disabled).toBe(false)
    })

    it('«Editar» del aviso abre el editor de esa pregunta y el aviso sigue a la vista sin su botón, con el foco en el editor', () => {
      render(<RevisarCuestionario {...conLarga()} />)
      const aviso = document.querySelector('[data-aviso-de-clave]') as HTMLElement
      fireEvent.click(within(aviso).getByRole('button', { name: /Editar las opciones: pregunta 2/ }))
      expect(screen.getByRole('button', { name: 'Aplicar cambios' })).toBeTruthy()
      const enEdicion = document.querySelector('[data-aviso-de-clave]') as HTMLElement
      expect(enEdicion).not.toBeNull()
      expect(within(enEdicion).queryByRole('button')).toBeNull()
      expect(document.querySelector('[data-editor-de="q2"]')!.contains(document.activeElement)).toBe(true)
    })

    it('al llegar la edición con largos parecidos, desaparece sin recargar', () => {
      const p = conLarga()
      const { rerender } = render(<RevisarCuestionario {...p} />)
      const parecida = { ...larga(2), options: ['a'.repeat(14), 'b'.repeat(12), 'c'.repeat(12), 'd'.repeat(12)] } as Question
      rerender(<RevisarCuestionario {...p} preguntas={[p.preguntas[0], { ...p.preguntas[1], pregunta: parecida }]} />)
      expect(document.querySelector('[data-aviso-de-clave]')).toBeNull()
    })

    it('guardado no se ve', () => {
      render(<RevisarCuestionario {...conLarga()} despuesDeGuardar={{ onMandar: vi.fn(), onProbar: vi.fn() }} />)
      expect(document.querySelector('[data-aviso-de-clave]')).toBeNull()
    })
  })
})
