import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  leerGrupoParaImportar: vi.fn(),
  crearInvitaciones: vi.fn(),
  borrarInvitaciones: vi.fn(),
  lugaresParaImportar: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/importar-alumnos-server', () => ({
  leerGrupoParaImportar: m.leerGrupoParaImportar,
  crearInvitaciones: m.crearInvitaciones,
  borrarInvitaciones: m.borrarInvitaciones,
}))
vi.mock('@/lib/planes-server', () => ({ lugaresParaImportar: m.lugaresParaImportar }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET, POST } from './route'

const ctx = (id = '5') => ({ params: Promise.resolve({ id }) })
const post = (cuerpo: unknown, id?: string) =>
  POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(cuerpo) }), ctx(id))

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@x.com' })
  m.leerGrupoParaImportar.mockResolvedValue({ id: 5, nombre: 'Matemática 3', existentes: ['Cami Paz'] })
  m.lugaresParaImportar.mockResolvedValue({ libres: null, limite: null })
  m.crearInvitaciones.mockImplementation(async (_g: number, nombres: string[]) => nombres.map((_, i) => i + 1))
})

describe('POST /api/teacher/grupos/[id]/importar', () => {
  it('rechaza a quien no es docente', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await post({ nombres: ['Ana'] })).status).toBe(403)
    expect(m.crearInvitaciones).not.toHaveBeenCalled()
  })

  it('un grupo que no es del docente es 404 y no crea nada', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(null)
    expect((await post({ nombres: ['Ana'] })).status).toBe(404)
    expect(m.leerGrupoParaImportar).toHaveBeenCalledWith('docente', 5)
    expect(m.crearInvitaciones).not.toHaveBeenCalled()
  })

  it('crea de una vez, saltea repetidos y los que ya están, y lo cuenta', async () => {
    const r = await post({ nombres: ['Ana Gómez', 'ana gomez', 'Cami Paz', 'Beto Ruiz', ''] })
    const cuerpo = await r.json()
    expect(m.crearInvitaciones).toHaveBeenCalledTimes(1)
    expect(m.crearInvitaciones).toHaveBeenCalledWith(5, ['Ana Gómez', 'Beto Ruiz'])
    expect(cuerpo.creados).toBe(2)
    expect(cuerpo.saltados).toEqual([
      { nombre: 'ana gomez', motivo: 'repetido' },
      { nombre: 'Cami Paz', motivo: 'ya_esta' },
    ])
  })

  it('no crea de más que el cupo: crea los primeros y dice los que no entraron', async () => {
    const limite = { error: 'x', plan: { motivo: 'sin_cupo' } }
    m.lugaresParaImportar.mockResolvedValue({ libres: 1, limite })
    const cuerpo = await (await post({ nombres: ['Ana', 'Beto', 'Cami Nueva'] })).json()
    expect(m.crearInvitaciones).toHaveBeenCalledWith(5, ['Ana'])
    expect(cuerpo.creados).toBe(1)
    expect(cuerpo.saltados.map((s: { motivo: string }) => s.motivo)).toEqual(['sin_cupo', 'sin_cupo'])
    expect(cuerpo.limite).toEqual(limite)
  })

  it('sin ningún lugar: 402 y no crea nada', async () => {
    m.lugaresParaImportar.mockResolvedValue({ libres: 0, limite: { error: 'x', plan: { motivo: 'sin_cupo' } } })
    const r = await post({ nombres: ['Ana'] })
    expect(r.status).toBe(402)
    expect(m.crearInvitaciones).not.toHaveBeenCalled()
  })

  it('más de 200 nombres por pedido: 400', async () => {
    const nombres = Array.from({ length: 201 }, (_, i) => `Alumno ${i}`)
    expect((await post({ nombres })).status).toBe(400)
    expect(m.crearInvitaciones).not.toHaveBeenCalled()
  })

  it('cuerpo inválido o vacío: 400', async () => {
    expect((await post({ nombres: [] })).status).toBe(400)
    expect((await post({ nombres: ['  ', ''] })).status).toBe(400)
    expect((await post('hola')).status).toBe(400)
    expect((await post({ nombres: ['Ana'] }, 'abc')).status).toBe(400)
  })
})

describe('LS1 · tope por curso (Aula)', () => {
  const muro = { error: 'x', plan: { motivo: 'sin_cupo' } }
  const grupoCon = (n: number) => ({ id: 5, nombre: 'Matemática 3', existentes: Array.from({ length: n }, (_, i) => `Alumno ${i}`) })

  it('con 34 en el curso y mucho cupo en el plan, entra uno solo', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(grupoCon(34))
    m.lugaresParaImportar.mockResolvedValue({ libres: 100, limite: muro, porCurso: 35 })
    const cuerpo = await (await post({ nombres: ['Ana Nueva', 'Beto Nuevo', 'Cami Nueva'] })).json()
    expect(m.crearInvitaciones).toHaveBeenCalledWith(5, ['Ana Nueva'])
    expect(cuerpo.creados).toBe(1)
    expect(cuerpo.saltados.map((s: { motivo: string }) => s.motivo)).toEqual(['sin_cupo', 'sin_cupo'])
    // El que frena es el curso: no se muestra el muro del plan.
    expect(cuerpo.limite).toBeNull()
    expect(cuerpo.frena).toBe('curso')
    expect(cuerpo.topeCurso).toBe(35)
  })

  it('el recuento del curso sale de la regla del cupo, no de los nombres que se ven', async () => {
    // En la lista hay 34 nombres, pero la regla cuenta 35 (p. ej. invitaciones de otro alumno): el curso está lleno.
    m.leerGrupoParaImportar.mockResolvedValue(grupoCon(34))
    m.lugaresParaImportar.mockResolvedValue({ libres: 100, limite: muro, porCurso: 35, ocupadosEnElCurso: 35 })
    const cuerpo = await (await post({ nombres: ['Ana Nueva'] })).json()
    expect(cuerpo.creados).toBe(0)
    expect(cuerpo.frena).toBe('curso')
    expect(m.lugaresParaImportar).toHaveBeenCalledWith(expect.anything(), expect.anything(), 5)
  })

  it('curso lleno: no crea nada y responde 200 con todos saltados (no el muro del plan)', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(grupoCon(35))
    m.lugaresParaImportar.mockResolvedValue({ libres: 100, limite: muro, porCurso: 35 })
    const r = await post({ nombres: ['Ana Nueva'] })
    expect(r.status).toBe(200)
    expect(m.crearInvitaciones).toHaveBeenCalledWith(5, []) // la función real no inserta nada con una lista vacía
    expect((await r.json()).saltados[0].motivo).toBe('sin_cupo')
  })

  it('si el plan tiene menos lugar que el curso, manda el plan (muro incluido)', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(grupoCon(5))
    m.lugaresParaImportar.mockResolvedValue({ libres: 0, limite: muro, porCurso: 35 })
    const r = await post({ nombres: ['Ana Nueva'] })
    expect(r.status).toBe(402)
    expect((await r.json()).frena).toBe('plan')
  })

  it('sin tope por curso (otros planes) no cambia nada', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(grupoCon(60))
    m.lugaresParaImportar.mockResolvedValue({ libres: null, limite: null, porCurso: null })
    expect((await (await post({ nombres: ['Ana Nueva'] })).json()).creados).toBe(1)
  })

  it('el GET informa los lugares del curso', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(grupoCon(30))
    m.lugaresParaImportar.mockResolvedValue({ libres: 100, limite: muro, porCurso: 35 })
    const r = await GET(new Request('http://localhost/x'), ctx())
    const c = await r.json()
    expect(c.libres).toBe(5)
    expect(c.frena).toBe('curso')
    expect(c.limite).toBeNull()
  })
})

describe('carrera por el cupo', () => {
  it('dos POST concurrentes con libres fijo: el total final no pasa el cupo', async () => {
    const cupo = 3
    let sigId = 1
    const guardados: { id: number }[] = []
    // Los dos pedidos cuentan primero (ocupados = 0) y recién después insertan.
    let lecturas = 0
    m.lugaresParaImportar.mockImplementation(async () => {
      lecturas++
      return { libres: lecturas <= 2 ? cupo : 0, limite: { error: 'x', plan: { motivo: 'sin_cupo' } }, holgura: cupo - guardados.length }
    })
    m.crearInvitaciones.mockImplementation(async (_g: number, nombres: string[]) => {
      await Promise.resolve()
      return nombres.map(() => {
        const id = sigId++
        guardados.push({ id })
        return id
      })
    })
    m.borrarInvitaciones.mockImplementation(async (_g: number, ids: number[]) => {
      for (const id of ids) guardados.splice(guardados.findIndex((g) => g.id === id), 1)
    })
    const [a, b] = await Promise.all([
      post({ nombres: ['Ana', 'Beto'] }).then((r) => r.json()),
      post({ nombres: ['Cami N', 'Dani'] }).then((r) => r.json()),
    ])
    expect(guardados.length).toBeLessThanOrEqual(cupo)
    expect(a.creados + b.creados).toBe(guardados.length)
    const perdedor = [a, b].find((x) => x.saltados.length > 0)
    expect(perdedor.saltados.every((s: { motivo: string }) => s.motivo === 'sin_cupo')).toBe(true)
  })

  it('si nadie se coló, no borra nada', async () => {
    m.lugaresParaImportar.mockResolvedValue({ libres: 2, limite: null, holgura: 0 })
    await post({ nombres: ['Ana', 'Beto'] })
    expect(m.borrarInvitaciones).not.toHaveBeenCalled()
  })

  it('si se pasó del cupo y no queda ninguno: 402', async () => {
    const limite = { error: 'x', plan: { motivo: 'sin_cupo' } }
    m.lugaresParaImportar.mockResolvedValueOnce({ libres: 1, limite, holgura: 1 }).mockResolvedValueOnce({ libres: 0, limite, holgura: -1 })
    const r = await post({ nombres: ['Ana'] })
    expect(r.status).toBe(402)
    expect(m.borrarInvitaciones).toHaveBeenCalledWith(5, [1])
  })

  it('un nombre de más de 200 caracteres: 400', async () => {
    expect((await post({ nombres: ['a'.repeat(201)] })).status).toBe(400)
  })
})

describe('GET /api/teacher/grupos/[id]/importar', () => {
  it('devuelve los que ya están y los lugares', async () => {
    m.lugaresParaImportar.mockResolvedValue({ libres: 2, limite: null })
    const cuerpo = await (await GET(new Request('http://localhost/x'), ctx())).json()
    expect(cuerpo).toMatchObject({ existentes: ['Cami Paz'], libres: 2, grupo: { id: 5 } })
  })
  it('404 si el grupo no es suyo', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(null)
    expect((await GET(new Request('http://localhost/x'), ctx())).status).toBe(404)
  })
})

describe('LS13 · dos importaciones a la vez no pasan el tope por curso', () => {
  const muro = { error: 'x', plan: { motivo: 'sin_cupo' } }
  const TOPE = 3

  it('con N lugares en el curso, dos pedidos simultáneos terminan con a lo sumo N', async () => {
    const guardados = new Set<number>()
    let siguiente = 1
    let lecturas = 0
    // Los dos pedidos cuentan ANTES de que cualquiera inserte (la carrera); después, la cuenta es la real.
    let abrir!: () => void
    const compuerta = new Promise<void>((r) => (abrir = r))
    m.leerGrupoParaImportar.mockResolvedValue({ id: 5, nombre: 'Matemática 3', existentes: [] })
    m.lugaresParaImportar.mockImplementation(async () => {
      lecturas += 1
      const snapshot = lecturas <= 2 ? 0 : guardados.size
      if (lecturas === 2) abrir()
      return { libres: 100, limite: muro, holgura: 100 - snapshot, porCurso: TOPE, ocupadosEnElCurso: snapshot }
    })
    m.crearInvitaciones.mockImplementation(async (_g: number, nombres: string[]) => {
      await compuerta
      await new Promise((r) => setTimeout(r, 0)) // que no dependa del orden de las microtareas
      return nombres.map(() => {
        const id = siguiente++
        guardados.add(id)
        return id
      })
    })
    m.borrarInvitaciones.mockImplementation(async (_g: number, ids: number[]) => {
      for (const id of ids) guardados.delete(id)
    })

    const [a, b] = await Promise.all([post({ nombres: ['Ana Uno', 'Beto Uno'] }), post({ nombres: ['Cami Dos', 'Dani Dos'] })])
    expect(guardados.size).toBeLessThanOrEqual(TOPE)
    const ca = await a.json()
    const cb = await b.json()
    // Lo que dicen haber creado coincide con lo que quedó, y lo recortado figura como «sin cupo» frenado por el curso.
    expect((ca.creados ?? 0) + (cb.creados ?? 0)).toBe(guardados.size)
    expect([ca, cb].some((c) => c.frena === 'curso')).toBe(true)
  })

  it('sin carrera (un solo pedido que entra justo) no se recorta nada', async () => {
    m.leerGrupoParaImportar.mockResolvedValue({ id: 5, nombre: 'Matemática 3', existentes: [] })
    m.lugaresParaImportar
      .mockResolvedValueOnce({ libres: 100, limite: muro, holgura: 100, porCurso: TOPE, ocupadosEnElCurso: 1 })
      .mockResolvedValueOnce({ libres: 100, limite: muro, holgura: 97, porCurso: TOPE, ocupadosEnElCurso: 3 })
    const cuerpo = await (await post({ nombres: ['Ana Uno', 'Beto Uno'] })).json()
    expect(cuerpo.creados).toBe(2)
    expect(m.borrarInvitaciones).not.toHaveBeenCalled()
  })

  it('la carrera la pierde el plan: se recorta, sale `frena: plan` y, si no entró nadie, el 402 con su muro', async () => {
    m.leerGrupoParaImportar.mockResolvedValue({ id: 5, nombre: 'Matemática 3', existentes: [] })
    m.lugaresParaImportar
      .mockResolvedValueOnce({ libres: 1, limite: muro, holgura: 1, porCurso: 35, ocupadosEnElCurso: 0 })
      // Entre contar e insertar entró otro alta: el plan quedó pasado en 1 y el curso sigue holgado.
      .mockResolvedValueOnce({ libres: 0, limite: muro, holgura: -1, porCurso: 35, ocupadosEnElCurso: 2 })
    const r = await post({ nombres: ['Ana Uno'] })
    expect(r.status).toBe(402)
    const cuerpo = await r.json()
    expect(cuerpo.frena).toBe('plan')
    expect(cuerpo.saltados.map((s: { motivo: string }) => s.motivo)).toEqual(['sin_cupo'])
    expect(m.borrarInvitaciones).toHaveBeenCalledWith(5, [1])
  })

  it('el exceso lo pone solo el plan: se recorta ese y responde 200 con `frena: plan` y su muro', async () => {
    m.leerGrupoParaImportar.mockResolvedValue({ id: 5, nombre: 'Matemática 3', existentes: [] })
    m.lugaresParaImportar
      .mockResolvedValueOnce({ libres: 2, limite: muro, holgura: 2, porCurso: 35, ocupadosEnElCurso: 0 })
      .mockResolvedValueOnce({ libres: 0, limite: muro, holgura: -1, porCurso: 35, ocupadosEnElCurso: 2 })
    const r = await post({ nombres: ['Ana Uno', 'Beto Uno'] })
    expect(r.status).toBe(200)
    const cuerpo = await r.json()
    expect(cuerpo.creados).toBe(1)
    expect(cuerpo.frena).toBe('plan')
    expect(cuerpo.topeCurso).toBeNull()
    expect(cuerpo.limite).toEqual(muro)
    expect(m.borrarInvitaciones).toHaveBeenCalledWith(5, [2])
  })

  it('si los dos topes se pasan por igual, manda el plan (su muro), no el aviso del curso', async () => {
    m.leerGrupoParaImportar.mockResolvedValue({ id: 5, nombre: 'Matemática 3', existentes: [] })
    m.lugaresParaImportar
      .mockResolvedValueOnce({ libres: 5, limite: muro, holgura: 5, porCurso: TOPE, ocupadosEnElCurso: 0 })
      .mockResolvedValueOnce({ libres: 0, limite: muro, holgura: -1, porCurso: TOPE, ocupadosEnElCurso: TOPE + 1 })
    const r = await post({ nombres: ['Ana Uno'] })
    expect(r.status).toBe(402)
    expect((await r.json()).frena).toBe('plan')
  })
})

describe('EQB21.1 · los errores que dicen «grupo» viajan con un código', () => {
  const get = (id?: string) => GET(new Request('http://localhost/x'), ctx(id))

  it('id inválido: 400 con `grupo_invalido`, en GET y en POST', async () => {
    for (const r of [await get('abc'), await post({ nombres: ['Ana'] }, 'abc')]) {
      expect(r.status).toBe(400)
      expect((await r.json()).codigo).toBe('grupo_invalido')
    }
  })

  it('falla la lectura del grupo: 500 con `no_se_pudo_leer`', async () => {
    m.leerGrupoParaImportar.mockRejectedValue(new Error('caída'))
    const r = await get()
    expect(r.status).toBe(500)
    expect((await r.json()).codigo).toBe('no_se_pudo_leer')
  })
})
