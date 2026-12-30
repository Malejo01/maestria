// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ImportarAlumnos } from './importar-alumnos'
import { PlanillaDelGrupo } from '@/components/docente/grupo/planilla-del-grupo'
import { MENSAJE_SOLO_PARTICULAR } from '@/lib/planes'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CURSO_POR_LINK, PLANES_GRATIS, IMPORTAR_ALUMNOS, vocabularioDe } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }))

const pedidos: { url: string; init?: RequestInit }[] = []
let lectura: Record<string, unknown>
let respuestaPost: Record<string, unknown> | null = null

beforeEach(() => {
  pedidos.length = 0
  lectura = { existentes: ['Cami Paz'], libres: null, limite: null }
  respuestaPost = null
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    pedidos.push({ url, init })
    const cuerpo = init?.method === 'POST' ? respuestaPost ?? { creados: 2, saltados: [{ nombre: 'Cami Paz', motivo: 'ya_esta' }], limite: null } : lectura
    return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function abrir(props: Partial<Parameters<typeof ImportarAlumnos>[0]> = {}) {
  const alImportar = vi.fn()
  render(<ImportarAlumnos grupoId={4} nombreDelGrupo="Matemática 1" alImportar={alImportar} {...props} />)
  await userEvent.click(screen.getByRole('button', { name: 'Importar una lista' }))
  await screen.findByRole('textbox', { name: /Pegá la lista/ })
  return alImportar
}

describe('ImportarAlumnos', () => {
  it('muestra la vista previa con duplicados y filas vacías, e importa solo los nuevos', async () => {
    const alImportar = await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), {
      target: { value: 'Ana Gómez\n\nGómez, Ana\nCami Paz\nBeto Ruiz\n' },
    })
    await screen.findByRole('table')
    expect(screen.getByText('Se crean 2 alumnos.')).toBeTruthy()
    expect(screen.getByText('1 repetido en la lista.')).toBeTruthy()
    expect(screen.getByText('1 ya está en el grupo.')).toBeTruthy()
    expect(screen.getByText('1 fila vacía descartada.')).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Nombre', 'Qué pasa'])

    await userEvent.click(screen.getByRole('button', { name: 'Importar 2 alumnos' }))
    await screen.findByText('Se crearon 2 alumnos.')
    const post = pedidos.find((p) => p.init?.method === 'POST')!
    expect(post.url).toBe('/api/teacher/grupos/4/importar')
    expect(JSON.parse(String(post.init!.body))).toEqual({ nombres: ['Ana Gómez', 'Beto Ruiz'] })
    expect(alImportar).toHaveBeenCalledWith({ creados: 2 })
  })

  it('avisa antes de importar cuando la lista pasa el cupo', async () => {
    lectura = { existentes: [], libres: 1, limite: { error: 'x', plan: { motivo: 'sin_cupo', estado: 'gratis' } } }
    await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana\nBeto\nCami' } })
    await screen.findByText(/Tu plan tiene lugar para 1 más: entran los primeros 1 de 3/)
    expect(screen.getByRole('button', { name: 'Ver cómo sumar más lugares' })).toBeTruthy()
    expect(screen.getByText('Para sumar los 3 te faltan 2 lugares.')).toBeTruthy()
    expect(screen.getByText('2 no entran por el cupo.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Importar 1 alumno' })).toBeTruthy()
  })

  it('si frena el tope del curso, lo dice con su número y sin el muro del plan', async () => {
    lectura = { existentes: [], libres: 0, limite: null, frena: 'curso', topeCurso: 35 }
    await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana\nBeto' } })
    await screen.findByText('Este curso llegó a 35 alumnos, el máximo del plan Aula.')
    expect(screen.queryByRole('button', { name: 'Ver cómo sumar más lugares' })).toBeNull()
  })

  it('si al importar frena el curso (una carrera), el resultado lo dice con su número', async () => {
    respuestaPost = { creados: 0, saltados: [{ nombre: 'Ana', motivo: 'sin_cupo' }], limite: null, frena: 'curso', topeCurso: 35 }
    await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana' } })
    await userEvent.click(await screen.findByRole('button', { name: 'Importar 1 alumno' }))
    expect((await screen.findByText('Este curso llegó a 35 alumnos, el máximo del plan Aula.')).closest('[data-curso-lleno]')).toBeTruthy()
  })

  it('el botón de archivo está en castellano y abre el selector', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    const alAbrir = vi.fn((e: Event) => e.preventDefault())
    entrada.addEventListener('click', alAbrir)
    await userEvent.click(screen.getByText('Elegir un archivo CSV'))
    expect(alAbrir).toHaveBeenCalled()
    expect(screen.getByLabelText('Elegir un archivo CSV')).toBe(entrada)
  })

  it('el rótulo «O subí un CSV» describe al botón de archivo', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(entrada.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(entrada.getAttribute('aria-describedby')!)?.textContent).toBe('O subí un CSV')
    expect(screen.getByLabelText('Elegir un archivo CSV')).toBe(entrada)
  })

  it('la etiqueta de archivo tiene hover y se apaga mientras se importa', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    const etiqueta = screen.getByText('Elegir un archivo CSV')
    expect(etiqueta.className).toContain('hover:border-texto')
    expect(etiqueta.className).toContain('peer-disabled:opacity-50')
    expect(entrada.disabled).toBe(false)
    // Mientras se importa (el POST no vuelve), el selector queda deshabilitado.
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) =>
      init?.method === 'POST' ? new Promise<Response>(() => {}) : new Response(JSON.stringify(lectura), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana Gómez' } })
    await userEvent.click(await screen.findByRole('button', { name: 'Importar 1 alumno' }))
    await waitFor(() => expect(entrada.disabled).toBe(true))
  })

  it('un archivo de Excel da el texto de «Guardalo como CSV»', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'curso.xlsx')] } })
    await waitFor(() => expect(document.querySelector('[data-aviso-archivo]')?.textContent).toMatch(/Guardalo como CSV desde Excel/))
  })

  it('LS412 · el aviso del archivo queda unido al campo (aria-invalid + aria-describedby, que conserva «Subir») y el foco va a él', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(entrada.getAttribute('aria-invalid')).toBeNull()
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'curso.xlsx')] } })
    await waitFor(() => expect(entrada.getAttribute('aria-invalid')).toBe('true'))
    const aviso = document.querySelector('[data-aviso-archivo]') as HTMLElement
    expect(entrada.getAttribute('aria-describedby')?.split(' ')).toContain(aviso.id)
    expect(entrada.getAttribute('aria-describedby')?.split(' ').length).toBe(2)
    await waitFor(() => expect(document.activeElement).toBe(entrada))
  })

  it('un CSV subido llena la lista', async () => {
    await abrir()
    const entrada = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(entrada, { target: { files: [new File(['nombre,curso\nAna Gómez,4A\nBeto Ruiz,4B'], 'curso.csv')] } })
    await screen.findByText('Se crean 2 alumnos.')
  })

  it('con varios grupos deja elegir a cuál van', async () => {
    await abrir({ otrosGrupos: [{ id: 9, name: 'Matemática 2' }] })
    await userEvent.selectOptions(screen.getByRole('combobox'), '9')
    await waitFor(() => expect(pedidos.some((p) => p.url === '/api/teacher/grupos/9/importar')).toBe(true))
  })
})

describe('ImportarAlumnos · LS118b · la región viva existe antes del resultado', () => {
  it('la región está desde que abre el diálogo, vacía, y «Se crearon…» entra en ese mismo nodo', async () => {
    await abrir()
    const regiones = () => screen.getAllByRole('status').filter((r) => r.className.includes('empty:sr-only'))
    expect(regiones()).toHaveLength(1)
    const region = regiones()[0]
    expect(region.textContent).toBe('')
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana Gómez\nBeto Ruiz\n' } })
    await screen.findByRole('table')
    await userEvent.click(screen.getByRole('button', { name: /^Importar \d+ alumnos?$/ }))
    await screen.findByText('Se crearon 2 alumnos.')
    expect(regiones()[0]).toBe(region)
    expect(region.textContent).toContain('Se crearon 2 alumnos.')
  })
})

describe('EQB20.1 · el 404 de la ruta se dice según la modalidad', () => {
  it.each([
    ['sin', {}, 'Ese grupo no es tuyo o ya está cerrado.'],
    ['curso', { vocabulario: vocabularioDe('curso') }, 'Ese curso no es tuyo o ya está cerrado.'],
    ['particular', { particular: true }, 'Esa materia no es tuya o ya está cerrada.'],
  ])('%s', async (_modo, props, esperado) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: IMPORTAR_ALUMNOS.errores.noEsTuyo }), { status: 404 })))
    await abrir(props)
    expect((await screen.findByRole('alert')).textContent).toBe(esperado)
  })
})

/** EQB20.2 (H1, decisión 23) · El plan Aula no suma alumnos sueltos: entran con el link del curso. */
describe('ImportarAlumnos · el plan no permite alumnos sueltos', () => {
  const bloqueo = { error: MENSAJE_SOLO_PARTICULAR, plan: { motivo: 'solo_particular', estado: 'activo', permiteIndividual: false } }

  const comprobar = () => {
    expect(screen.getByText(IMPORTAR_ALUMNOS.soloConLink)).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByText(/te faltan/)).toBeNull()
    expect(screen.queryByRole('button', { name: IMPORTAR_ALUMNOS.cupo.ver })).toBeNull()
  }

  it('la lectura con solo_particular lo explica, sin ofrecer sumar lugares', async () => {
    lectura = { existentes: [], libres: 0, limite: bloqueo, frena: 'plan' }
    render(<ImportarAlumnos grupoId={4} nombreDelGrupo="3.º A" alImportar={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Importar una lista' }))
    await screen.findByText(IMPORTAR_ALUMNOS.soloConLink)
    comprobar()
  })

  it('el 402 con solo_particular al importar lo explica igual', async () => {
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) =>
      new Response(JSON.stringify(init?.method === 'POST' ? bloqueo : lectura), { status: init?.method === 'POST' ? 402 : 200 }),
    )
    const alImportar = await abrir()
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana' } })
    await userEvent.click(await screen.findByRole('button', { name: 'Importar 1 alumno' }))
    await screen.findByText(IMPORTAR_ALUMNOS.soloConLink)
    comprobar()
    expect(alImportar).not.toHaveBeenCalled()
  })
})

describe('PlanillaDelGrupo · «Importar una lista» según el plan', () => {
  const planilla = (permiteSueltos?: boolean | null) =>
    render(<PlanillaDelGrupo grupoId={4} nombreDelGrupo="3.º A" codigo="ABC234" alumnos={[]} otrosGrupos={[]} alCambiar={() => {}} permiteSueltos={permiteSueltos} />)

  it('sin alumnos sueltos no se ofrece y dice cómo entran', async () => {
    planilla(false)
    expect(screen.queryByRole('button', { name: 'Importar una lista' })).toBeNull()
    expect(screen.getByText(IMPORTAR_ALUMNOS.soloConLink)).toBeTruthy()
    // Sin alumnos, el botón de copiar es el del estado vacío: uno solo.
    expect(await screen.findAllByRole('button', { name: /Copiar/ })).toHaveLength(1)
  })

  it('con alumnos sueltos se ofrece como siempre', () => {
    planilla(true)
    expect(screen.getByRole('button', { name: 'Importar una lista' })).toBeTruthy()
    expect(screen.queryByText(IMPORTAR_ALUMNOS.soloConLink)).toBeNull()
  })

  it('sin saber todavía el plan, no se muestra ni uno ni otro', () => {
    planilla(null)
    expect(screen.queryByRole('button', { name: 'Importar una lista' })).toBeNull()
    expect(screen.queryByText(IMPORTAR_ALUMNOS.soloConLink)).toBeNull()
  })
})

/** EQB21.1 · El 400 y el 500 de la ruta dicen «grupo»: el cliente elige el texto por el `codigo` y la modalidad. */
describe('ImportarAlumnos · errores del servidor según la modalidad', () => {
  const responder = (status: number, codigo: string) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'texto del servidor con grupo', codigo }), { status })))

  it.each([
    ['grupo', {}, 'Ese grupo no es válido.', 'No pudimos leer el grupo. Probá de nuevo.'],
    ['curso', { vocabulario: vocabularioDe('curso') }, 'Ese curso no es válido.', 'No pudimos leer el curso. Probá de nuevo.'],
    ['particular', { particular: true }, 'Esa materia no es válida.', 'No pudimos leer la materia. Probá de nuevo.'],
  ])('al leer, %s', async (_modo, props, invalido, ilegible) => {
    responder(400, 'grupo_invalido')
    await abrir(props)
    expect((await screen.findByRole('alert')).textContent).toBe(invalido)
    cleanup()
    olvidarLecturas()
    responder(500, 'no_se_pudo_leer')
    await abrir(props)
    expect((await screen.findByRole('alert')).textContent).toBe(ilegible)
  })

  it('al importar, un grupo inválido se dice según la modalidad', async () => {
    await abrir({ particular: true })
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana' } })
    await screen.findByRole('table')
    responder(400, 'grupo_invalido')
    await userEvent.click(screen.getByRole('button', { name: 'Importar 1 alumno' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Esa materia no es válida.')
  })
})

/** EQB27.1 · Curso en el plan gratis: la carga por nombre tiene tope, el curso entra por el link. */
describe('ImportarAlumnos · curso en el plan gratis con la lista que no entra', () => {
  const limite = (modalidad: 'curso' | 'particular') => ({ error: 'x', plan: { motivo: 'sin_cupo', estado: 'gratis', tipo: 'particular', modalidad, cupoGratis: 2, alumnosPorCurso: 35, siguiente: null } })
  const curso = { id: 4, name: '3.º A', join_code: 'ABC234', status: 'open', member_count: 0, recibePorLink: true, student_count: 0 }

  const pegar = async (modalidad: 'curso' | 'particular', libres = 2, cursos = [curso]) => {
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      pedidos.push({ url, init })
      const cuerpo = url === '/api/teacher/classrooms' ? { classrooms: cursos } : init?.method === 'POST' ? { creados: 2, saltados: [] } : { existentes: [], libres, limite: limite(modalidad), frena: 'plan' }
      return new Response(JSON.stringify(cuerpo), { status: 200 })
    })
    await abrir({ vocabulario: vocabularioDe(modalidad), particular: modalidad === 'particular' })
    fireEvent.change(screen.getByRole('textbox', { name: /Pegá la lista/ }), { target: { value: 'Ana\nBeto\nCami\nDani' } })
    await screen.findByRole('table')
  }

  it('dice que les pase el link, copia el del curso y deja cargar solo los que entran', async () => {
    const writeText = vi.fn(async () => {})
    await pegar('curso')
    expect(screen.getByText(CURSO_POR_LINK.titulo)).toBeTruthy()
    expect(screen.getByText('Con el plan gratis podés cargar 2 alumnos por nombre. Tu curso entra completo, hasta 35, si les pasás el link: cada uno escribe su nombre.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: IMPORTAR_ALUMNOS.cupo.ver })).toBeNull()
    expect(screen.queryByText(/te faltan|plan Particular/)).toBeNull()

    const copiar = await screen.findByRole('button', { name: CURSO_POR_LINK.copiar })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    fireEvent.click(copiar)
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/aula/ABC234`))

    await userEvent.click(screen.getByRole('button', { name: 'Cargar solo 2 por nombre' }))
    await screen.findByText('Se crearon 2 alumnos.')
    expect(JSON.parse(String(pedidos.find((p) => p.init?.method === 'POST')!.init!.body))).toEqual({ nombres: ['Ana', 'Beto'] })
  })

  it('sin lugar por nombre: queda solo copiar el link', async () => {
    await pegar('curso', 0)
    expect(await screen.findByRole('button', { name: CURSO_POR_LINK.copiar })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Cargar solo|No hay nadie/ })).toBeNull()
  })

  it('EQB27.1b · con más de un curso abierto avisa que el gratis recibe en uno solo, y copia el del destino', async () => {
    await pegar('curso', 2, [{ ...curso, member_count: 3 }, { ...curso, id: 5, name: '3.º B', join_code: 'DEF567', recibePorLink: false }])
    expect(await screen.findByText(CURSO_POR_LINK.unSoloCurso('3.º A'))).toBeTruthy()
    expect(screen.getByRole('button', { name: CURSO_POR_LINK.copiar })).toBeTruthy()
  })

  it.each([
    [0, false],
    [2, true],
  ])('EQB28.2c · destino que no recibe con %i cargados en el curso: el «sí entran» sale de student_count', async (student_count, lodice) => {
    await pegar('curso', 2, [{ ...curso, recibePorLink: false, student_count }, { ...curso, id: 5, name: '3.º B', member_count: 3 }])
    await screen.findByText(/el link recibe alumnos en un solo curso: 3\.º B\./)
    expect(Boolean(screen.queryByText(/Los que cargaste por nombre sí entran/))).toBe(lodice)
  })

  it('EQB27.1b · con un solo curso abierto no lo aclara', async () => {
    await pegar('curso', 2, [curso, { ...curso, id: 5, status: 'closed' }])
    await screen.findByRole('button', { name: CURSO_POR_LINK.copiar })
    expect(screen.queryByText(/recibe por link en un solo curso/)).toBeNull()
  })

  it('EQB28.2 · si el destino no recibe, no copia su link: dice cuál sí y lleva a los planes', async () => {
    await pegar('curso', 2, [{ ...curso, recibePorLink: false }, { ...curso, id: 5, name: '3.º B', join_code: 'DEF567', member_count: 3 }])
    expect(await screen.findByText('Con el plan gratis, el link recibe alumnos en un solo curso: 3.º B. Para sumar este curso, mirá los planes.')).toBeTruthy()
    expect(screen.getByRole('link', { name: PLANES_GRATIS.irAPrecios }).getAttribute('href')).toBe('/precios')
    expect(screen.queryByRole('button', { name: /Copiar el link/ })).toBeNull()
    expect(screen.queryByText(CURSO_POR_LINK.titulo)).toBeNull()
    expect(screen.getByRole('button', { name: 'Cargar solo 2 por nombre' })).toBeTruthy()
  })

  it('particular: como siempre', async () => {
    await pegar('particular')
    expect(screen.getByRole('button', { name: IMPORTAR_ALUMNOS.cupo.ver })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Importar 2 alumnos' })).toBeTruthy()
    expect(screen.queryByText(CURSO_POR_LINK.titulo)).toBeNull()
  })
})

