import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * L68-5 · Ensayo del fin del piloto (último día gratis: 15/3/2027): qué ve cada una el 28/2, el 1/3 y el 16/3.
 * Cada caso fija su propia fecha: vale igual con `vitest.config.ts` y con `vitest.reloj.config.ts`. Base simulada; datos ficticios.
 */
const m = vi.hoisted(() => ({ sql: vi.fn(), portalDeLaMateria: vi.fn(), institutoDeLaMateria: vi.fn(), cursos: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: m.portalDeLaMateria, institutoDeLaMateria: m.institutoDeLaMateria }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: vi.fn(async () => true), cursosDeLaDocente: m.cursos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { accesoParaGenerar, leerMateriaPersonal } from './autodidacta-server'
import { avisoDelFinDelPiloto, pilotoHastaParaMostrar, vencimientoDelLinkDeCurso } from './aviso-piloto-instituto'
import { cuentaParaElPlanDeLaDocente } from './plan-del-curso'
import { cursosSinPlan } from './plan-del-curso-server'

const ENV = { MAESTRIA_PILOTO_GRATIS_HASTA: '2027-03-15' }
const INSTITUTO = { id: 3, slug: 'instituto-ficticio', nombre: 'Instituto Ficticio' }
const SIN_LIMITE = { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } }
const ar = (dia: string) => new Date(`${dia}T12:00:00-03:00`)

/** Lo que la alumna gastó DURANTE el piloto: se anota igual que fuera de él. */
let usos: { tipo: 'practica' | 'diagnostico'; creado_el: string }[] = []

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2027-03-15')
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  vi.stubEnv('MAESTRIA_BASICO_TOPE', '')
  usos = [
    { tipo: 'practica', creado_el: '2027-03-02T15:00:00Z' },
    { tipo: 'practica', creado_el: '2027-03-03T15:00:00Z' },
    { tipo: 'practica', creado_el: '2027-03-04T15:00:00Z' },
    { tipo: 'practica', creado_el: '2027-03-05T15:00:00Z' },
  ]
  m.institutoDeLaMateria.mockResolvedValue(INSTITUTO)
  m.portalDeLaMateria.mockResolvedValue(null)
  m.cursos.mockResolvedValue([{ id: 1, nombre: 'Curso', programaId: 5 }])
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('LEFT JOIN classrooms')) return [{ materia_id: 70, grupo_id: 80, programa_id: 5 }]
    if (q.includes('FROM teacher_programs')) {
      return [{ id: 7, user_id: 'cuenta-1', programa_compartido_id: '5', subject_name: 'Materia Ficticia', fecha_examen: null, units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }], pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, curso_id: null }]
    }
    if (q.includes('autodidacta_usos')) {
      // El tope del básico mira solo desde el día 1.º del mes; lo gratis de siempre, toda la historia.
      const desde = q.includes('creado_el >=') ? Date.parse(String(valores[2])) : 0
      const n = new Map<string, number>()
      for (const u of usos) if (Date.parse(u.creado_el) >= desde) n.set(u.tipo, (n.get(u.tipo) ?? 0) + 1)
      return [...n].map(([tipo, cuantos]) => ({ tipo, n: cuantos }))
    }
    return []
  })
})
afterEach(() => vi.unstubAllEnvs())

const AVISO = { ultimoDiaGratis: '2027-03-15', primerDiaEnElPlan: '2027-03-16' }

describe.each([
  { dia: '2027-02-28', aviso: AVISO, enElPlan: false, institutos: '15/3', gratis: true },
  { dia: '2027-03-01', aviso: AVISO, enElPlan: false, institutos: '15/3', gratis: true },
  { dia: '2027-03-16', aviso: null, enElPlan: true, institutos: null, gratis: false },
])('L68-5 · el $dia', ({ dia, aviso, enElPlan, institutos, gratis }) => {
  const hoy = ar(dia)

  it('docente: el aviso de «Hoy» y si sus cursos del instituto cuentan en el plan', async () => {
    expect(avisoDelFinDelPiloto(ENV, hoy)).toEqual(aviso)
    expect(cuentaParaElPlanDeLaDocente({ delInstituto: true }, ENV, hoy)).toBe(enElPlan)
    expect(await cursosSinPlan('doc-1', hoy)).toEqual(enElPlan ? { materias: [], grupos: [] } : { materias: [70], grupos: [80] })
  })

  it('visitante: la línea del piloto en /institutos', () => {
    expect(pilotoHastaParaMostrar(ENV, hoy)).toBe(institutos)
  })

  it('alumna con cuenta, materia del instituto, con lo que practicó en el piloto', async () => {
    const materia = await leerMateriaPersonal('cuenta-1', 7, hoy)
    expect(Boolean(materia?.pilotoGratis)).toBe(gratis)
    // Desde el 16/3 lo gratis de siempre (2 prácticas en total) ya está gastado por lo hecho durante el piloto.
    expect(materia?.acceso.quedan.practica).toBe(gratis ? null : 0)
    expect(materia?.acceso.quedan.diagnostico).toBe(gratis ? null : 1)
    expect(await accesoParaGenerar('cuenta-1', 7, hoy)).toMatchObject({ ajena: false })
  })

  it('invitado del portal (sin cuenta): sin tope del básico no tiene límite en ninguna fecha', async () => {
    m.portalDeLaMateria.mockResolvedValue({ slug: INSTITUTO.slug, nombre: INSTITUTO.nombre })
    const materia = await leerMateriaPersonal('inv-1', 7, hoy, { invitado: true })
    expect(materia?.acceso).toEqual(SIN_LIMITE)
  })
})

describe('L68-5 · con MAESTRIA_BASICO_TOPE=1, el 16/3', () => {
  it('lo practicado del 1 al 15/3, todavía en el piloto, gasta el cupo de marzo', async () => {
    vi.stubEnv('MAESTRIA_BASICO_TOPE', '1')
    const materia = await leerMateriaPersonal('cuenta-1', 7, ar('2027-03-16'))
    expect(materia?.acceso.quedan.practica).toBe(0)
    expect(materia?.acceso.basico?.renuevaEl).toBe('2027-04-01')
  })
})

describe('L68-5 · el link de un curso', () => {
  const finDelPiloto = new Date('2027-03-15T23:59:59.999-03:00')
  it('uno armado en enero sirve el 28/2 y el 1/3, y el 16/3 ya venció', () => {
    const vence = vencimientoDelLinkDeCurso(ENV, ar('2027-01-10'))
    expect(vence).toEqual(finDelPiloto)
    for (const dia of ['2027-02-28', '2027-03-01']) expect(vence > ar(dia)).toBe(true)
    expect(vence < ar('2027-03-16')).toBe(true)
  })
  it('uno armado el 28/2, el 1/3 o el 16/3 dura 30 días: no vence con el piloto', () => {
    for (const dia of ['2027-02-28', '2027-03-01', '2027-03-16']) {
      const vence = vencimientoDelLinkDeCurso(ENV, ar(dia))
      expect(vence > finDelPiloto).toBe(true)
      expect(vence.getTime() - ar(dia).getTime()).toBeGreaterThanOrEqual(29 * 86_400_000)
    }
  })
})
