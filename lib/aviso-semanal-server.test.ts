import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const docentes = [
  { id: 'd1', name: 'Ana', ejemplo: false },
  { id: 'd2', name: 'Beto', ejemplo: false },
  { id: 'e2e-3', name: 'E2E · Prueba', ejemplo: false },
  { id: 'd4', name: 'Dora', ejemplo: false },
]
const enviar = vi.fn()
const resumenes: Record<string, { total: number; practicaron: number }> = {}
let conGrupo = true

const consultas: string[] = []
let fallaElOrden = false
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const t = strings.join('?')
    if (t.includes('FROM users')) {
      consultas.push(t)
      if (fallaElOrden && t.includes('avisos_guardados')) return Promise.reject(Object.assign(new Error('no existe'), { code: '42P01' }))
      return Promise.resolve(docentes)
    }
    return Promise.resolve(conGrupo ? [{ '?column?': 1 }] : [])
  },
}))
vi.mock('@/lib/avisos-guardados-server', () => ({ guardarAviso: vi.fn(async () => true) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/sitio', () => ({ urlDelSitio: () => 'https://ejemplo.test' }))
vi.mock('@/lib/email/enviar-server', () => ({ enviarMailAlDocente: (p: unknown) => enviar(p) }))
vi.mock('@/lib/esta-semana-server', () => ({
  leerEstaSemana: async (id: string) => {
    const r = resumenes[id] ?? { total: 0, practicaron: 0 }
    return {
      resumen: {
        conActividad: r.practicaron,
        filas: Array.from({ length: r.total }, (_, i) => ({ nombre: `A${i}`, practico: i < r.practicaron, activo: i < r.practicaron, intentos: i < r.practicaron ? 1 : 0, ejercicios: 5, correctas: 4, calificadas: 5, porcentajePractica: 80, notaDeTareas: null, temaMasFlojo: null })),
        total: r.total,
        practicaron: r.practicaron,
        frase: 'x',
        nadie: r.total > 0 && r.practicaron === 0,
      },
    }
  },
}))

import { correrAvisoSemanal, topeDeMailsPorCorrida } from './aviso-semanal-server'

beforeEach(() => {
  enviar.mockReset()
  enviar.mockResolvedValue({ estado: 'enviado' })
  conGrupo = true
  consultas.length = 0
  fallaElOrden = false
  for (const k of Object.keys(resumenes)) delete resumenes[k]
  delete process.env.MAESTRIA_MAILS_TOPE_CORRIDA
  delete process.env.MAESTRIA_MAILS_ACTIVOS
})

describe('el mail de los lunes (AI4)', () => {
  it('el tope por defecto es 200 y se puede cambiar', () => {
    expect(topeDeMailsPorCorrida({})).toBe(200)
    expect(topeDeMailsPorCorrida({ MAESTRIA_MAILS_TOPE_CORRIDA: '3' })).toBe(3)
    expect(topeDeMailsPorCorrida({ MAESTRIA_MAILS_TOPE_CORRIDA: 'x' })).toBe(200)
  })

  it('manda a los reales (con la clave del lunes), no a los de prueba, y resume', async () => {
    resumenes.d1 = { total: 2, practicaron: 1 }
    resumenes.d2 = { total: 1, practicaron: 0 }
    enviar.mockResolvedValueOnce({ estado: 'enviado' }).mockResolvedValueOnce({ estado: 'omitido', motivo: 'preferencia_apagada' }).mockResolvedValueOnce({ estado: 'error' })
    const r = await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    expect(enviar).toHaveBeenCalledTimes(3)
    expect(enviar.mock.calls[0][0]).toMatchObject({ userId: 'd1', tipo: 'semanal', clave: 'semana|2026-11-30' })
    expect(enviar.mock.calls.map((c) => c[0].userId)).not.toContain('e2e-3')
    expect(r.mails).toEqual({ mandados: 1, omitidos: 1, errores: 1, topeAlcanzado: false })
    expect(r.creados).toBe(2)
  })

  it('el asunto: con actividad dice cuántos practicaron; sin actividad, que nadie practicó', async () => {
    resumenes.d1 = { total: 4, practicaron: 3 }
    resumenes.d2 = { total: 2, practicaron: 0 }
    await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    const ctx = { nombre: 'X', urlDeBaja: 'https://ejemplo.test/baja' }
    expect((await enviar.mock.calls[0][0].armar(ctx)).asunto).toBe('Esta semana practicaron 3 de tus 4 alumnos')
    expect((await enviar.mock.calls[1][0].armar(ctx)).asunto).toBe('Esta semana nadie practicó')
  })

  it('sin alumnos ni grupo no se manda nada', async () => {
    conGrupo = false
    const r = await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    expect(enviar).not.toHaveBeenCalled()
    expect(r.mails.mandados).toBe(0)
  })

  it('respeta el tope por corrida y la campanita sigue', async () => {
    process.env.MAESTRIA_MAILS_TOPE_CORRIDA = '1'
    resumenes.d1 = { total: 1, practicaron: 1 }
    resumenes.d2 = { total: 1, practicaron: 1 }
    const r = await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    expect(enviar).toHaveBeenCalledTimes(1)
    expect(r.mails.topeAlcanzado).toBe(true)
    expect(r.creados).toBe(2)
  })

  it('si el mail lanza, suma a mails.errores (no a fallidos) y la campanita queda', async () => {
    resumenes.d1 = { total: 1, practicaron: 1 }
    enviar.mockRejectedValueOnce(new Error('x'))
    const r = await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    expect(r.mails.errores).toBe(1)
    expect(r.fallidos).toBe(0)
    expect(r.creados).toBe(1)
  })
})

describe('el resumen del lunes por mail (AY1)', () => {
  const lunes = new Date('2026-12-07T12:00:00Z')
  afterEach(() => {
    delete process.env.MAESTRIA_MAILS_ACTIVOS
    delete process.env.MAESTRIA_MAIL_RESUMEN_LUNES
  })

  it('con las válvulas apagadas el mail es el de siempre', async () => {
    resumenes.d1 = { total: 4, practicaron: 3 }
    await correrAvisoSemanal(lunes)
    const ctx = { nombre: 'X', urlDeBaja: 'https://ejemplo.test/baja' }
    const m = await enviar.mock.calls[0][0].armar(ctx)
    expect(m.asunto).toBe('Esta semana practicaron 3 de tus 4 alumnos')
    expect(m.boton.texto).toBe('Ver el resumen')
  })

  it('con la variable del tipo pero sin MAESTRIA_MAILS_ACTIVOS, también el de siempre', async () => {
    process.env.MAESTRIA_MAIL_RESUMEN_LUNES = '1'
    resumenes.d1 = { total: 4, practicaron: 3 }
    await correrAvisoSemanal(lunes)
    expect((await enviar.mock.calls[0][0].armar({ nombre: 'X', urlDeBaja: 'u' })).boton.texto).toBe('Ver el resumen')
  })

  it('con las dos prendidas lleva el resumen ampliado, con el tipo resumen_lunes', async () => {
    process.env.MAESTRIA_MAILS_ACTIVOS = '1'
    process.env.MAESTRIA_MAIL_RESUMEN_LUNES = '1'
    resumenes.d1 = { total: 4, practicaron: 3 }
    await correrAvisoSemanal(lunes)
    expect(enviar.mock.calls[0][0]).toMatchObject({ userId: 'd1', tipo: 'resumen_lunes', clave: 'semana|2026-12-07' })
    const m = await enviar.mock.calls[0][0].armar({ nombre: 'X', urlDeBaja: 'https://ejemplo.test/baja' })
    expect(m.asunto).toBe('Esta semana practicaron 3 de tus 4 alumnos')
    expect(m.boton.texto).toBe('Ver la semana')
    expect(m.texto).toContain('Practicaron:')
  })
})

describe('LS316 · el orden y la concurrencia no mandan dos veces ni se pasan del tope', () => {
  const lunes = new Date('2026-12-07T12:00:00Z')
  const muchos = (n: number) => {
    docentes.length = 0
    for (let i = 1; i <= n; i++) {
      docentes.push({ id: `m${i}`, name: `Doc ${i}`, ejemplo: false })
      resumenes[`m${i}`] = { total: 1, practicaron: 1 }
    }
  }
  afterEach(() => {
    docentes.length = 0
    docentes.push({ id: 'd1', name: 'Ana', ejemplo: false }, { id: 'd2', name: 'Beto', ejemplo: false }, { id: 'e2e-3', name: 'E2E · Prueba', ejemplo: false }, { id: 'd4', name: 'Dora', ejemplo: false })
  })

  it('LS316b · con los mails prendidos «hecho» mira sólo el mail enviado: tener la campanita no manda al fondo a quien le falta el mail', async () => {
    process.env.MAESTRIA_MAILS_ACTIVOS = '1'
    await correrAvisoSemanal(lunes)
    const t = consultas[0]
    expect(t).toContain('mails_enviados')
    expect(t).toContain("m.estado = 'enviado'")
    expect(t).not.toContain('avisos_guardados')
    expect(t).toMatch(/ORDER BY[\s\S]*hecho[\s\S]*md5/)
  })

  it('LS316b · con los mails apagados «hecho» mira la campanita, y la lista rota el orden cada semana', async () => {
    delete process.env.MAESTRIA_MAILS_ACTIVOS
    await correrAvisoSemanal(lunes)
    const t = consultas[0]
    expect(t).toContain('avisos_guardados')
    expect(t).not.toContain('mails_enviados')
    expect(t).toMatch(/ORDER BY[\s\S]*hecho[\s\S]*md5/)
  })

  it('sin las tablas (válvula 050/054) cae al orden de siempre y corre igual', async () => {
    delete process.env.MAESTRIA_MAILS_ACTIVOS
    fallaElOrden = true
    resumenes.d1 = { total: 1, practicaron: 1 }
    const r = await correrAvisoSemanal(lunes)
    expect(consultas.length).toBe(2)
    expect(consultas[1]).not.toContain('avisos_guardados')
    expect(r.docentes).toBe(4)
    expect(enviar).toHaveBeenCalled()
  })

  it('con varios a la vez, cada docente recibe un solo envío y nunca hay más de 3 en curso', async () => {
    muchos(10)
    let enCurso = 0
    let maximo = 0
    enviar.mockImplementation(async () => {
      enCurso++
      maximo = Math.max(maximo, enCurso)
      await new Promise((r) => setTimeout(r, 5))
      enCurso--
      return { estado: 'enviado' }
    })
    const r = await correrAvisoSemanal(lunes)
    const ids = enviar.mock.calls.map((c) => c[0].userId)
    expect(ids.length).toBe(10)
    expect(new Set(ids).size).toBe(10)
    expect(maximo).toBeGreaterThan(1)
    expect(maximo).toBeLessThanOrEqual(3)
    expect(r.mails.mandados).toBe(10)
    expect(r.creados).toBe(10)
  })

  it('el tope por corrida se respeta justo aunque vayan varios a la vez', async () => {
    process.env.MAESTRIA_MAILS_TOPE_CORRIDA = '4'
    muchos(12)
    enviar.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 2))
      return { estado: 'enviado' }
    })
    const r = await correrAvisoSemanal(lunes)
    expect(enviar).toHaveBeenCalledTimes(4)
    expect(r.mails.mandados).toBe(4)
    expect(r.mails.topeAlcanzado).toBe(true)
    expect(r.creados).toBe(12)
  })

  it('un corte por tiempo no deja a medias a nadie, lo dice, y la segunda corrida retoma sin repetir', async () => {
    muchos(9)
    const enviados = new Set<string>()
    enviar.mockImplementation(async (p: { userId: string }) => {
      await new Promise((r) => setTimeout(r, 3))
      if (enviados.has(p.userId)) return { estado: 'omitido', motivo: 'ya_enviado' }
      enviados.add(p.userId)
      return { estado: 'enviado' }
    })
    let t = 0
    const reloj = () => (t += 100)
    const primera = await correrAvisoSemanal(lunes, { limiteMs: 450, reloj })
    expect(primera.cortadoPorTiempo).toBe(true)
    expect(primera.sinProcesar).toBeGreaterThan(0)
    expect(enviados.size).toBeLessThan(9)
    expect(enviados.size + primera.sinProcesar).toBe(9)
    const segunda = await correrAvisoSemanal(lunes)
    expect(segunda.cortadoPorTiempo).toBe(false)
    expect(enviados.size).toBe(9)
    const mandados = enviar.mock.calls.length
    expect(mandados).toBe(enviados.size + (mandados - enviados.size))
    expect(primera.mails.mandados + segunda.mails.mandados).toBe(9)
  })
})
