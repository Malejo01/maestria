// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))

import type React from 'react'
import { EditorDeInstitucion } from './editor-de-institucion'
import { ADMIN_INSTITUCIONES as T, ENLACE_EXTERNO } from '@/lib/textos'

const INST: React.ComponentProps<typeof EditorDeInstitucion>['institucion'] = { id: 4, nombre: 'Instituto Demo', slug: 'instituto-demo', descripcion: '', portalActivo: false, carreras: ['Tecnicatura A', 'Tecnicatura B'], programaIds: [11] }
const PROGRAMAS = [
  { id: 11, clave: 'matematica-i', nombre: 'Matemática I', carrera: 'Tecnicatura A', anio: 1, nivel: 'Superior' as const, estado: 'publicado' as const, enOtro: null },
  { id: 12, clave: '12', nombre: 'Física I', carrera: '', anio: null, nivel: 'Secundario' as const, estado: 'borrador' as const, enOtro: null },
]
const fetchSim = vi.fn()

beforeEach(() => {
  refresh.mockClear()
  fetchSim.mockReset()
  fetchSim.mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))
  vi.stubGlobal('fetch', fetchSim)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = (inst = INST) => render(<EditorDeInstitucion institucion={inst} programas={PROGRAMAS} base="https://staging.ejemplo.test/" />)
const ultimoCuerpo = () => JSON.parse(fetchSim.mock.calls.at(-1)![1].body as string)

describe('EditorDeInstitucion', () => {
  it('lista los programas con casillas y avisa que el borrador no se ve', () => {
    montar()
    expect((screen.getByRole('checkbox', { name: /Matemática I/ }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: /Física I/ }) as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText('No se ve hasta que lo publiques')).toBeTruthy()
  })

  it('CZ3b · cada programa muestra su nivel junto a la carrera', () => {
    montar()
    const niveles = [...document.querySelectorAll('[data-nivel-del-programa]')].map((e) => [e.getAttribute('data-nivel-del-programa'), e.textContent])
    expect(niveles).toEqual([['Superior', 'Tecnicatura A · 1.er año · Superior'], ['Secundario', 'Sin carrera · Sin año · Secundario']])
  })

  it('guarda los programas tildados', async () => {
    montar()
    fireEvent.click(screen.getByRole('checkbox', { name: /Física I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(fetchSim.mock.calls[0][0]).toBe('/api/admin/instituciones/portal/4/programas')
    expect(ultimoCuerpo()).toEqual({ programaIds: [11, 12] })
  })

  it('las carreras se suben, bajan, quitan y agregan; se guardan en ese orden', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Subir Tecnicatura B' }))
    fireEvent.change(screen.getByLabelText('Nueva carrera'), { target: { value: 'Tecnicatura C' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar carrera' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Tecnicatura A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toMatchObject({ slug: 'instituto-demo', carreras: ['Tecnicatura B', 'Tecnicatura C'] })
  })

  it('el primero no sube y el último no baja', () => {
    montar()
    expect((screen.getByRole('button', { name: 'Subir Tecnicatura A' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Bajar Tecnicatura B' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('un slug repetido se muestra en el campo del link', async () => {
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ error: 'Ese link ya lo usa otro instituto. Probá con otro.', campo: 'slug' }), { status: 409 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    const campo = await screen.findByLabelText('Link del instituto')
    await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('true'))
    expect(screen.getByText('Ese link ya lo usa otro instituto. Probá con otro.')).toBeTruthy()
  })

  it('un slug inválido no se manda', () => {
    montar()
    fireEvent.change(screen.getByLabelText('Link del instituto'), { target: { value: 'Mal Link' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(fetchSim).not.toHaveBeenCalled()
  })

  it('prende el portal y el link usa el origen del pedido', async () => {
    montar()
    expect(screen.getByText('https://staging.ejemplo.test/i/instituto-demo')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Prender el portal' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(fetchSim.mock.calls[0][0]).toBe('/api/admin/instituciones/portal/4/llave')
    expect(ultimoCuerpo()).toEqual({ activo: true })
    expect(await screen.findByRole('button', { name: 'Apagar el portal' })).toBeTruthy()
  })

  it('sin link guardado no se puede prender ni copiar', () => {
    montar({ ...INST, slug: null })
    expect((screen.getByRole('button', { name: 'Prender el portal' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Copiar link' })).toBeNull()
  })

  it('copia el link', async () => {
    const escribir = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText: escribir } })
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    await waitFor(() => expect(escribir).toHaveBeenCalledWith('https://staging.ejemplo.test/i/instituto-demo'))
    expect(await screen.findByText('Link copiado.')).toBeTruthy()
  })

  it('BV10: «Portal» va arriba de «Datos» y «Link copiado.» queda junto al botón', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    montar()
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titulos.indexOf(T.llave.titulo)).toBeLessThan(titulos.indexOf(T.datos.titulo))
    const boton = screen.getByRole('button', { name: 'Copiar link' })
    fireEvent.click(boton)
    const aviso = await screen.findByText('Link copiado.')
    expect(boton.parentElement?.contains(aviso)).toBe(true)
  })

  it('apagar el portal pide confirmación y no manda nada hasta confirmar', async () => {
    montar({ ...INST, portalActivo: true })
    fireEvent.click(screen.getByRole('button', { name: 'Apagar el portal' }))
    expect(await screen.findByText(/¿Apagar el portal de «Instituto Demo»\?/)).toBeTruthy()
    expect(fetchSim).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, apagar el portal' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toEqual({ activo: false })
  })

  it('destildar un programa asignado pide confirmación; tildar uno nuevo no', async () => {
    montar()
    fireEvent.click(screen.getByRole('checkbox', { name: /Física I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalledTimes(1))
    fetchSim.mockClear()
    fireEvent.click(screen.getByRole('checkbox', { name: /Matemática I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    expect(await screen.findByText(/Vas a sacar 1 programa/)).toBeTruthy()
    expect(fetchSim).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, guardar' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toEqual({ programaIds: [12] })
  })

  it('un programa de otro instituto lo dice y pide confirmación si se tilda', async () => {
    render(<EditorDeInstitucion institucion={INST} base="https://x.test" programas={[...PROGRAMAS, { id: 13, clave: 'quimica-i', nombre: 'Química I', carrera: '', anio: 2, nivel: 'Superior', estado: 'publicado', enOtro: 'Instituto Otro' }]} />)
    expect(screen.getByText('Está en Instituto Otro; si lo tildás, sale de ahí')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: /Química I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    expect(await screen.findByText(/Vas a pasar 1 programa desde otro instituto/)).toBeTruthy()
    expect(fetchSim).not.toHaveBeenCalled()
  })

  it('cambiar el link con el portal prendido avisa y pide confirmación', async () => {
    montar({ ...INST, portalActivo: true })
    expect(screen.getByText(/el viejo deja de funcionar/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Link del instituto'), { target: { value: 'otro-link' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(await screen.findByText(/El link viejo deja de funcionar/)).toBeTruthy()
    expect(fetchSim).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, cambiar el link' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toMatchObject({ slug: 'otro-link' })
  })

  it('subir una carrera anuncia el lugar y deja el foco en el mismo botón; en el extremo pasa al otro', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Subir Tecnicatura B' }))
    expect(await screen.findByText('Tecnicatura B quedó en el lugar 1')).toBeTruthy()
    // Ahora B es la primera: «Subir» quedó deshabilitado, el foco va a «Bajar».
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bajar Tecnicatura B' })))
  })
})

describe('L19-c · qué ve quien abre el link', () => {
  const resumen = () => screen.getByRole('region', { name: T.resumen.titulo })
  const seccion = (nombre: string) => screen.getByRole('region', { name: nombre })
  const conPortal = (inst = INST, portalGlobal = true) => render(<EditorDeInstitucion institucion={inst} programas={PROGRAMAS} base="https://x.test" portalGlobal={portalGlobal} />)

  it('el resumen va arriba de «Portal»', () => {
    montar()
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titulos.indexOf(T.resumen.titulo)).toBe(0)
    expect(titulos.indexOf(T.llave.titulo)).toBe(1)
  })

  it('con el portal prendido y 0 materias, avisa dentro de una región que ya estaba', () => {
    conPortal({ ...INST, portalActivo: true, programaIds: [] })
    expect(resumen().textContent).toContain('No se ve ninguna materia.')
    const aviso = screen.getByText(T.resumen.sinMaterias)
    expect(resumen().contains(aviso)).toBe(true)
    expect(aviso.closest('[role="status"]')).toBeTruthy()
  })

  it('con 1 materia: «Se ve 1 materia.» y sin aviso', () => {
    conPortal({ ...INST, portalActivo: true })
    expect(resumen().textContent).toContain('Se ve 1 materia.')
    expect(screen.queryByText(T.resumen.sinMaterias)).toBeNull()
    expect(screen.queryByText(T.resumen.apagado)).toBeNull()
  })

  it.each([
    [false, true, 1, 'Se vería 1 materia.'],
    [true, false, 1, 'Se vería 1 materia.'],
    [false, false, 1, 'Se vería 1 materia.'],
    [false, true, 0, 'No se vería ninguna materia.'],
  ])('apagado (instituto %s, global %s) con %i: «%s»', (activo, global, cuantas, texto) => {
    conPortal({ ...INST, portalActivo: activo, programaIds: cuantas ? [11] : [] }, global)
    expect(resumen().textContent).toContain(texto)
    expect(resumen().textContent).not.toMatch(/Se ve 1 materia|No se ve ninguna/)
  })

  it('con la variable global apagada lo dice, y eso gana sobre «sin materias» y sobre la llave del instituto', () => {
    for (const activo of [true, false]) {
      conPortal({ ...INST, portalActivo: activo, programaIds: [] }, false)
      const aviso = screen.getByText(T.resumen.apagadoGlobal)
      expect(resumen().contains(aviso)).toBe(true)
      expect(screen.queryByText(T.resumen.sinMaterias)).toBeNull()
      expect(screen.queryByText(T.resumen.apagado)).toBeNull()
      cleanup()
    }
    conPortal({ ...INST, portalActivo: true })
    expect(screen.queryByText(T.resumen.apagadoGlobal)).toBeNull()
  })

  it('copiar y guardar dentro de los 2,5 s: los dos avisos se apagan', async () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
      montar()
      const esperar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
      const guardar = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
      const copiar = () => fireEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
      // Guardar y enseguida copiar: el de guardado no queda fijo.
      guardar()
      await esperar(100)
      copiar()
      await esperar(100)
      expect(screen.getByText(T.datos.guardado)).toBeTruthy()
      expect(screen.getByText(T.link.copiado)).toBeTruthy()
      await esperar(2600)
      expect(screen.queryByText(T.datos.guardado)).toBeNull()
      expect(screen.queryByText(T.link.copiado)).toBeNull()
      // Y al revés: el de la copia tampoco.
      copiar()
      await esperar(100)
      guardar()
      await esperar(2600)
      expect(screen.queryByText(T.datos.guardado)).toBeNull()
      expect(screen.queryByText(T.link.copiado)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('con el portal apagado no avisa la portada vacía y dice que nadie lo ve', () => {
    conPortal({ ...INST, programaIds: [] })
    expect(screen.queryByText(T.resumen.apagadoGlobal)).toBeNull()
    expect(screen.queryByText(T.resumen.sinMaterias)).toBeNull()
    expect(screen.getByText(T.resumen.apagado)).toBeTruthy()
  })

  it('cuenta las que no se ven y las que caen en «Otras materias»', () => {
    render(
      <EditorDeInstitucion
        institucion={{ ...INST, programaIds: [11, 12, 13] }}
        base="https://x.test"
        programas={[...PROGRAMAS, { id: 13, clave: 'quimica-i', nombre: 'Química I', carrera: '', anio: null, nivel: 'Superior', estado: 'publicado', enOtro: null }]}
      />,
    )
    expect(resumen().textContent).toContain('Se verían 2 materias.')
    expect(resumen().textContent).toContain(T.resumen.noSeVen(1))
    expect(resumen().textContent).toContain(T.resumen.otrasMaterias(1))
  })

  it('un tilde sin guardar muestra la línea de cambios y no cambia el conteo; al guardar, sí', async () => {
    conPortal({ ...INST, portalActivo: true })
    expect(screen.queryByText(T.resumen.sinGuardar)).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: /Matemática I/ }))
    expect(screen.getByText(T.resumen.sinGuardar)).toBeTruthy()
    expect(resumen().textContent).toContain('Se ve 1 materia.')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, guardar' }))
    await waitFor(() => expect(resumen().textContent).toContain('No se ve ninguna materia.'))
    expect(screen.queryByText(T.resumen.sinGuardar)).toBeNull()
  })

  it('cada sección nace con su región de aviso y su alerta, vacías', () => {
    montar()
    for (const nombre of [T.llave.titulo, T.datos.titulo, T.asignar.titulo]) {
      const s = seccion(nombre)
      expect(s.querySelector('[role="status"][data-aviso]')?.textContent).toBe('')
      expect(s.querySelector('[role="alert"][data-error]')?.textContent).toBe('')
    }
  })

  it.each([
    ['Prender el portal', T.llave.titulo, T.llave.cambiado],
    ['Guardar datos', T.datos.titulo, T.datos.guardado],
    ['Guardar programas', T.asignar.titulo, T.asignar.guardado],
  ])('«%s»: el aviso y el error salen en su sección', async (boton, titulo, listo) => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: boton }))
    const aviso = await screen.findByText(listo)
    expect(seccion(titulo).contains(aviso)).toBe(true)
    cleanup()
    fetchSim.mockResolvedValue(new Response(JSON.stringify({ error: 'Falló el guardado.' }), { status: 500 }))
    montar()
    fireEvent.click(screen.getByRole('button', { name: boton }))
    const error = await screen.findByText('Falló el guardado.')
    expect(seccion(titulo).contains(error)).toBe(true)
    expect(error.closest('[role="alert"]')).toBeTruthy()
  })

  it('el lugar de una carrera se anuncia en «Datos»', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Subir Tecnicatura B' }))
    const aviso = await screen.findByText('Tecnicatura B quedó en el lugar 1')
    expect(seccion(T.datos.titulo).contains(aviso)).toBe(true)
  })

  it('LS473 · «Abrir el portal» va a /i/<slug> en otra pestaña, solo con las dos llaves', () => {
    conPortal({ ...INST, portalActivo: true })
    // El nombre avisa que abre otra pestaña y contiene el texto visible.
    const link = screen.getByRole('link', { name: /^Abrir el portal/ })
    expect(link.textContent).toContain(ENLACE_EXTERNO.aviso)
    expect(link.getAttribute('href')).toBe('/i/instituto-demo')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    for (const [activo, global] of [[false, true], [true, false], [false, false]]) {
      cleanup()
      conPortal({ ...INST, portalActivo: activo }, global)
      expect(screen.queryByRole('link', { name: /Abrir el portal/ })).toBeNull()
    }
  })
})

describe('L20-c · el resumen dice cuáles (C409)', () => {
  const PROG = [
    { id: 21, clave: 'algebra', nombre: 'Álgebra', carrera: 'C', anio: 2, nivel: 'Superior' as const, estado: 'borrador' as const, enOtro: null },
    { id: 22, clave: '22', nombre: 'Análisis', carrera: 'C', anio: 1, nivel: 'Superior' as const, estado: 'archivado' as const, enOtro: null },
    { id: 23, clave: 'quimica', nombre: 'Química', carrera: 'C', anio: null, nivel: 'Superior' as const, estado: 'publicado' as const, enOtro: null },
    { id: 24, clave: 'historia', nombre: 'Historia', carrera: 'C', anio: null, nivel: 'Superior' as const, estado: 'borrador' as const, enOtro: null },
  ]
  const conAsignados = (programaIds: number[]) => render(<EditorDeInstitucion institucion={{ ...INST, programaIds }} programas={PROG} base="https://x.test" />)
  const resumen = () => screen.getByRole('region', { name: T.resumen.titulo })
  const listaDespuesDe = (linea: string) => {
    const lista = screen.getByText(linea).nextElementSibling as HTMLElement
    expect(lista.tagName).toBe('UL')
    return [...lista.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target')])
  }

  it('cada línea lleva debajo sus nombres, con enlace al programa y en la misma pestaña', () => {
    conAsignados([21, 22, 23])
    expect(resumen().contains(screen.getByRole('link', { name: 'Álgebra' }))).toBe(true)
    expect(listaDespuesDe(T.resumen.noSeVen(2))).toEqual([['Álgebra', '/admin/programas/algebra', null], ['Análisis', '/admin/programas/22', null]])
    expect(listaDespuesDe(T.resumen.otrasMaterias(1))).toEqual([['Química', '/admin/programas/quimica', null]])
    for (const a of resumen().querySelectorAll('ul a')) expect(a.className).toMatch(/\bmin-h-11\b.*\btext-accion\b/)
  })

  it('sin nada que nombrar no queda ninguna lista, y un tilde sin guardar no la cambia', () => {
    conAsignados([])
    expect(resumen().querySelector('ul')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: /Álgebra/ }))
    expect(resumen().querySelector('ul')).toBeNull()
  })

  it('la fila de un programa dice su año, o que no lo tiene', () => {
    conAsignados([])
    const filas = [...document.querySelectorAll('[data-nivel-del-programa]')].map((e) => e.textContent)
    expect(filas[0]).toBe('C · 2.º año · Superior')
    expect(filas[2]).toBe('C · Sin año · Superior')
  })
})

describe('L37-a · C509: desasignar avisa qué cursos cierra', () => {
  const sacar = (cursosAbiertos?: Record<number, number> | null) => {
    render(<EditorDeInstitucion institucion={INST} programas={PROGRAMAS} base="https://x.test" cursosAbiertos={cursosAbiertos} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Matemática I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    return screen.getByRole('alertdialog').textContent ?? ''
  }

  it('con cursos abiertos sobre el programa que se saca, lo dice con la cuenta', () => {
    expect(sacar({ 11: 2, 12: 9 })).toContain('Se cierran para siempre 2 cursos de «Instituto Demo» armados sobre este programa: sus alumnos salen y dejan de compartir. Volver a asignarlo no los reabre.')
  })

  it('L37-d (C519): si la cuenta falló (null), lo avisa sin número', () => {
    expect(sacar(null)).toContain('Si hay cursos del instituto sobre este programa, se cierran para siempre.')
  })

  it('sin cursos sobre lo que se saca no suma nada', () => {
    expect(sacar({ 12: 9 })).not.toMatch(/se cierra/i)
  })

  it('el programa que viene de otro instituto también cierra los suyos', () => {
    const programas = [PROGRAMAS[0], { ...PROGRAMAS[1], enOtro: 'Otro instituto' }]
    render(<EditorDeInstitucion institucion={INST} programas={programas} base="https://x.test" cursosAbiertos={{ 12: 1 }} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Física I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    expect(screen.getByRole('alertdialog').textContent).toContain('Se cierra para siempre 1 curso de «Otro instituto» armado sobre este programa')
  })
})

describe('L39-c · C530: dos grupos y buscador', () => {
  const PROG = [
    ...PROGRAMAS,
    { id: 13, clave: 'quimica-i', nombre: 'Química I', carrera: '', anio: 2, nivel: 'Superior' as const, estado: 'publicado' as const, enOtro: 'Instituto Otro' },
  ]
  const conOtro = (cursosAbiertos?: Record<number, number>) => render(<EditorDeInstitucion institucion={INST} programas={PROG} base="https://x.test" cursosAbiertos={cursosAbiertos} />)
  const grupo = (nombre: string) => screen.getByRole('group', { name: nombre })
  const nombresEn = (el: HTMLElement) => PROG.map((p) => p.nombre).filter((n) => within(el).queryByRole('checkbox', { name: new RegExp(`^${n}`) }))
  const buscar = (texto: string) => fireEvent.change(screen.getByLabelText('Buscar materia'), { target: { value: texto } })
  const plegado = () => document.querySelector('details') as HTMLDetailsElement

  it('lo guardado va en «De este instituto», el resto en «Para sumar» y lo de otro instituto plegado', () => {
    conOtro()
    expect(nombresEn(grupo('De este instituto'))).toEqual(['Matemática I'])
    expect(nombresEn(grupo('Para sumar'))).toEqual(['Física I', 'Química I'])
    expect(plegado().open).toBe(false)
    expect(plegado().querySelector('summary')?.textContent).toBe('En otro instituto (1)')
    expect(nombresEn(plegado())).toEqual(['Química I'])
  })

  it('tildar no mueve la fila de grupo; guardar sí', async () => {
    conOtro()
    fireEvent.click(screen.getByRole('checkbox', { name: /Física I/ }))
    expect(nombresEn(grupo('De este instituto'))).toEqual(['Matemática I'])
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    await waitFor(() => expect(nombresEn(grupo('De este instituto'))).toEqual(['Matemática I', 'Física I']))
  })

  it('«Buscar materia» filtra sin tildes, abre lo plegado si coincide y no destilda lo que oculta', async () => {
    conOtro()
    fireEvent.click(screen.getByRole('checkbox', { name: /Física I/ }))
    buscar('  quimica ')
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    expect(plegado().open).toBe(true)
    buscar('zzz')
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.getByText('Ninguna materia coincide con lo que buscaste.').closest('[role="status"]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    await waitFor(() => expect(fetchSim).toHaveBeenCalled())
    expect(ultimoCuerpo()).toEqual({ programaIds: [11, 12] })
    buscar('')
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
    expect(plegado().open).toBe(false)
  })

  it('con grupos vacíos lo dice', () => {
    render(<EditorDeInstitucion institucion={{ ...INST, programaIds: [] }} programas={PROGRAMAS} base="https://x.test" />)
    expect(grupo('De este instituto').textContent).toContain(T.asignar.sinDeEste)
    expect(document.querySelector('details')).toBeNull()
    cleanup()
    render(<EditorDeInstitucion institucion={{ ...INST, programaIds: [11, 12] }} programas={PROGRAMAS} base="https://x.test" />)
    expect(grupo('Para sumar').textContent).toContain(T.asignar.sinParaSumar)
  })

  it('con cursos en dos institutos, el aviso nombra cada uno', () => {
    conOtro({ 11: 2, 13: 1 })
    fireEvent.click(screen.getByRole('checkbox', { name: /Matemática I/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Química I/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar programas' }))
    const texto = screen.getByRole('alertdialog').textContent
    expect(texto).toContain('Se cierran para siempre 2 cursos de «Instituto Demo» armados sobre este programa')
    expect(texto).toContain('Se cierra para siempre 1 curso de «Instituto Otro» armado sobre este programa')
  })
})

describe('L39-c · C529: al cerrar un diálogo el foco vuelve a su botón', () => {
  const casos = [
    {
      dialogo: 'guardar programas',
      boton: 'Guardar programas',
      confirmar: 'Sí, guardar',
      preparar: () => fireEvent.click(screen.getByRole('checkbox', { name: /Matemática I/ })),
      despues: 'Guardar programas',
    },
    { dialogo: 'apagar el portal', boton: 'Apagar el portal', confirmar: 'Sí, apagar el portal', preparar: () => {}, despues: 'Prender el portal' },
    {
      dialogo: 'cambiar el link',
      boton: 'Guardar datos',
      confirmar: 'Sí, cambiar el link',
      preparar: () => fireEvent.change(screen.getByLabelText('Link del instituto'), { target: { value: 'otro-link' } }),
      despues: 'Guardar datos',
    },
  ]
  const abrir = async (boton: string, preparar: () => unknown) => {
    montar({ ...INST, portalActivo: true })
    preparar()
    const b = screen.getByRole('button', { name: boton })
    b.focus()
    fireEvent.click(b)
    const dialogo = await screen.findByRole('alertdialog')
    await waitFor(() => expect(dialogo.contains(document.activeElement)).toBe(true))
  }

  it.each(casos)('Esc en «$dialogo»', async ({ boton, preparar }) => {
    await abrir(boton, preparar)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: boton })))
  })

  it.each(casos)('confirmar «$dialogo»: espera el guardado y vuelve al botón', async ({ boton, confirmar, preparar, despues }) => {
    let responder: (r: Response) => void = () => {}
    fetchSim.mockReturnValue(new Promise<Response>((r) => (responder = r)))
    await abrir(boton, preparar)
    fireEvent.click(screen.getByRole('button', { name: confirmar }))
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    await act(async () => responder(new Response('{}', { status: 200 })))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: despues })))
    expect(fetchSim).toHaveBeenCalledTimes(1)
  })
})

describe('L39-d · «Apagar» mientras trabaja', () => {
  it('el botón dice «Apagando…»', async () => {
    let responder: (r: Response) => void = () => {}
    fetchSim.mockReturnValue(new Promise<Response>((r) => (responder = r)))
    montar({ ...INST, portalActivo: true })
    fireEvent.click(screen.getByRole('button', { name: 'Apagar el portal' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, apagar el portal' }))
    expect(screen.getByRole('button', { name: 'Apagando…' })).toBeTruthy()
    await act(async () => responder(new Response('{}', { status: 200 })))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })
})
