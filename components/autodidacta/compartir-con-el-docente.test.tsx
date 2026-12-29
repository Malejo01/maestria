// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { CURSOS_INSTITUTO } from '@/lib/textos'
import { CompartirConElDocente, LUGAR_DE_LA_TARJETA_DEL_CURSO } from './compartir-con-el-docente'

const enCurso = (compartir = false) => ({ data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente' }, compartir } })

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => {
    if (init?.method === 'PUT') return { data: { compartir: JSON.parse(init.body as string).compartir } }
    if (init?.method === 'DELETE') return { data: { ok: true } }
    return enCurso(false)
  })
})
afterEach(cleanup)

describe('CompartirConElDocente (BZ2)', () => {
  it('fuera de un curso, o con los cursos apagados (404), no dibuja nada', async () => {
    pedirJson.mockResolvedValue({ data: { curso: null } })
    const { container } = render(<CompartirConElDocente materiaId={70} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    await vaciarPromesas()
    expect(screen.queryByRole('heading')).toBeNull()
    pedirJson.mockResolvedValue({ error: 'x', noEncontrado: true })
    cleanup()
    render(<CompartirConElDocente materiaId={70} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(2))
    await vaciarPromesas()
    expect(screen.queryByRole('heading')).toBeNull()
    expect(container.querySelector('input')).toBeNull()
  })

  it('el texto dice exactamente lo que ve la docente, nombrándola, y la casilla arranca SIN marcar', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    expect(await screen.findByRole('heading', { name: 'Compartir con tu docente: Análisis I' })).toBeTruthy()
    // P2-8: el texto va en dos párrafos, pero junto dice exactamente lo mismo que el versionado.
    const bloque = document.getElementById('curso-70-texto') as HTMLElement
    const parrafos = [...bloque.querySelectorAll('p')]
    expect(parrafos).toHaveLength(2)
    expect(parrafos[0].textContent).toMatch(/^Tu docente Ana Docente \(Análisis I\) va a ver tu nombre/)
    expect(parrafos[1].textContent).toMatch(/^No ve tus respuestas, tus preguntas ni tus notas\. La coordinación del instituto no ve nada\.$/)
    expect(parrafos[1].className).toContain('nota')
    expect(parrafos.map((p) => p.textContent).join(' ')).toBe(CURSOS_INSTITUTO.consentimiento.texto('Ana Docente', 'Análisis I'))
    expect(bloque.textContent).toContain('Tu docente Ana Docente (Análisis I) va a ver tu nombre, cuántas prácticas hiciste, si practicaste esta semana, hace una o dos semanas o hace más, y en qué temas vas bien, regular o flojo.')
    const casilla = screen.getByRole('checkbox', { name: 'Compartir mi avance con mi docente' }) as HTMLInputElement
    expect(casilla.checked).toBe(false)
    expect(pedirJson.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')).toBe(false)
    expect(screen.getByRole('button', { name: 'Salir del curso' })).toBeTruthy()
    // sin compartir, no hay nada que dejar de compartir
    expect(screen.queryByRole('button', { name: 'Dejar de compartir' })).toBeNull()
  })

  it('un curso sin docente (cuenta borrada): no hay casilla ni texto de lo que ve; se puede salir', async () => {
    pedirJson.mockResolvedValue({ data: { curso: { nombre: 'Análisis I', docente: 'tu docente', activo: false }, compartir: false } })
    render(<CompartirConElDocente materiaId={70} />)
    expect(await screen.findByText(/ya no tiene docente/)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByRole('button', { name: 'Salir del curso' })).toBeTruthy()
  })

  it('no se vende como anónimo', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    await screen.findByRole('heading')
    expect(document.body.textContent).not.toMatch(/anónim/i)
  })

  it('marcar la casilla guarda hacia /curso (no hacia /compartir) y lo anuncia; «Dejar de compartir» lo retira', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    await userEvent.click(await screen.findByRole('checkbox'))
    expect(await screen.findByText('Listo: tu docente ve lo que dice arriba.')).toBeTruthy()
    const put = pedirJson.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === 'PUT')!
    expect(put[0]).toBe('/api/autodidacta/70/curso')
    expect(JSON.parse((put[1] as RequestInit).body as string)).toEqual({ compartir: true, version: 'curso-2026-12-v1' })
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Dejar de compartir' }))
    expect(await screen.findByText(/dejaste de compartir/)).toBeTruthy()
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect(screen.queryByRole('button', { name: 'Dejar de compartir' })).toBeNull()
  })

  it('si ya compartía, arranca marcada', async () => {
    pedirJson.mockResolvedValue(enCurso(true))
    render(<CompartirConElDocente materiaId={70} />)
    expect(((await screen.findByRole('checkbox')) as HTMLInputElement).checked).toBe(true)
  })

  it('«Salir del curso» pide confirmar, dice qué pasa con los resultados y suelta la materia', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Salir del curso' }))
    expect(await screen.findByText('¿Salir del curso «Análisis I»?')).toBeTruthy()
    expect(screen.getByText(/Tus resultados siguen siendo tuyos/)).toBeTruthy()
    expect(pedirJson.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === 'DELETE')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Sí, salir del curso' }))
    expect(await screen.findByText('Saliste del curso. Tus resultados siguen en tu materia, y podés volver a sumarte con el link.')).toBeTruthy()
    // P1-5: una tarjeta propia, con el camino de vuelta
    expect((screen.getByRole('link', { name: 'Volver a mis materias' }) as HTMLAnchorElement).getAttribute('href')).toBe('/autodidacta')
    const del = pedirJson.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === 'DELETE')!
    expect(del[0]).toBe('/api/autodidacta/70/curso')
    expect(screen.queryByRole('heading', { name: /Compartir con tu docente/ })).toBeNull()
  })

  it('BZ5: la alumna recién sumada (sin haber decidido nunca) ve el aviso con el ancla y la tarjeta justo debajo', async () => {
    pedirJson.mockResolvedValue({ data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente' }, compartir: false, respondio: false } })
    const { container } = render(<div><div id={LUGAR_DE_LA_TARJETA_DEL_CURSO} /><CompartirConElDocente materiaId={70} /></div>)
    expect(await screen.findByText('Te sumaste a «Análisis I».')).toBeTruthy()
    expect(screen.getByText('Todavía no compartís nada.')).toBeTruthy()
    // CH8a: el ancla baja hasta la casilla (con scroll-mt para la cabecera), no a la tarjeta
    const ancla = (screen.getByRole('link', { name: 'Ver la casilla' }) as HTMLAnchorElement).getAttribute('href')!
    expect(ancla).toBe('#compartir-con-docente-casilla')
    const destinoAncla = document.querySelector(ancla) as HTMLElement
    expect(destinoAncla.querySelector('input[type="checkbox"]')).toBeTruthy()
    expect(destinoAncla.className).toContain('scroll-mt-')
    // sin «Para empezar» en la página, no hay enlace al diagnóstico
    expect(screen.queryByRole('link', { name: 'Ir al diagnóstico' })).toBeNull()
    const raiz = container.querySelector('[data-compartir-con-el-docente]') as HTMLElement
    expect(raiz.querySelector('#compartir-con-docente')).toBeTruthy()
    expect(container.querySelector(`#${LUGAR_DE_LA_TARJETA_DEL_CURSO}`)?.children).toHaveLength(0)
  })

  it('BZ5: quien ya decidió no ve el aviso, y la tarjeta queda en el lugar de siempre de la página', async () => {
    pedirJson.mockResolvedValue({ data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente' }, compartir: true, respondio: true } })
    const { container } = render(<div><CompartirConElDocente materiaId={70} /><div id={LUGAR_DE_LA_TARJETA_DEL_CURSO} /></div>)
    await screen.findByRole('heading', { name: /Compartir con tu docente/ })
    expect(screen.queryByText(/Te sumaste a/)).toBeNull()
    expect(container.querySelector(`#${LUGAR_DE_LA_TARJETA_DEL_CURSO} #compartir-con-docente`)).toBeTruthy()
  })

  it('BZ5: marcar la casilla de quien recién se sumó no mueve la tarjeta', async () => {
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { data: { compartir: true } } : { data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente' }, compartir: false, respondio: false } }))
    render(<CompartirConElDocente materiaId={70} />)
    await userEvent.click(await screen.findByRole('checkbox'))
    expect(await screen.findByText('Listo: tu docente ve lo que dice arriba.')).toBeTruthy()
    expect(screen.getByText('Te sumaste a «Análisis I».')).toBeTruthy()
  })

  it('si falla al guardar, lo dice y no cambia lo marcado', async () => {
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { error: 'x' } : enCurso(false)))
    render(<CompartirConElDocente materiaId={70} />)
    await userEvent.click(await screen.findByRole('checkbox'))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar')
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
  })

  describe('CG5 · «Ver cómo te ve tu docente»', () => {
    const FILA = {
      materiaId: 70,
      nombre: 'Ana Alumna',
      practicas: 3,
      tramo: 'esta_semana',
      bien: 1,
      regular: 0,
      flojos: 1,
      temas: [
        { tema: 'Límites', nivel: 'flojo', unidad: 'Unidad 1: Cálculo', unidadOrden: 1 },
        { tema: 'Reglas', nivel: 'bien', unidad: 'Unidad 2: Derivadas', unidadOrden: 2 },
      ],
    }
    const conFila = (compartir: boolean, fila: unknown = FILA) => ({ data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir, respondio: true, comoTeVe: fila } })

    it('sin compartir: la fila está a la vista (sin details), con nombre accesible, ANTES de la casilla, que sigue sin marcar', async () => {
      pedirJson.mockResolvedValue(conFila(false))
      const { container } = render(<CompartirConElDocente materiaId={70} />)
      expect(await screen.findByRole('group', { name: 'Así te ve tu docente' })).toBeTruthy()
      expect(screen.getByText('Si marcás la casilla, tu docente va a ver esto. Ahora no ve nada.')).toBeTruthy()
      expect(container.querySelector('details[data-como-te-ve]')).toBeNull()
      expect(screen.queryByText('Ver cómo te ve tu docente')).toBeNull()
      const fila = container.querySelector('[data-fila-como-te-ve]') as HTMLElement
      expect(screen.getByRole('group', { name: 'Así te ve tu docente' })).toBe(fila)
      const casilla = screen.getByRole('checkbox', { name: 'Compartir mi avance con mi docente' }) as HTMLInputElement
      expect(fila.compareDocumentPosition(casilla) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(casilla.checked).toBe(false)
      expect(fila.textContent).toContain('Ana Alumna')
      expect(fila.textContent).toContain('3 prácticas · Esta semana')
      expect(fila.textContent).toContain('1 bien')
      expect(fila.textContent).toContain('0 regular')
      expect(fila.textContent).toContain('1 flojo')
      expect(fila.textContent).toContain('Unidad 1: Cálculo')
      expect(fila.textContent).toContain('Unidad 2: Derivadas')
      expect(fila.textContent).toContain('Límites')
    })

    it('la recién sumada la ve sin abrir nada, debajo del aviso «Te sumaste…»', async () => {
      pedirJson.mockResolvedValue({ data: { ...conFila(false).data, respondio: false } })
      const { container } = render(<CompartirConElDocente materiaId={70} />)
      expect(await screen.findByText('Te sumaste a «Análisis I».')).toBeTruthy()
      expect(container.querySelector('details[data-como-te-ve]')).toBeNull()
      const fila = container.querySelector('#compartir-con-docente [data-fila-como-te-ve]') as HTMLElement
      expect(fila.textContent).toContain('Ana Alumna')
    })

    it('compartiendo: un details cerrado con la misma fila', async () => {
      pedirJson.mockResolvedValue(conFila(true))
      const { container } = render(<CompartirConElDocente materiaId={70} />)
      const resumen = await screen.findByText('Ver cómo te ve tu docente')
      expect(resumen.tagName).toBe('SUMMARY')
      const d = container.querySelector('details[data-como-te-ve]') as HTMLDetailsElement
      expect(d.open).toBe(false)
      expect(container.querySelectorAll('[data-fila-como-te-ve]')).toHaveLength(1)
      expect(screen.queryByRole('group', { name: 'Así te ve tu docente' })).toBeNull()
    })

    it('compartiendo: dice que eso es lo que ve ahora, con su nombre', async () => {
      pedirJson.mockResolvedValue(conFila(true))
      render(<CompartirConElDocente materiaId={70} />)
      await screen.findByText('Ver cómo te ve tu docente')
      expect(screen.getByText('Esto es lo que tu docente ve de vos ahora, con tu nombre.')).toBeTruthy()
      expect(screen.queryByText(/Ahora no ve nada/)).toBeNull()
    })

    it('C342: con 0 prácticas y temas con nivel muestra los chips y los temas, no «Todavía no practicó»', async () => {
      pedirJson.mockResolvedValue(conFila(false, { ...FILA, practicas: 0, tramo: 'sin_actividad' }))
      const { container } = render(<CompartirConElDocente materiaId={70} />)
      await screen.findByText('Así te ve tu docente')
      const fila = container.querySelector('[data-fila-como-te-ve]') as HTMLElement
      expect(fila.textContent).toContain('0 prácticas · Sin actividad')
      expect(fila.textContent).not.toContain('Todavía no practicó')
      expect(fila.querySelector('[data-chips]')).toBeTruthy()
      expect(fila.textContent).toContain('Límites')
    })

    it('sin prácticas ni temas: «0 prácticas · Sin actividad» y «Todavía no practicó»', async () => {
      pedirJson.mockResolvedValue(conFila(false, { ...FILA, practicas: 0, tramo: 'sin_actividad', bien: 0, flojos: 0, temas: [] }))
      render(<CompartirConElDocente materiaId={70} />)
      await screen.findByText('Así te ve tu docente')
      expect(screen.getByText('0 prácticas · Sin actividad')).toBeTruthy()
      expect(screen.getByText('Todavía no practicó')).toBeTruthy()
    })

    it('la misma fila que el seguimiento: lo cambia solo el estado de compartir, no los datos', async () => {
      pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { data: { compartir: true } } : conFila(false)))
      const { container } = render(<CompartirConElDocente materiaId={70} />)
      await screen.findByText('Así te ve tu docente')
      const antes = container.querySelector('[data-fila-como-te-ve]')!.textContent
      await userEvent.click(screen.getByRole('checkbox'))
      await screen.findByText('Listo: tu docente ve esto, con tu nombre.')
      expect(container.querySelector('[data-fila-como-te-ve]')!.textContent).toBe(antes)
    })

    it('CH8a: marcar la casilla no cambia lo abierto en el mismo montaje: la fila sigue a la vista, sin details, y «Listo» apunta a ella', async () => {
      pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'PUT' ? { data: { compartir: init.body && JSON.parse(init.body as string).compartir } } : conFila(false)))
      const { container } = render(<CompartirConElDocente materiaId={70} />)
      await screen.findByRole('group', { name: 'Así te ve tu docente' })
      const casilla = screen.getByRole('checkbox') as HTMLInputElement
      const fila = container.querySelector('[data-fila-como-te-ve]')!
      await userEvent.click(casilla)
      expect(await screen.findByText('Listo: tu docente ve esto, con tu nombre.')).toBeTruthy()
      expect(casilla.checked).toBe(true)
      expect(container.querySelector('[data-fila-como-te-ve]')).toBe(fila) // el mismo nodo: no se remontó
      expect(container.querySelector('details[data-como-te-ve]')).toBeNull()
      expect(screen.queryByText('Ver cómo te ve tu docente')).toBeNull()
      // cambia solo el texto
      expect(screen.getByText('Esto es lo que tu docente ve de vos ahora, con tu nombre.')).toBeTruthy()
      expect(screen.queryByText(/Ahora no ve nada/)).toBeNull()
      // dejar de compartir tampoco lo mueve
      await userEvent.click(screen.getByRole('button', { name: 'Dejar de compartir' }))
      await screen.findByText(/dejaste de compartir/)
      expect(container.querySelector('details[data-como-te-ve]')).toBeNull()
      expect(screen.getByText('Si marcás la casilla, tu docente va a ver esto. Ahora no ve nada.')).toBeTruthy()
    })

    it('CH8a: «Ir al diagnóstico» baja a «Para empezar» solo si la página lo dibuja', async () => {
      pedirJson.mockResolvedValue({ data: { ...conFila(false).data, respondio: false } })
      render(<div><h2 id="para-empezar">Para empezar</h2><CompartirConElDocente materiaId={70} /></div>)
      const link = (await screen.findByRole('link', { name: 'Ir al diagnóstico' })) as HTMLAnchorElement
      expect(link.getAttribute('href')).toBe('#para-empezar')
    })

    it('L10-3: «Ver la casilla» baja a la casilla con el foco, sin entrada en el historial', async () => {
      pedirJson.mockResolvedValue({ data: { ...conFila(false).data, respondio: false } })
      render(<CompartirConElDocente materiaId={70} />)
      await screen.findByRole('link', { name: 'Ver la casilla' })
      history.replaceState(null, '', location.pathname)
      const push = vi.spyOn(history, 'pushState')
      const destino = document.getElementById('compartir-con-docente-casilla') as HTMLElement
      destino.scrollIntoView = vi.fn()
      await userEvent.click(screen.getByRole('link', { name: 'Ver la casilla' }))
      await new Promise((r) => setTimeout(r, 0))
      expect(push).not.toHaveBeenCalled()
      expect(location.hash).toBe('')
      expect(document.activeElement).toBe(destino)
      expect(destino.scrollIntoView).toHaveBeenCalled()
      expect(screen.getByRole('link', { name: 'Ver la casilla' }).getAttribute('href')).toBe('#compartir-con-docente-casilla')
      push.mockRestore()
    })

    it('L10-3: «Ir al diagnóstico» baja a «Para empezar» con el foco, sin entrada en el historial', async () => {
      pedirJson.mockResolvedValue({ data: { ...conFila(false).data, respondio: false } })
      render(<div><h2 id="para-empezar">Para empezar</h2><CompartirConElDocente materiaId={70} /></div>)
      await screen.findByRole('link', { name: 'Ir al diagnóstico' })
      history.replaceState(null, '', location.pathname)
      const push = vi.spyOn(history, 'pushState')
      const destino = document.getElementById('para-empezar') as HTMLElement
      destino.scrollIntoView = vi.fn()
      await userEvent.click(screen.getByRole('link', { name: 'Ir al diagnóstico' }))
      await new Promise((r) => setTimeout(r, 0))
      expect(push).not.toHaveBeenCalled()
      expect(location.hash).toBe('')
      expect(document.activeElement).toBe(destino)
      expect(destino.scrollIntoView).toHaveBeenCalled()
      expect(screen.getByRole('link', { name: 'Ir al diagnóstico' }).getAttribute('href')).toBe('#para-empezar')
      push.mockRestore()
    })

    it('CH8a: quien ya compartía llega con la fila plegada', async () => {
      pedirJson.mockResolvedValue(conFila(true))
      const { container } = render(<CompartirConElDocente materiaId={70} />)
      await screen.findByText('Ver cómo te ve tu docente')
      expect(container.querySelector('[data-como-te-ve-abierto]')).toBeNull()
    })

    it('sin fila (ruta sin comoTeVe) o con el curso sin docente: no hay desplegable', async () => {
      pedirJson.mockResolvedValue({ data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: false, respondio: true } })
      render(<CompartirConElDocente materiaId={70} />)
      await screen.findByRole('heading', { name: /Compartir con tu docente/ })
      expect(screen.queryByText('Ver cómo te ve tu docente')).toBeNull()
      cleanup()
      pedirJson.mockResolvedValue({ data: { curso: { nombre: 'Análisis I', docente: 'tu docente', activo: false }, compartir: false, comoTeVe: FILA } })
      render(<CompartirConElDocente materiaId={70} />)
      await screen.findByText(/ya no tiene docente/)
      expect(screen.queryByText('Ver cómo te ve tu docente')).toBeNull()
    })

    it('no cuenta a otros ni la fecha, y no se vende como anónimo; el texto del consentimiento no cambia', async () => {
      pedirJson.mockResolvedValue(conFila(true))
      render(<CompartirConElDocente materiaId={70} />)
      await screen.findByText('Ver cómo te ve tu docente')
      const texto = document.body.textContent ?? ''
      expect(texto).not.toMatch(/anónim/i)
      expect(texto).not.toMatch(/\d+ comparten|compart[ei]n con/i)
      expect(texto).not.toMatch(/\d{1,2}\/\d{1,2}\/\d{2,4}/)
      expect(CURSOS_INSTITUTO.consentimiento.texto('D', 'C')).toBe('Tu docente D (C) va a ver tu nombre, cuántas prácticas hiciste, si practicaste esta semana, hace una o dos semanas o hace más, y en qué temas vas bien, regular o flojo. No ve tus respuestas, tus preguntas ni tus notas. La coordinación del instituto no ve nada.')
    })

    it('el resumen mide 44 px (min-h-11) y es el nombre accesible visible', async () => {
      pedirJson.mockResolvedValue(conFila(true))
      render(<CompartirConElDocente materiaId={70} />)
      const resumen = await screen.findByText('Ver cómo te ve tu docente')
      expect(resumen.className).toContain('min-h-11')
    })
  })
})

describe('E11 · la frase sobre la coordinación', () => {
  const leida = (coordina?: true) => ({ data: { curso: { nombre: 'Análisis I', docente: 'Ana Docente', ...(coordina ? { coordina } : {}) }, compartir: false } })
  it('docente: el texto de siempre', async () => {
    pedirJson.mockResolvedValue(leida())
    const { container } = render(<CompartirConElDocente materiaId={91} />)
    await waitFor(() => expect(container.textContent).toContain('La coordinación del instituto no ve nada.'))
    expect(container.textContent).not.toContain('además coordina')
  })
  it('la docente coordina: la variante, y no dice que la coordinación no ve nada', async () => {
    pedirJson.mockResolvedValue(leida(true))
    const { container } = render(<CompartirConElDocente materiaId={92} />)
    await waitFor(() => expect(container.textContent).toContain('Tu docente además coordina el instituto: fuera de tu docente, nadie del instituto ve esto.'))
    expect(container.textContent).not.toContain('La coordinación del instituto no ve nada')
  })
})
