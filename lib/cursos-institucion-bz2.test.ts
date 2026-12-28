import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => {
  const sqlMock = vi.fn()
  return {
    sqlMock,
    transaction: vi.fn(),
    obtenerPrograma: vi.fn(),
    materiaDelProgramaDe: vi.fn(),
    crearMateriaDelPrograma: vi.fn(),
  }
})
vi.mock('@/lib/db', () => ({ sql: Object.assign((...a: unknown[]) => m.sqlMock(...a), { transaction: (q: unknown) => m.transaction(q) }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/programas-compartidos-server', () => ({ obtenerPrograma: m.obtenerPrograma }))
vi.mock('@/lib/materia-del-programa-server', () => ({ materiaDelProgramaDe: m.materiaDelProgramaDe, crearMateriaDelPrograma: m.crearMateriaDelPrograma }))

import { MAX_CURSOS_ABIERTOS, MAX_MATERIAS_POR_CURSO, CONSENTIMIENTO_CURSO_VERSION } from './cursos-institucion'
import {
  cambiarConsentimientoDelCurso,
  cerrarCurso,
  cerrarCursosDeInstitucion,
  cerrarCursosDeLosProgramas,
  cerrarCursosDelDocente,
  cerrarCursosDelPrograma,
  crearCurso,
  cursoAnteriorDe,
  cursoDelLink,
  NoSePudoComprobarLa076,
  olvidarLa076,
  quitarAlumno,
  renovarLink,
  salir,
  sumarse,
} from './cursos-institucion-server'
import { hashDelToken, nuevoTokenDeInvitacion } from './instituciones'

const valores = (n: number) => m.sqlMock.mock.calls[n].slice(1) as unknown[]
const textos = () => m.sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
/** Responde según lo que se pregunta; la 076 está. `respuestas` busca por un trozo del SQL. */
function base(respuestas: Array<[string, unknown[]]>) {
  m.sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const t = partes.join('?')
    if (t.includes("to_regclass('cursos_institucion')")) return [{ tabla: 'cursos_institucion', columna: 1 }]
    for (const [trozo, r] of respuestas) if (t.includes(trozo)) return r
    return []
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  m.sqlMock.mockReset()
  m.transaction.mockReset()
  m.transaction.mockImplementation(async (consultas: Promise<unknown>[]) => Promise.all(consultas))
  olvidarLa076()
})

describe('BZ2 · crearCurso', () => {
  it('el token vuelve en claro una sola vez y en la base queda solo su hash', async () => {
    base([
      ['SELECT i.slug', [{ slug: 'instituto-demo' }]],
      ['INSERT INTO cursos_institucion', [{ id: 9 }]],
    ])
    const r = await crearCurso('doc-1', 1, 5, '  Análisis I  ')
    expect(r).toMatchObject({ ok: true, id: 9, slug: 'instituto-demo' })
    if (!r.ok) throw new Error('x')
    const i = textos().findIndex((t) => t.includes('INSERT INTO cursos_institucion'))
    expect(valores(i)).toContain(hashDelToken(r.token))
    expect(valores(i)).not.toContain(r.token)
    expect(valores(i)).toContain('Análisis I')
    // 30 días de vigencia
    const vence = new Date(valores(i).find((v) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) as string).getTime()
    expect(Math.round((vence - Date.now()) / 86_400_000)).toBe(30)
  })

  it('exige ser docente del instituto, programa de ESE instituto, Superior y publicado, y el tope, en la misma sentencia', async () => {
    base([
      ['SELECT i.slug', [{ slug: 'a' }]],
      ['INSERT INTO cursos_institucion', [{ id: 1 }]],
    ])
    await crearCurso('doc-1', 1, 5, 'X')
    const t = textos().find((x) => x.includes('INSERT INTO cursos_institucion'))!
    expect(t).toContain("m.rol IN ('docente', 'coordinacion')")
    expect(t).toContain('p.institucion_id = m.institucion_id')
    expect(t).toContain("p.nivel = 'Superior'")
    expect(t).toContain("p.estado = 'publicado'")
    expect(t).toContain('cerrado_el IS NULL')
    const i = textos().findIndex((x) => x.includes('INSERT INTO cursos_institucion'))
    expect(valores(i)).toContain(MAX_CURSOS_ABIERTOS)
  })

  it('quien no es docente de ese instituto: ajeno, y no inserta', async () => {
    base([['SELECT i.slug', []]])
    expect(await crearCurso('otra', 1, 5, 'X')).toEqual({ ok: false, motivo: 'ajeno' })
    expect(textos().some((t) => t.includes('INSERT'))).toBe(false)
  })

  it('un programa de otro instituto (la sentencia no inserta): ajeno, igual que un programa que no existe', async () => {
    base([
      ['SELECT i.slug', [{ slug: 'a' }]],
      ['INSERT INTO cursos_institucion', []],
      ['COUNT(*)::int', [{ n: 2 }]],
    ])
    expect(await crearCurso('doc-1', 1, 99, 'X')).toEqual({ ok: false, motivo: 'ajeno' })
  })

  it('el tope de cursos abiertos', async () => {
    base([
      ['SELECT i.slug', [{ slug: 'a' }]],
      ['INSERT INTO cursos_institucion', []],
      ['COUNT(*)::int', [{ n: MAX_CURSOS_ABIERTOS }]],
    ])
    expect(await crearCurso('doc-1', 1, 5, 'X')).toEqual({ ok: false, motivo: 'tope' })
  })

  it('un instituto sin slug no tiene a dónde apuntar el link', async () => {
    base([['SELECT i.slug', [{ slug: null }]]])
    expect(await crearCurso('doc-1', 1, 5, 'X')).toEqual({ ok: false, motivo: 'sin_slug' })
  })

  it('nombre vacío o ids que no existen: ajeno, sin consultar', async () => {
    expect(await crearCurso('doc-1', 1, 5, '   ')).toEqual({ ok: false, motivo: 'ajeno' })
    expect(await crearCurso('doc-1', 1, -5, 'X')).toEqual({ ok: false, motivo: 'ajeno' })
    expect(m.sqlMock).not.toHaveBeenCalled()
  })
})

describe('BZ2 · renovarLink', () => {
  it('pisa el hash y el vencimiento y limpia revocado_el; solo el curso de la docente', async () => {
    base([['UPDATE cursos_institucion c', [{ slug: 'demo' }]]])
    const r = await renovarLink('doc-1', 4)
    expect(r).toMatchObject({ slug: 'demo' })
    const t = textos()[0]
    expect(t).toContain('token_hash =')
    expect(t).toContain('vence_el =')
    expect(t).toContain('revocado_el = NULL')
    expect(t).toContain('c.docente_id =')
    expect(t).toContain('c.cerrado_el IS NULL')
    expect(valores(0)).toContain(hashDelToken(r!.token))
    expect(valores(0)).not.toContain(r!.token)
  })
  it('un curso ajeno o cerrado: null', async () => {
    base([['UPDATE cursos_institucion c', []]])
    expect(await renovarLink('otra', 4)).toBeNull()
    expect(await renovarLink('doc-1', 0)).toBeNull()
  })
})

describe('BZ2 · cerrar y quitar suelta la materia', () => {
  it('cerrarCurso: una transacción que suelta las materias (curso_id NULL, sin consentimiento, retirado_en) y cierra el curso con el link revocado', async () => {
    base([['UPDATE cursos_institucion SET cerrado_el', [{ id: 4 }]]])
    expect(await cerrarCurso('doc-1', 4)).toBe(true)
    expect(m.transaction).toHaveBeenCalledTimes(1)
    const [soltar, cerrar] = textos().filter((t) => t.includes('UPDATE'))
    expect(soltar).toContain('SET curso_id = NULL, compartir_con_profe = FALSE')
    expect(soltar).toContain('retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END')
    expect(soltar).toContain('docente_id =')
    expect(cerrar).toContain('cerrado_el = NOW(), revocado_el = NOW()')
  })
  it('cerrar el curso de otra docente: false', async () => {
    base([['UPDATE cursos_institucion SET cerrado_el', []]])
    expect(await cerrarCurso('otra', 4)).toBe(false)
  })

  it('quitarAlumno: solo a quien comparte, de SU curso abierto; suelta esa materia', async () => {
    base([['UPDATE teacher_programs t', [{ id: 7 }]]])
    expect(await quitarAlumno('doc-1', 4, 7)).toBe(true)
    const t = textos()[0]
    expect(t).toContain('SET curso_id = NULL, compartir_con_profe = FALSE')
    expect(t).toContain('c.docente_id =')
    expect(t).toContain('t.compartir_con_profe = TRUE')
    expect(t).toContain('t.compartido_en > t.retirado_en')
    expect(valores(0)).toEqual([7, 4, 'doc-1'])
  })
  it('quitar a quien no comparte, de otro curso o de otra docente: false (no se confirma que está)', async () => {
    base([['UPDATE teacher_programs t', []]])
    expect(await quitarAlumno('doc-1', 4, 7)).toBe(false)
    expect(await quitarAlumno('doc-1', 0, 7)).toBe(false)
  })

  it('salir: suelta la materia de quien llama', async () => {
    base([['UPDATE teacher_programs', [{ id: 7 }]]])
    expect(await salir('alu-1', 7)).toBe(true)
    expect(textos()[0]).toContain('SET curso_id = NULL, compartir_con_profe = FALSE')
    expect(textos()[0]).toContain('user_id =')
    base([['UPDATE teacher_programs', []]])
    expect(await salir('alu-1', 7)).toBe(false)
  })
})

describe('BZ2 · cursoDelLink', () => {
  const token = nuevoTokenDeInvitacion()
  it('un token sin la forma de los nuestros ni llega a la base', async () => {
    expect(await cursoDelLink('demo', 'basura')).toBeNull()
    expect(await cursoDelLink('demo', undefined)).toBeNull()
    expect(m.sqlMock).not.toHaveBeenCalled()
  })
  it('busca por el HASH y exige vigente, no revocado, no cerrado, docente del instituto y programa que cumple', async () => {
    base([['FROM cursos_institucion c', [{ id: 4, nombre: 'Análisis I', docente_id: 'doc-1', programa_compartido_id: 5, institucion: 'Instituto Demo', docente: 'Ana Docente', programa: 'Análisis Matemático I' }]]])
    expect(await cursoDelLink('demo', token)).toEqual({ id: 4, nombre: 'Análisis I', docenteId: 'doc-1', docente: 'Ana Docente', institucion: 'Instituto Demo', programaId: 5, programa: 'Análisis Matemático I' })
    const t = textos()[0]
    expect(t).toContain('p.nombre AS programa')
    for (const c of ['c.cerrado_el IS NULL', 'c.revocado_el IS NULL', 'c.vence_el > NOW()', "m.rol IN ('docente', 'coordinacion')", 'p.institucion_id = c.institucion_id', "p.nivel = 'Superior'", "p.estado = 'publicado'"]) expect(t).toContain(c)
    expect(t).not.toContain('portal_activo')
    expect(valores(0)).toContain(hashDelToken(token))
    expect(valores(0)).not.toContain(token)
  })
  it('no existe: null', async () => {
    base([])
    expect(await cursoDelLink('demo', token)).toBeNull()
  })
})

describe('BZ2 · sumarse', () => {
  const token = nuevoTokenDeInvitacion()
  const curso = { id: 4, nombre: 'Análisis I', docente_id: 'doc-1', programa_compartido_id: 5, institucion: 'Instituto Demo', docente: 'Ana Docente' }
  beforeEach(() => {
    m.obtenerPrograma.mockResolvedValue({ id: 5, nombre: 'Análisis I' })
    m.materiaDelProgramaDe.mockResolvedValue(70)
  })

  it('un invitado: no hace nada', async () => {
    expect(await sumarse('g1', 'demo', token, true)).toEqual({ ok: false, motivo: 'invitado' })
    expect(m.sqlMock).not.toHaveBeenCalled()
  })
  it('un link inválido: invalido', async () => {
    base([])
    expect(await sumarse('alu-1', 'demo', token)).toEqual({ ok: false, motivo: 'invalido' })
  })
  it('la docente no se suma a su propio curso', async () => {
    base([['FROM cursos_institucion c', [curso]]])
    expect(await sumarse('doc-1', 'demo', token)).toEqual({ ok: false, motivo: 'propio' })
    expect(m.materiaDelProgramaDe).not.toHaveBeenCalled()
  })
  it('fija curso_id y en LA MISMA sentencia apaga el consentimiento (retirado_en si estaba vigente); exige cuenta y cupo', async () => {
    base([
      ['FROM cursos_institucion c', [curso]],
      ['UPDATE teacher_programs t', [{ id: 70 }]],
    ])
    const r = await sumarse('alu-1', 'demo', token)
    expect(r).toEqual({ ok: true, materiaId: 70, cursoId: 4, curso: 'Análisis I', docente: 'Ana Docente', yaEstaba: false })
    const t = textos().find((x) => x.includes('UPDATE teacher_programs t'))!
    expect(t).toContain('SET curso_id =')
    expect(t).toContain('compartir_con_profe = FALSE')
    expect(t).toContain('retirado_en = CASE WHEN t.compartir_con_profe AND (t.retirado_en IS NULL OR t.compartido_en > t.retirado_en) THEN NOW()')
    expect(t).toContain('t.curso_id IS DISTINCT FROM')
    expect(t).toContain("t.status = 'active'")
    expect(t).toContain('u.is_guest = FALSE')
    expect(t).toContain('x.curso_id =')
    expect(m.crearMateriaDelPrograma).not.toHaveBeenCalled()
    const i = textos().findIndex((x) => x.includes('UPDATE teacher_programs t'))
    expect(valores(i)).toContain(MAX_MATERIAS_POR_CURSO)
  })
  it('sin materia activa de ese programa, la crea sin marcar nada (compartir: false)', async () => {
    m.materiaDelProgramaDe.mockResolvedValue(null)
    m.crearMateriaDelPrograma.mockResolvedValue({ id: 71, creada: true })
    base([
      ['FROM cursos_institucion c', [curso]],
      ['UPDATE teacher_programs t', [{ id: 71 }]],
    ])
    expect((await sumarse('alu-1', 'demo', token))).toMatchObject({ ok: true, materiaId: 71 })
    expect(m.crearMateriaDelPrograma).toHaveBeenCalledWith('alu-1', { id: 5, nombre: 'Análisis I' }, { fechaExamen: null, compartir: false })
  })
  it('reabrir el link de un curso en el que ya está: no toca nada (la sentencia no devuelve fila y lo reconoce)', async () => {
    base([
      ['FROM cursos_institucion c', [curso]],
      ['UPDATE teacher_programs t', []],
      ['SELECT curso_id FROM teacher_programs', [{ curso_id: 4 }]],
    ])
    expect(await sumarse('alu-1', 'demo', token)).toMatchObject({ ok: true, yaEstaba: true })
    expect(textos().filter((t) => t.includes('UPDATE')).length).toBe(1)
  })
  it('el curso lleno (200 activas): tope', async () => {
    base([
      ['FROM cursos_institucion c', [curso]],
      ['UPDATE teacher_programs t', []],
      ['SELECT curso_id FROM teacher_programs', [{ curso_id: null }]],
      ['SELECT 1 AS si FROM cursos_institucion', [{ si: 1 }]],
      ['SELECT is_guest FROM users', [{ is_guest: false }]],
    ])
    expect(await sumarse('alu-1', 'demo', token)).toEqual({ ok: false, motivo: 'tope' })
  })
  it('una cuenta que en la base es de invitado: la sentencia no la deja y se lo dice', async () => {
    base([
      ['FROM cursos_institucion c', [curso]],
      ['UPDATE teacher_programs t', []],
      ['SELECT curso_id FROM teacher_programs', [{ curso_id: null }]],
      ['SELECT 1 AS si FROM cursos_institucion', [{ si: 1 }]],
      ['SELECT is_guest FROM users', [{ is_guest: true }]],
    ])
    expect(await sumarse('alu-1', 'demo', token)).toEqual({ ok: false, motivo: 'invitado' })
  })
})

describe('BZ2 · sumarse: el curso se cierra o se renueva en el medio', () => {
  const token = nuevoTokenDeInvitacion()
  const curso = { id: 4, nombre: 'Análisis I', docente_id: 'doc-1', programa_compartido_id: 5, institucion: 'Instituto Demo', docente: 'Ana Docente' }
  beforeEach(() => {
    m.obtenerPrograma.mockResolvedValue({ id: 5 })
    m.materiaDelProgramaDe.mockResolvedValue(null)
    m.crearMateriaDelPrograma.mockResolvedValue({ id: 71, creada: true })
  })
  it('la sentencia exige el curso todavía abierto (no cerrado, no revocado, no vencido)', async () => {
    base([['FROM cursos_institucion c', [curso]], ['UPDATE teacher_programs t', [{ id: 71 }]]])
    await sumarse('alu-1', 'demo', token)
    const t = textos().find((x) => x.includes('UPDATE teacher_programs t'))!
    expect(t).toContain('k.cerrado_el IS NULL AND k.revocado_el IS NULL AND k.vence_el > NOW()')
  })
  it('si el curso se cerró después de crear la materia, la materia nueva se borra (sin resultados) y no queda huérfana', async () => {
    base([
      ['FROM cursos_institucion c', [curso]],
      ['UPDATE teacher_programs t', []],
      ['SELECT curso_id FROM teacher_programs', [{ curso_id: null }]],
      ['SELECT 1 AS si FROM cursos_institucion', []],
    ])
    expect(await sumarse('alu-1', 'demo', token)).toEqual({ ok: false, motivo: 'invalido' })
    const i = textos().findIndex((x) => x.includes('DELETE FROM teacher_programs'))
    expect(i).toBeGreaterThan(-1)
    expect(textos()[i]).toContain('NOT EXISTS (SELECT 1 FROM autodidacta_resultados')
    expect(textos()[i]).toContain('curso_id IS NULL')
    expect(valores(i)).toEqual([71, 'alu-1'])
  })
  it('una materia que ya existía no se borra nunca', async () => {
    m.materiaDelProgramaDe.mockResolvedValue(70)
    base([
      ['FROM cursos_institucion c', [curso]],
      ['UPDATE teacher_programs t', []],
      ['SELECT curso_id FROM teacher_programs', [{ curso_id: null }]],
      ['SELECT 1 AS si FROM cursos_institucion', []],
    ])
    await sumarse('alu-1', 'demo', token)
    expect(textos().some((x) => x.includes('DELETE'))).toBe(false)
  })
  it('cursoAnteriorDe: el nombre del otro curso abierto de esa materia', async () => {
    base([['JOIN cursos_institucion c', [{ nombre: 'Análisis I, comisión A' }]]])
    expect(await cursoAnteriorDe('alu-1', 5, 4)).toBe('Análisis I, comisión A')
    expect(textos()[0]).toContain('t.curso_id <> ')
    expect(await cursoAnteriorDe('alu-1', 0, 4)).toBeNull()
  })
})

describe('BZ2 · cambiarConsentimientoDelCurso (hacia la docente)', () => {
  it('la sentencia lleva el marcador, exige el curso de la materia abierto y guarda la versión del texto', async () => {
    base([['/* curso-destinatario */', [{ compartir_con_profe: true, compartido_en: '2026-12-20T10:00:00Z', retirado_en: null, curso_id: 4 }]]])
    expect(await cambiarConsentimientoDelCurso('alu-1', 70, true)).toEqual({ compartir: true, compartidoEn: '2026-12-20T10:00:00.000Z', retiradoEn: null })
    const t = textos()[0]
    expect(t).toContain('teacher_programs.curso_id = c.id')
    expect(t).toContain('c.cerrado_el IS NULL')
    expect(t).toContain('user_id =')
    expect(valores(0)).toContain(CONSENTIMIENTO_CURSO_VERSION)
  })
  it('al desmarcar, retirado_en queda con la fecha si estaba marcado', async () => {
    base([['/* curso-destinatario */', [{ compartir_con_profe: false, compartido_en: null, retiradoEn: null }]]])
    await cambiarConsentimientoDelCurso('alu-1', 70, false)
    expect(textos()[0]).toContain('retirado_en = CASE WHEN ')
    expect(textos()[0]).toContain('WHEN compartir_con_profe THEN NOW() ELSE retirado_en END')
  })
  it('una materia sin curso o con el curso cerrado (la sentencia no actualiza): sin_curso, y no prende nada', async () => {
    base([
      ['/* curso-destinatario */', []],
      ['SELECT 1 FROM teacher_programs', [{ '?column?': 1 }]],
    ])
    expect(await cambiarConsentimientoDelCurso('alu-1', 70, true)).toBe('sin_curso')
  })
  it('una materia ajena: ajena', async () => {
    base([
      ['/* curso-destinatario */', []],
      ['SELECT 1 FROM teacher_programs', []],
    ])
    expect(await cambiarConsentimientoDelCurso('otra', 70, true)).toBe('ajena')
  })
})

describe('BZ2 · cerrar cursos en bloque', () => {
  it('cerrarCursosDelPrograma: sin la 076 no hace nada (válvula)', async () => {
    m.sqlMock.mockResolvedValue([{ tabla: null, columna: null }])
    expect(await cerrarCursosDelPrograma(5)).toBe(0)
    expect(m.transaction).not.toHaveBeenCalled()
  })
  it('con la 076: una transacción; solo cierra los que YA NO cumplen (instituto, Superior, publicado)', async () => {
    base([['UPDATE cursos_institucion c', [{ id: 4 }, { id: 5 }]]])
    expect(await cerrarCursosDelPrograma(5)).toBe(2)
    expect(m.transaction).toHaveBeenCalledTimes(1)
    const ts = textos().filter((t) => t.includes('UPDATE'))
    expect(ts).toHaveLength(2)
    for (const t of ts) {
      expect(t).toContain('NOT EXISTS')
      expect(t).toContain("p.nivel = 'Superior'")
      expect(t).toContain("p.estado = 'publicado'")
      expect(t).toContain('p.institucion_id = c.institucion_id')
    }
    expect(ts[0]).toContain('SET curso_id = NULL, compartir_con_profe = FALSE')
  })
  it('sin ids válidos no consulta', async () => {
    expect(await cerrarCursosDeLosProgramas([])).toBe(0)
    expect(await cerrarCursosDeLosProgramas([0, -1, 1.5])).toBe(0)
    expect(m.sqlMock).not.toHaveBeenCalled()
  })
  it('del docente y del instituto: sueltan todas las materias y cierran, en una transacción', async () => {
    base([['UPDATE cursos_institucion SET', [{ id: 1 }]]])
    expect(await cerrarCursosDelDocente('doc-1')).toBe(1)
    expect(await cerrarCursosDeInstitucion(1)).toBe(1)
    expect(m.transaction).toHaveBeenCalledTimes(2)
    for (const t of textos().filter((x) => x.includes('UPDATE teacher_programs'))) expect(t).toContain('SET curso_id = NULL, compartir_con_profe = FALSE')
  })
  it('si no se pudo comprobar la 076 (red), LANZA en vez de decir «0 cursos»: quien llama lo reporta', async () => {
    m.sqlMock.mockRejectedValue(new Error('red caída'))
    await expect(cerrarCursosDelPrograma(5)).rejects.toBeInstanceOf(NoSePudoComprobarLa076)
    olvidarLa076()
    await expect(cerrarCursosDelDocente('doc-1')).rejects.toBeInstanceOf(NoSePudoComprobarLa076)
    olvidarLa076()
    await expect(cerrarCursosDeInstitucion(1)).rejects.toBeInstanceOf(NoSePudoComprobarLa076)
    expect(m.transaction).not.toHaveBeenCalled()
  })
  it('sin la 076 tampoco', async () => {
    m.sqlMock.mockResolvedValue([{ tabla: null, columna: null }])
    expect(await cerrarCursosDelDocente('doc-1')).toBe(0)
    expect(await cerrarCursosDeInstitucion(1)).toBe(0)
    expect(m.transaction).not.toHaveBeenCalled()
  })
})

describe('BZ2 · el token no se loguea', () => {
  it('ni el servidor ni las rutas de cursos llaman a console ni le pasan el token a captureRouteFailure', () => {
    const archivos = [
      'lib/cursos-institucion-server.ts',
      'app/api/teacher/institucion/cursos/route.ts',
      'app/api/teacher/institucion/cursos/[id]/route.ts',
      'app/api/i/[slug]/cursos/route.ts',
      'app/(portal)/i/[slug]/c/[token]/page.tsx',
      'components/portal/sumarse-al-curso.tsx',
    ]
    for (const a of archivos) {
      const f = readFileSync(join(process.cwd(), a), 'utf8')
      expect(f, a).not.toMatch(/console\./)
      for (const llamada of f.match(/captureRouteFailure\([^)]*\)/g) ?? []) expect(llamada, a).not.toMatch(/token/i)
    }
  })
})
