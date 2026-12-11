// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CurriculumSelector } from './curriculum-selector'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

/** Una API del currículum por ruta; lo que devuelve cada una se cambia por test. */
function simular(rutas: Record<string, (url: string) => Response | Promise<Response>>) {
  const llamadas: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      llamadas.push(url)
      const ruta = Object.keys(rutas).find((r) => url.startsWith(r))
      return ruta ? rutas[ruta](url) : json({})
    }),
  )
  return llamadas
}
const montar = (props: Partial<React.ComponentProps<typeof CurriculumSelector>> = {}) => render(<CurriculumSelector onStartQuiz={vi.fn()} {...props} />)
const elegirNivel = (nombre: RegExp) => fireEvent.click(screen.getByRole('button', { name: nombre }))
const HAY_ERROR = /Reintentar/

describe('LS131 · CurriculumSelector: las cuatro lecturas de la cascada', () => {
  it('años: éxito lista los años; la carrera no viaja', async () => {
    const llamadas = simular({ '/api/curriculum/grades': () => json({ grades: ['1er Año', '2do Año'] }) })
    montar()
    elegirNivel(/Secundario/)
    expect(await screen.findByRole('button', { name: /1er Año/ })).toBeTruthy()
    expect(llamadas[0]).toBe('/api/curriculum/grades?nivel=Secundario')
  })

  it('años: un error se ve como error con «Reintentar», no como «no hay contenidos»', async () => {
    simular({ '/api/curriculum/grades': () => json({ error: 'Se cayó' }, 500) })
    montar()
    elegirNivel(/Secundario/)
    expect(await screen.findByRole('button', { name: HAY_ERROR })).toBeTruthy()
    expect(screen.queryByText(/No hay contenidos cargados/)).toBeNull()
  })

  it('materias: éxito, error y reintento (precargado: arranca en la materia)', async () => {
    let falla = true
    const llamadas = simular({ '/api/curriculum/subjects': () => (falla ? json({ error: 'Se cayó' }, 500) : json({ subjects: ['Matemática'] })) })
    montar({ initialNivel: 'Secundario', initialGrado: '2do Año' })
    const reintentar = await screen.findByRole('button', { name: HAY_ERROR })
    falla = false
    fireEvent.click(reintentar)
    expect(await screen.findByRole('button', { name: /Matemática/ })).toBeTruthy()
    expect(llamadas[0]).toBe('/api/curriculum/subjects?nivel=Secundario&grado=2do%20A%C3%B1o')
    expect(llamadas).toHaveLength(2)
  })

  it('temas: éxito (ejes) y error (CargaFallida) tras elegir la materia', async () => {
    let falla = false
    simular({
      '/api/curriculum/subjects': () => json({ subjects: ['Matemática'] }),
      '/api/curriculum/topics': () => (falla ? json({ error: 'Se cayó' }, 500) : json({ axes: [{ eje: 'Álgebra', temas: ['Ecuaciones'] }] })),
    })
    montar({ initialNivel: 'Secundario', initialGrado: '2do Año' })
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    expect(await screen.findByText('Álgebra')).toBeTruthy()
    // Volver y probar con el error.
    falla = true
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    expect(await screen.findByRole('button', { name: HAY_ERROR })).toBeTruthy()
    expect(screen.queryByText('Álgebra')).toBeNull()
  })

  it('carreras (Superior precargado): éxito lista las carreras; sin lista y con error se puede seguir con el programa propio', async () => {
    simular({ '/api/curriculum/careers': () => json({ careers: ['Tecnicatura en Programación'] }) })
    montar({ initialNivel: 'Superior', initialGrado: '1er Año' })
    expect(await screen.findByRole('button', { name: /Tecnicatura en Programación/ })).toBeTruthy()
    cleanup()
    simular({ '/api/curriculum/careers': () => json({ error: 'Se cayó' }, 500) })
    montar({ initialNivel: 'Superior', initialGrado: '1er Año' })
    // Degrada: sin carreras sigue al formulario del programa propio.
    expect(await screen.findByRole('heading', { name: 'Datos de la carrera' })).toBeTruthy()
  })

  it('temas: marcar un tema y volver a elegir la materia deja la selección vacía (éxito)', async () => {
    simular({
      '/api/curriculum/subjects': () => json({ subjects: ['Matemática'] }),
      '/api/curriculum/topics': () => json({ axes: [{ eje: 'Álgebra', temas: ['Ecuaciones'] }] }),
    })
    montar({ initialNivel: 'Secundario', initialGrado: '2do Año' })
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Ecuaciones/ }))
    expect(screen.getByText('1 tema seleccionado')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    expect(await screen.findByText('Ningún tema seleccionado')).toBeTruthy()
  })

  it('temas: marcar un tema, volver y que la lectura falle; al reintentar la selección sigue vacía', async () => {
    let falla = false
    simular({
      '/api/curriculum/subjects': () => json({ subjects: ['Matemática'] }),
      '/api/curriculum/topics': () => (falla ? json({ error: 'Se cayó' }, 500) : json({ axes: [{ eje: 'Álgebra', temas: ['Ecuaciones'] }] })),
    })
    montar({ initialNivel: 'Secundario', initialGrado: '2do Año' })
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Ecuaciones/ }))
    falla = true
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    const reintentar = await screen.findByRole('button', { name: HAY_ERROR })
    falla = false
    fireEvent.click(reintentar)
    expect(await screen.findByText('Ningún tema seleccionado')).toBeTruthy()
  })

  it('años y materias: un fallo se ve como error y no como lista vacía; al reintentar vuelve la lista', async () => {
    let fallanAnios = true
    let fallanMaterias = true
    simular({
      '/api/curriculum/grades': () => (fallanAnios ? json({ error: 'Se cayó el año' }, 500) : json({ grades: ['4to Año'] })),
      '/api/curriculum/subjects': () => (fallanMaterias ? json({ error: 'Se cayó la materia' }, 500) : json({ subjects: ['Física'] })),
    })
    montar()
    elegirNivel(/Secundario/)
    const reintentarAnios = await screen.findByRole('button', { name: HAY_ERROR })
    expect(screen.getByText('Se cayó el año')).toBeTruthy()
    expect(screen.queryByText(/No hay contenidos cargados/)).toBeNull()
    fallanAnios = false
    fireEvent.click(reintentarAnios)
    fireEvent.click(await screen.findByRole('button', { name: /4to Año/ }))
    // Con las materias fallando: error, no «No hay materias».
    expect(await screen.findByText('Se cayó la materia')).toBeTruthy()
    expect(screen.queryByText(/No hay materias cargadas/)).toBeNull()
    fallanMaterias = false
    fireEvent.click(screen.getByRole('button', { name: HAY_ERROR }))
    expect(await screen.findByRole('button', { name: /Física/ })).toBeTruthy()
  })

  it('carreras: un fallo se registra y no vacía la lista que ya había; sin carreras (lista vacía) no hay error', async () => {
    let falla = false
    simular({
      '/api/curriculum/careers': () => (falla ? json({ error: 'Se cayeron las carreras' }, 500) : json({ careers: ['Tecnicatura A'] })),
      '/api/curriculum/grades': () => json({ error: 'Se cayó el año' }, 500),
    })
    montar({ initialNivel: 'Superior', initialGrado: '1er Año' })
    fireEvent.click(await screen.findByRole('button', { name: /Tecnicatura A/ }))
    // El año falla y, al volver, la pantalla de carreras muestra ESE error registrado.
    expect(await screen.findByText('Se cayó el año')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
    expect(await screen.findByText('Se cayó el año')).toBeTruthy()
    // Reintentar las carreras con un fallo: el error nuevo queda registrado a la vista...
    falla = true
    fireEvent.click(screen.getByRole('button', { name: HAY_ERROR }))
    expect(await screen.findByText('Se cayeron las carreras')).toBeTruthy()
    // ...y no se vació nada: cuando la lectura vuelve, está la lista.
    falla = false
    fireEvent.click(screen.getByRole('button', { name: HAY_ERROR }))
    expect(await screen.findByRole('button', { name: /Tecnicatura A/ })).toBeTruthy()
  })

  it('carreras: una lista vacía sin error salta al programa propio y no registra ningún error', async () => {
    simular({ '/api/curriculum/careers': () => json({ careers: [] }) })
    montar({ initialNivel: 'Superior', initialGrado: '1er Año' })
    expect(await screen.findByRole('heading', { name: 'Datos de la carrera' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: HAY_ERROR })).toBeNull()
  })

  it('handleNivel: la lista de carreras tardía no te saca del nivel que elegiste después', async () => {
    const soltar: Record<string, (r: Response) => void> = {}
    simular({
      '/api/curriculum/careers': () => new Promise<Response>((r) => (soltar.carreras = r)),
      '/api/curriculum/grades': () => json({ grades: ['Nuevo'] }),
    })
    montar()
    elegirNivel(/Superior/)
    await waitFor(() => expect(soltar.carreras).toBeTruthy())
    elegirNivel(/Primario/)
    expect(await screen.findByRole('button', { name: /Nuevo/ })).toBeTruthy()
    await act(async () => {
      soltar.carreras(json({ careers: ['Tecnicatura A'] }))
      await new Promise<void>((r) => setTimeout(r, 0))
    })
    expect(screen.getByRole('button', { name: /Nuevo/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Tecnicatura A/ })).toBeNull()
  })

  describe('LS131b · la respuesta vieja no pisa a la nueva', () => {
    /** Un pedido por año/nivel: se contesta cuando el test lo suelta. */
    function conPedidosSueltos() {
      const soltar: Record<string, (r: Response) => void> = {}
      simular({
        '/api/curriculum/grades': (url) => new Promise<Response>((r) => (soltar[new URL(url, 'http://x').searchParams.get('nivel')!] = r)),
      })
      return soltar
    }
    /** Contesta un pedido y deja que React aplique lo que cambie. */
    const contestar = (soltar: Record<string, (r: Response) => void>, nivel: string, r: Response) =>
      act(async () => {
        soltar[nivel](r)
        await new Promise<void>((x) => setTimeout(x, 0))
      })
    const pedirOtroNivel = async (soltar: Record<string, unknown>) => {
      elegirNivel(/Secundario/)
      await waitFor(() => expect(soltar.Secundario).toBeTruthy())
      fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
      elegirNivel(/Primario/)
      await waitFor(() => expect(soltar.Primario).toBeTruthy())
    }

    it('dos lecturas seguidas donde la primera llega última: queda la lista de la segunda', async () => {
      const soltar = conPedidosSueltos()
      montar()
      await pedirOtroNivel(soltar)
      await contestar(soltar, 'Primario', json({ grades: ['Nuevo'] }))
      expect(await screen.findByRole('button', { name: /Nuevo/ })).toBeTruthy()
      await contestar(soltar, 'Secundario', json({ grades: ['Viejo'] }))
      expect(screen.getByRole('button', { name: /Nuevo/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Viejo/ })).toBeNull()
    })

    it('una lectura vieja que llega antes que la nueva no muestra su lista ni apaga la carga', async () => {
      const soltar = conPedidosSueltos()
      montar()
      await pedirOtroNivel(soltar)
      await contestar(soltar, 'Secundario', json({ grades: ['Viejo'] }))
      expect(screen.queryByRole('button', { name: /Viejo/ })).toBeNull()
      await contestar(soltar, 'Primario', json({ grades: ['Nuevo'] }))
      expect(await screen.findByRole('button', { name: /Nuevo/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Viejo/ })).toBeNull()
    })

    it('un error viejo no pisa un éxito nuevo', async () => {
      const soltar = conPedidosSueltos()
      montar()
      await pedirOtroNivel(soltar)
      await contestar(soltar, 'Primario', json({ grades: ['Nuevo'] }))
      await screen.findByRole('button', { name: /Nuevo/ })
      await contestar(soltar, 'Secundario', json({ error: 'Se cayó' }, 500))
      expect(screen.getByRole('button', { name: /Nuevo/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: HAY_ERROR })).toBeNull()
    })

    it('mientras la lectura nueva sigue en vuelo, la vieja que llega no apaga la carga ni muestra su error', async () => {
      const soltar = conPedidosSueltos()
      montar()
      await pedirOtroNivel(soltar)
      await contestar(soltar, 'Secundario', json({ error: 'Se cayó' }, 500))
      expect(screen.queryByRole('button', { name: HAY_ERROR })).toBeNull()
      expect(screen.queryByText(/No hay contenidos cargados/)).toBeNull()
      await contestar(soltar, 'Primario', json({ grades: ['Nuevo'] }))
      expect(await screen.findByRole('button', { name: /Nuevo/ })).toBeTruthy()
    })
  })
})

describe('LS175 · «Parámetros del cuestionario»: grupos con nombre y 44 px', () => {
  async function irAParametros() {
    simular({
      '/api/curriculum/subjects': () => json({ subjects: ['Matemática'] }),
      '/api/curriculum/topics': () => json({ axes: [{ eje: 'Álgebra', temas: ['Ecuaciones'] }] }),
    })
    montar({ initialNivel: 'Secundario', initialGrado: '2do Año' })
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Ecuaciones/ }))
    fireEvent.click(screen.getByRole('button', { name: /Configurar cuestionario/ }))
    await screen.findByRole('heading', { name: 'Parámetros del cuestionario' })
  }

  it('los cuatro títulos son la leyenda de un grupo (no un <label> sin control)', async () => {
    await irAParametros()
    for (const nombre of ['Tipo de cuestionario', /Cantidad de preguntas/, 'Dificultad', 'Tipos de pregunta']) {
      expect(screen.getByRole('group', { name: nombre })).toBeTruthy()
    }
    expect(document.querySelectorAll('label')).toHaveLength(0)
  })

  it('cada botón del paso mide al menos 44 px (clase min-h-11) y no quedan tamaños sueltos', async () => {
    await irAParametros()
    const botones = Array.from(document.querySelectorAll('button')).filter((b) => !b.hasAttribute('data-tipo-de-pregunta'))
    expect(botones.length).toBeGreaterThan(8)
    for (const b of botones) expect(b.className, b.textContent ?? '').toMatch(/min-h-11/)
    // Los chips de tipo son de `QuestionTypeSelector` (compartido, tal como lo dejó BO4b): no son de este archivo.
    const copia = document.body.cloneNode(true) as HTMLElement
    copia.querySelectorAll('[data-tipo-de-pregunta]').forEach((n) => n.remove())
    const html = copia.innerHTML
    expect(html).not.toMatch(/\btext-sm\b|\brounded-xl\b|\brounded-2xl\b|\bbg-card\b|\bborder-border\b|\bbg-primary\b/)
  })

  it('el chip de tipo de la alumna sigue como lo dejó BO4b (sin min-h-11 propio)', async () => {
    await irAParametros()
    const chip = document.querySelector('[data-tipo-de-pregunta]') as HTMLElement
    expect(chip.className).not.toMatch(/min-h-11/)
  })
})

describe('LS185 · «Datos de la carrera»: ninguna etiqueta sin control', () => {
  it('el botón de subir el programa se describe con su texto y no queda ningún <label> sin control', async () => {
    simular({ '/api/curriculum/careers': () => json({ error: 'Se cayó' }, 500) })
    montar({ initialNivel: 'Superior', initialGrado: '1er Año' })
    await screen.findByRole('heading', { name: 'Datos de la carrera' })
    const boton = screen.getByRole('button', { name: /Subir|Elegir|programa/i, description: /Programa/i })
    const id = boton.getAttribute('aria-describedby')
    expect(id).toBeTruthy()
    const texto = document.getElementById(id as string)
    expect(texto?.tagName).toBe('P')
    expect(texto?.textContent?.trim().length).toBeGreaterThan(0)
    // Los dos <label> que quedan (carrera y año) apuntan a un campo que existe.
    const labels = Array.from(document.querySelectorAll('label'))
    expect(labels).toHaveLength(2)
    for (const l of labels) expect(document.getElementById(l.getAttribute('for') ?? '')).toBeTruthy()
  })
})

describe('LS198 · los botones de la cascada alinean el texto a la izquierda', () => {
  it('nivel, año y materia: ningún botón queda centrado, ni aunque el nombre corte en dos líneas', async () => {
    simular({
      '/api/curriculum/grades': () => json({ grades: ['1er Año'] }),
      '/api/curriculum/subjects': () => json({ subjects: ['Matemática', 'Espacio Institucional de Tutoría y Espacio de Apoyo'] }),
    })
    montar()
    expect(screen.getByRole('button', { name: /Secundario/ }).className).toContain('text-left')
    elegirNivel(/Secundario/)
    const anio = await screen.findByRole('button', { name: /1er Año/ })
    expect(anio.className).toContain('text-left')
    fireEvent.click(anio)
    const larga = await screen.findByRole('button', { name: /Espacio Institucional/ })
    expect(larga.className).toContain('text-left')
    expect(screen.getByRole('button', { name: /Matemática/ }).className).toContain('text-left')
  })
})
