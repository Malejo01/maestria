import { describe, expect, it } from 'vitest'
import {
  alumnosDeLosRegistros, calcular, entornoDeLaMedicion, esFase, exigirSinGoogle, exigirVariablesDeAnthropic, invitadosDeLaFase, mediana, NOMBRE_DE_LA_FASE_EN_EL_INVITADO,
  ENDPOINTS_DE_GENERACION, filaDeMateria, materiasPedidas, origenDeLaSesion, saldoDeLaFase, sesionCuenta, sesionesDe, sesionesFaltantes, siguienteNDeLosNombres, temasFlojos, TOPES_USD, type Alumno, type BancoDeMateria, type RegistroDeSesion,
} from './com2h-medicion'
import { bancosDeLosLotes, calcularDe, informeMarkdown, type DatosDelResumen, type LoteDelBanco } from './com2h-resumen'
import { esInvitadoDeCom2h, exigirStaging, limpiarInvitados, PREFIJO_DE_COM2H, quiereBorrar } from './com2h-limpiar'

const A = (userId: string, fase: Alumno['fase'], slug: Alumno['slug'], usd: number): Alumno => ({ userId, fase, slug, usd })
const B = (slug: BancoDeMateria['slug'], usd: number): BancoDeMateria => ({ slug, usd, lotes: 1, preguntasNuevas: 100, descartadas: 5 })
const cerca = (x: number | null, y: number) => expect(x as number).toBeCloseTo(y, 6)

describe('COM2h · la cuenta del plan', () => {
  // Análisis: antes 0,13; directo 0,0100; banco 0,75 → amortizado con A=30 0,025 → después 0,035 = 26,9 % (no pasa); con banco 0,5 → 0,0267 → 0,0367/0,13 = 28 %…
  it('antes = promedio entre invitados; directo = promedio sin el intenso; amortizado = banco / A', () => {
    const r = calcular(
      [A('a1', 'antes', 'demoanali1', 0.1), A('a2', 'antes', 'demoanali1', 0.2), A('d1', 'despues', 'demoanali1', 0.01), A('d2', 'despues', 'demoanali1', 0.03), A('i1', 'intenso', 'demoanali1', 0.5)],
      [B('demoanali1', 0.6)],
    )
    const f = r.filas[0]
    cerca(f.antes, 0.15)
    cerca(f.directo, 0.02) // el intenso NO entra en lo directo
    expect(f.nAntes).toBe(2)
    expect(f.nDespues).toBe(2)
    cerca(f.pctDirecto, (0.02 / 0.15) * 100)
    expect(f.porA.map((x) => x.a)).toEqual([10, 30, 90])
    cerca(f.porA[0].amortizado, 0.06)
    cerca(f.porA[1].amortizado, 0.02)
    cerca(f.porA[2].amortizado, 0.6 / 90)
    cerca(f.porA[1].despues, 0.04)
    cerca(f.porA[1].pctDeAntes, (0.04 / 0.15) * 100)
  })

  it('el veredicto es el de la regla: <= 25 % total y <= 10 % directo, con A = 30', () => {
    const alumnos = [A('a1', 'antes', 'demoanali1', 0.13), A('a2', 'antes', 'democssoc', 0.13), A('d1', 'despues', 'demoanali1', 0.01), A('d2', 'despues', 'democssoc', 0.01)]
    // banco 0,6 por materia: 0,02 amortizado + 0,01 = 0,03 → 23,1 % de 0,13 y directo 7,7 %: pasa.
    const pasa = calcular(alumnos, [B('demoanali1', 0.6), B('democssoc', 0.6)])
    expect(pasa.veredicto).toBe('pasa')
    cerca(pasa.veredictoGlobal.totalPct, (0.03 / 0.13) * 100)
    // banco 1,2 por materia: 0,04 + 0,01 = 0,05 → 38 %: no pasa por el total, aunque lo directo (7,7 %) sí.
    const noPasa = calcular(alumnos, [B('demoanali1', 1.2), B('democssoc', 1.2)])
    expect(noPasa.veredicto).toBe('no_pasa')
    expect(noPasa.veredictoGlobal.directoPct as number).toBeLessThanOrEqual(10)
  })

  it('el límite es inclusivo: justo 25 % y justo 10 % pasan', () => {
    const alumnos = [A('a', 'antes', 'demoanali1', 1), A('a2', 'antes', 'democssoc', 1), A('d', 'despues', 'demoanali1', 0.1), A('d2', 'despues', 'democssoc', 0.1)]
    // directo 0,1 (10 %) + banco 4,5 / 30 = 0,15 → 0,25 (25 %).
    const r = calcular(alumnos, [B('demoanali1', 4.5), B('democssoc', 4.5)])
    expect(r.veredicto).toBe('pasa')
    const apenasMas = calcular(alumnos, [B('demoanali1', 4.6), B('democssoc', 4.6)])
    expect(apenasMas.veredicto).toBe('no_pasa')
  })

  it('lo directo pasado del 10 % no pasa aunque el total esté bajo el 25 %', () => {
    const alumnos = [A('a', 'antes', 'demoanali1', 1), A('a2', 'antes', 'democssoc', 1), A('d', 'despues', 'demoanali1', 0.12), A('d2', 'despues', 'democssoc', 0.12)]
    const r = calcular(alumnos, [B('demoanali1', 0), B('democssoc', 0)])
    cerca(r.veredictoGlobal.totalPct, 12)
    expect(r.veredicto).toBe('no_pasa')
  })

  it('una materia que falla tira el veredicto aunque el promedio pase', () => {
    const alumnos = [A('a', 'antes', 'demoanali1', 1), A('a2', 'antes', 'democssoc', 1), A('d', 'despues', 'demoanali1', 0.01), A('d2', 'despues', 'democssoc', 0.2)]
    const r = calcular(alumnos, [B('demoanali1', 0), B('democssoc', 0)])
    expect(r.veredictoPorMateria.demoanali1.veredicto).toBe('pasa')
    expect(r.veredictoPorMateria.democssoc.veredicto).toBe('no_pasa')
    expect(r.veredicto).toBe('no_pasa')
  })

  it('sin «antes» (cero) o sin «después» no hay veredicto: sin_datos, no un pasa', () => {
    expect(calcular([A('d', 'despues', 'demoanali1', 0.01)], []).veredicto).toBe('sin_datos')
    expect(calcular([A('a', 'antes', 'demoanali1', 0.1)], []).veredicto).toBe('sin_datos')
    const cero = calcular([A('a', 'antes', 'demoanali1', 0), A('a2', 'antes', 'democssoc', 0), A('d', 'despues', 'demoanali1', 0), A('d2', 'despues', 'democssoc', 0)], [])
    expect(cero.veredicto).toBe('sin_datos')
    expect(cero.filas[0].pctDirecto).toBeNull()
  })

  it('el costo del invitado es el de ai_usage_log; sin filas en la base (ya limpiado) cae a la suma de sus JSON y lo avisa', () => {
    const reg = (user_id: string, usd: number): RegistroDeSesion => ({ fase: 'antes', slug: 'demoanali1', materia: 'Análisis Matemático I', sesion: 'diagnostico', user_id, nombre: 'x', usd, filas: 1, ttfq_ms: 1000, origen: 'ia', servidas_nuevas: 0, preguntas_respondidas: 10, stock_antes: null, empezo: '', termino: '', notas: [] })
    const { alumnos, sinBase } = alumnosDeLosRegistros([reg('u1', 0.01), reg('u1', 0.02), reg('u2', 0.5)], new Map([['u1', 0.1]]))
    expect(alumnos.find((a) => a.userId === 'u1')?.usd).toBe(0.1)
    expect(alumnos.find((a) => a.userId === 'u2')?.usd).toBe(0.5)
    expect(sinBase).toEqual(['u2'])
  })

  it('mediana', () => {
    expect(mediana([])).toBe(0)
    expect(mediana([3, 1, 2])).toBe(2)
    expect(mediana([1, 2, 3, 4])).toBe(2.5)
  })
})

describe('COM2h · topes, sesiones y origen', () => {
  it('los topes: antes 0,6 · después 0,4 · el intenso dentro de los 0,4', () => {
    expect(TOPES_USD).toEqual({ antes: 0.6, despues: 0.4, intenso: 0.4 })
    expect(saldoDeLaFase('antes', { antes: 0.59, despues: 9 }).ok).toBe(true)
    expect(saldoDeLaFase('antes', { antes: 0.6 }).ok).toBe(false)
    // «después» e «intenso» suman juntos contra los mismos 0,4.
    expect(saldoDeLaFase('despues', { despues: 0.3, intenso: 0.1 }).ok).toBe(false)
    expect(saldoDeLaFase('intenso', { despues: 0.3, intenso: 0.05 })).toEqual({ gastado: 0.35, tope: 0.4, ok: true })
    // «antes» no suma contra «después»: no se toma plata de otra parte.
    expect(saldoDeLaFase('despues', { antes: 0.59, despues: 0 }).ok).toBe(true)
  })

  it('quiénes entran y qué hacen', () => {
    expect(invitadosDeLaFase('antes').map((i) => i.slug)).toEqual(['demoanali1', 'democssoc'])
    expect(invitadosDeLaFase('despues').map((i) => i.slug)).toEqual(['demoanali1', 'demoanali1', 'democssoc', 'democssoc'])
    expect(invitadosDeLaFase('intenso')).toHaveLength(1)
    expect(sesionesDe('antes')).toEqual(['diagnostico', 'unidad-1', 'unidad-2', 'unidad-3', 'lo-flojo'])
    expect(sesionesDe('intenso')).toEqual(['intenso-1', 'intenso-2', 'intenso-3'])
    expect(NOMBRE_DE_LA_FASE_EN_EL_INVITADO('despues', 3)).toBe('stg-com2h-despues-3')
    expect(esFase('antes')).toBe(true)
    expect(esFase(undefined)).toBe(false)
    expect(esFase('otra')).toBe(false)
  })

  it('«lo flojo»: los 3 temas con menos aciertos; con menos de 3 con datos, los que hay', () => {
    const t = (tema: string, correctas: number, total: number) => ({ tema, correctas, total })
    expect(temasFlojos([t('A', 2, 2), t('B', 0, 2), t('C', 1, 2), t('D', 0, 1), t('E', 1, 1)])).toEqual(['B', 'D', 'C'])
    expect(temasFlojos([t('A', 1, 1), t('B', 0, 1)])).toEqual(['B', 'A'])
    expect(temasFlojos([t('A', 0, 0)])).toEqual([])
    expect(temasFlojos([])).toEqual([])
  })

  it('el origen: banco, IA, mixto o sin preguntas', () => {
    expect(origenDeLaSesion(10, 0)).toBe('banco')
    expect(origenDeLaSesion(6, 2)).toBe('mixto')
    expect(origenDeLaSesion(0, 3)).toBe('ia')
    expect(origenDeLaSesion(0, 0)).toBe('sin_preguntas')
  })

  it('las sesiones que faltan por invitado', () => {
    const reg = (sesion: RegistroDeSesion['sesion'], error?: string): RegistroDeSesion => ({ fase: 'antes', slug: 'demoanali1', materia: 'm', sesion, user_id: 'u1', nombre: 'x', usd: 0, filas: 0, ttfq_ms: null, origen: 'ia', servidas_nuevas: 0, preguntas_respondidas: 0, stock_antes: null, empezo: '', termino: '', notas: [], ...(error ? { error } : {}) })
    expect(sesionesFaltantes([reg('diagnostico'), reg('unidad-1'), reg('unidad-2', 'se cayó')])).toEqual({ u1: ['unidad-2', 'unidad-3', 'lo-flojo'] })
    expect(sesionesFaltantes([])).toEqual({})
  })
})

describe('COM2h · la guardia de modelos', () => {
  it('con los modelos del servidor de staging (Haiku generar, Sonnet verificar) resuelve a Anthropic', async () => {
    const env = entornoDeLaMedicion({ AI_GATEWAY_API_KEY: 'x' })
    expect(env.MAESTRIA_MODELO_GENERAR_CUESTIONARIO).toBe('anthropic/claude-haiku-5-5')
    expect(env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA).toBe('anthropic/claude-sonnet-5-5')
    const r = await exigirSinGoogle(env)
    expect(r).toEqual({ generar: 'claude-haiku-5-5', verificar: 'claude-sonnet-5-5' })
  })
  it('sin ninguna clave de Anthropic ni del gateway, el uso cae a Google y la guardia corta (el servidor haría lo mismo)', async () => {
    await expect(exigirSinGoogle(entornoDeLaMedicion({}))).rejects.toThrow(/Google/)
  })
  it('se niega si generar o verificar son de Google, y no pisa lo ya fijado', async () => {
    const generar = { AI_GATEWAY_API_KEY: 'x', MAESTRIA_MODELO_GENERAR_CUESTIONARIO: 'google/gemini-2.5-flash' }
    expect(() => exigirVariablesDeAnthropic(entornoDeLaMedicion(generar))).toThrow(/Anthropic/)
    await expect(exigirSinGoogle(entornoDeLaMedicion(generar))).rejects.toThrow(/Anthropic|Google/)
    const verificar = { AI_GATEWAY_API_KEY: 'x', MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'google/gemini-2.5-flash' }
    await expect(exigirSinGoogle(entornoDeLaMedicion(verificar))).rejects.toThrow(/Anthropic|Google/)
  })
  it('el respaldo de Google también corta', async () => {
    await expect(exigirSinGoogle(entornoDeLaMedicion({ AI_GATEWAY_API_KEY: 'x', MAESTRIA_MODELO_RESPALDO: 'google/gemini-2.5-flash' }))).rejects.toThrow(/Anthropic|Google/)
  })
})

const REG = (fase: RegistroDeSesion['fase'], slug: RegistroDeSesion['slug'], user_id: string, sesion: RegistroDeSesion['sesion'], extra: Partial<RegistroDeSesion> = {}): RegistroDeSesion => ({
  fase, slug, materia: slug === 'demoanali1' ? 'Análisis Matemático I' : 'Ciencias Sociales y su Didáctica', sesion, user_id, nombre: `stg-com2h-${fase}-1`, usd: 0.01, filas: 3, ttfq_ms: 4000, origen: fase === 'antes' ? 'ia' : 'banco',
  servidas_nuevas: 10, preguntas_respondidas: 10, stock_antes: 100, empezo: '2026-12-22T10:00:00Z', termino: '2026-12-22T10:05:00Z', notas: [], ...extra,
})
/** Todas las sesiones de la fase para un invitado. */
const ENTERO = (fase: RegistroDeSesion['fase'], slug: RegistroDeSesion['slug'], id: string, extra: Partial<RegistroDeSesion> = {}) => sesionesDe(fase).map((s) => REG(fase, slug, id, s, extra))
const LOTE = (slug: LoteDelBanco['slug'], id: number, gastado_usd: number, usd_log = gastado_usd): LoteDelBanco => ({ slug, id, estado: 'terminado', unidad_clave: 'u1', gastado_usd, usd_log, preguntas_nuevas: 40, descartadas: 3 })

describe('COM2h · el resumen en markdown', () => {
  const datos = (): DatosDelResumen => ({
    registros: [...ENTERO('antes', 'demoanali1', 'a1'), ...ENTERO('antes', 'democssoc', 'a2'), ...ENTERO('despues', 'demoanali1', 'd1'), ...ENTERO('despues', 'democssoc', 'd2'), ...ENTERO('intenso', 'demoanali1', 'i1', { origen: 'mixto' })],
    usdDeLaBase: new Map([['a1', 0.13], ['a2', 0.13], ['d1', 0.01], ['d2', 0.01], ['i1', 0.05]]),
    lotes: [LOTE('demoanali1', 1, 0.6), LOTE('democssoc', 2, 0.6)],
    reposicion: { preguntasSumadas: 7 },
    stockPorPrograma: { demoanali1: 135, democssoc: 105 },
    filasDeGoogle: 0,
  })

  it('suma los lotes por materia', () => {
    const b = bancosDeLosLotes([LOTE('demoanali1', 1, 0.2), LOTE('demoanali1', 2, 0.3), LOTE('democssoc', 3, 0.1)])
    expect(b.map((x) => [x.slug, x.usd, x.lotes])).toEqual([['demoanali1', 0.5, 2], ['democssoc', 0.1, 1]])
  })

  it('imprime el veredicto, A = 10, 30 y 90, el banco, la reposición y los topes', () => {
    const md = informeMarkdown(datos())
    expect(calcularDe(datos()).veredicto).toBe('pasa')
    expect(md).toContain('## Veredicto: PASA')
    for (const a of [10, 30, 90]) expect(md).toContain(`A = ${a}: % de antes`)
    expect(md).toContain('Banco (lotes)')
    expect(md).toContain('sumó 7 pregunta(s) al banco por reposición')
    expect(md).toContain('Total de COM2h')
    expect(md).toContain('Ciencias Sociales y su Didáctica')
    expect(md).not.toContain('HAY ')
  })

  it('avisa si hay filas de Google y si el cruce del banco con ai_usage_log no cierra', () => {
    const d = { ...datos(), filasDeGoogle: 2, lotes: [LOTE('demoanali1', 1, 0.6, 0.3), LOTE('democssoc', 2, 0.6)] }
    const md = informeMarkdown(d)
    expect(md).toContain('HAY 2 fila(s)')
    expect(md).toContain('la medición NO vale')
    expect(md).toMatch(/ATENCIÓN: difieren/)
  })

  it('sin lotes ni intenso no se rompe y lo dice', () => {
    const md = informeMarkdown({ ...datos(), lotes: [], registros: datos().registros.filter((r) => r.fase !== 'intenso') })
    expect(md).toContain('No hay lotes')
    expect(md).toContain('No hay invitado intenso')
  })

  it('lista las sesiones que faltan y los errores', () => {
    const d = datos()
    const md = informeMarkdown({ ...d, registros: [...d.registros.filter((r) => !(r.user_id === 'a1' && r.sesion === 'unidad-1')), REG('antes', 'demoanali1', 'a1', 'unidad-1', { error: 'se cortó', preguntas_respondidas: 0 })] })
    expect(md).toContain('le faltan sesiones')
    expect(md).toContain('se cortó')
  })
})

describe('COM2h · el limpiador se niega fuera de staging', () => {
  it('sin --env=staging se niega, con cualquier otro entorno también', () => {
    expect(() => exigirStaging([])).toThrow(/staging/)
    expect(() => exigirStaging(['--borrar'])).toThrow(/--env=staging/)
    expect(() => exigirStaging(['--env=production'])).toThrow(/staging/)
    expect(() => exigirStaging(['--env=staging'])).not.toThrow()
  })
  it('con --env=staging pero una base marcada production o development se niega', () => {
    expect(() => exigirStaging(['--env=staging'], 'production')).toThrow(/La base no es staging \(production\)/)
    expect(() => exigirStaging(['--env=staging'], 'development')).toThrow(/La base no es staging/)
    expect(() => exigirStaging(['--env=staging'], 'staging')).not.toThrow()
  })
  it('sin --borrar es en seco', () => {
    expect(quiereBorrar(['--env=staging'])).toBe(false)
    expect(quiereBorrar(['--env=staging', '--borrar'])).toBe(true)
  })

  it('solo son de la medición los INVITADOS con el prefijo: una cuenta (no invitado) o un nombre parecido no', () => {
    expect(PREFIJO_DE_COM2H).toBe('stg-com2h-')
    expect(esInvitadoDeCom2h({ id: 'g-123', name: 'stg-com2h-antes-1', is_guest: true })).toBe(true)
    expect(esInvitadoDeCom2h({ id: 'stg-com2h-x', name: null, is_guest: true })).toBe(true)
    expect(esInvitadoDeCom2h({ id: 'stg-com2h-antes-1', name: 'stg-com2h-antes-1', is_guest: false })).toBe(false)
    expect(esInvitadoDeCom2h({ id: 'g-1', name: 'stg-com2-antes-1', is_guest: true })).toBe(false)
    expect(esInvitadoDeCom2h({ id: 'stg-user-1', name: 'Docente Prueba AE', is_guest: true })).toBe(false)
  })

  it('el SQL busca solo invitados con el prefijo, borra por id y en seco no borra nada', async () => {
    const llamadas: { texto: string; parametros: unknown[] }[] = []
    const ejecutar = async (texto: string, parametros: unknown[]) => {
      llamadas.push({ texto, parametros })
      if (/^SELECT id, name FROM users/.test(texto)) return [{ id: 'g1', name: 'stg-com2h-antes-1' }, { id: 'g2', name: 'stg-com2h-antes-2' }]
      if (/^SELECT id FROM teacher_programs/.test(texto)) return [{ id: 7 }, { id: 8 }]
      return [{}]
    }
    const seco = await limpiarInvitados(ejecutar, false)
    expect(seco.invitados).toHaveLength(2)
    expect(seco.materias).toEqual([7, 8])
    expect(seco.pasos).toEqual([])
    expect(llamadas.some((l) => /^DELETE/.test(l.texto))).toBe(false)

    llamadas.length = 0
    const real = await limpiarInvitados(ejecutar, true)
    const busqueda = llamadas[0]
    expect(busqueda.texto).toMatch(/is_guest = TRUE/)
    expect(busqueda.parametros).toEqual(['stg-com2h-%'])
    const borrados = llamadas.filter((l) => /^DELETE/.test(l.texto))
    expect(real.pasos.map((p) => p.etiqueta)).toEqual(['quiz_answers', 'quiz_attempts', 'autodidacta_resultados', 'autodidacta_usos', 'teacher_programs', 'users'])
    // Ningún borrado va por patrón: todos por la lista de ids; los de materias y usuarios, además, con is_guest / personal.
    for (const b of borrados) expect(b.texto).not.toMatch(/LIKE/)
    expect(borrados.at(-1)?.texto).toMatch(/DELETE FROM users WHERE id = ANY\(\$1\) AND is_guest = TRUE/)
    expect(borrados.at(-1)?.parametros).toEqual([['g1', 'g2']])
    expect(borrados.find((b) => /teacher_programs/.test(b.texto))?.parametros).toEqual([[7, 8], ['g1', 'g2']])
    // No toca el banco: ninguna de sus tablas.
    expect(borrados.some((b) => /banco_programa|programas_compartidos|ai_usage_log/.test(b.texto))).toBe(false)
  })

  it('sin invitados no borra nada', async () => {
    const llamadas: string[] = []
    const r = await limpiarInvitados(async (texto) => {
      llamadas.push(texto)
      return []
    }, true)
    expect(r.invitados).toEqual([])
    expect(llamadas).toHaveLength(1)
  })
})

describe('COM2h · la corrida real: origen, materias, números y sesiones incompletas', () => {
  it('el origen cuenta los endpoints que de verdad escribe la generación (bucket), no la ruta', () => {
    // app/api/generate-quiz/route.ts: bucket `autodidacta` (portal) o `quiz_generation`; lib/ai-usage.ts: startAiUsage anota el bucket.
    expect([...ENDPOINTS_DE_GENERACION].sort()).toEqual(['autodidacta', 'quiz_generation'])
    expect(ENDPOINTS_DE_GENERACION).not.toContain('/api/generate-quiz')
    expect(ENDPOINTS_DE_GENERACION).not.toContain('verificar_pregunta')
    expect(ENDPOINTS_DE_GENERACION).not.toContain('feedback')
    // Con la cuenta correcta (las filas de generación son >0 en una sesión con IA) ya no da sin_preguntas.
    expect(origenDeLaSesion(0, 1)).toBe('ia')
  })

  it('COM2H_MATERIAS limita las materias; vacío es todas; un slug malo falla', () => {
    expect(materiasPedidas(undefined)).toBeNull()
    expect(materiasPedidas('  ')).toBeNull()
    expect(materiasPedidas('democssoc')).toEqual(['democssoc'])
    expect(materiasPedidas('democssoc, demoanali1,democssoc')).toEqual(['democssoc', 'demoanali1'])
    expect(() => materiasPedidas('democsoc')).toThrow(/no existen/)
    expect(invitadosDeLaFase('antes', ['democssoc']).map((i) => i.slug)).toEqual(['democssoc'])
    expect(invitadosDeLaFase('despues', ['democssoc']).map((i) => i.slug)).toEqual(['democssoc', 'democssoc'])
    expect(invitadosDeLaFase('antes', null)).toHaveLength(2)
  })

  it('el n del invitado sigue al último que exista, no a la cuenta', () => {
    expect(siguienteNDeLosNombres('antes', [])).toBe(1)
    expect(siguienteNDeLosNombres('antes', ['stg-com2h-antes-1'])).toBe(2)
    expect(siguienteNDeLosNombres('antes', ['stg-com2h-antes-1', 'stg-com2h-antes-3'])).toBe(4)
    expect(siguienteNDeLosNombres('antes', ['stg-com2h-despues-9', 'stg-com2h-antes-x', 'otro'])).toBe(1)
    expect(siguienteNDeLosNombres('despues', ['stg-com2h-despues-2', 'stg-com2h-antes-7'])).toBe(3)
  })

  it('una sesión con error cuenta si respondió algo y costó; sin eso, no', () => {
    expect(sesionCuenta({ preguntas_respondidas: 9, usd: 0.1 })).toBe(true)
    expect(sesionCuenta({ error: 'x', preguntas_respondidas: 9, usd: 0.1 })).toBe(true)
    expect(sesionCuenta({ error: 'x', preguntas_respondidas: 0, usd: 0.1 })).toBe(false)
    expect(sesionCuenta({ error: 'x', preguntas_respondidas: 9, usd: 0 })).toBe(false)
    const rs = [...ENTERO('antes', 'demoanali1', 'u1').filter((r) => r.sesion !== 'unidad-3'), REG('antes', 'demoanali1', 'u1', 'unidad-3', { error: 'timeout', preguntas_respondidas: 9 })]
    expect(sesionesFaltantes(rs)).toEqual({})
    expect(alumnosDeLosRegistros(rs, new Map([['u1', 0.3]])).alumnos[0].completo).toBe(true)
  })

  it('el resumen avisa con nota de la sesión con error que cuenta', () => {
    const d = datos2()
    const md = informeMarkdown({ ...d, registros: [...d.registros.filter((r) => !(r.user_id === 'a1' && r.sesion === 'unidad-3')), REG('antes', 'demoanali1', 'a1', 'unidad-3', { error: 'Timeout 20000ms', preguntas_respondidas: 9 })] })
    expect(md).toContain('cuenta en el promedio, con esta nota')
    expect(md).not.toContain('le faltan sesiones')
    expect(md).not.toContain('PARCIAL')
  })

  it('un invitado al que le falta una sesión queda fuera; el costo es solo de los completos', () => {
    const alumnos: Alumno[] = [{ ...A('a1', 'antes', 'demoanali1', 0.3), completo: false }, { ...A('a2', 'antes', 'demoanali1', 0.1), completo: true }, { ...A('a3', 'antes', 'demoanali1', 0.2), completo: true }]
    const f = filaDeMateria('demoanali1', alumnos, undefined)
    cerca(f.antes, 0.15)
    expect(f.nAntes).toBe(2)
    expect(f.excluidosAntes).toBe(1)
    expect(f.parcialAntes).toBe(false)
  })

  it('sin ningún completo: parcial, con las sesiones que hay, sin inventar y sin veredicto', () => {
    const d = datos2()
    const md = informeMarkdown({ ...d, registros: d.registros.filter((r) => !(r.user_id === 'a1' && r.sesion === 'lo-flojo')) })
    expect(md).toContain('Análisis Matemático I, antes: PARCIAL')
    const f = calcularDe({ ...d, registros: d.registros.filter((r) => !(r.user_id === 'a1' && r.sesion === 'lo-flojo')) })
    expect(f.filas[0].parcialAntes).toBe(true)
    cerca(f.filas[0].antes, 0.13) // el de la base, sin extrapolar
    expect(f.veredictoPorMateria.demoanali1.veredicto).toBe('sin_datos')
    expect(f.veredicto).toBe('sin_datos')
  })

  it('el invitado incompleto no arrastra el promedio de la materia si hay otro completo (informe)', () => {
    const d = datos2()
    const extra = [...ENTERO('antes', 'demoanali1', 'a9').filter((r) => r.sesion !== 'lo-flojo')]
    const md = informeMarkdown({ ...d, registros: [...d.registros, ...extra], usdDeLaBase: new Map([...d.usdDeLaBase, ['a9', 5]]) })
    expect(md).toContain('1 invitado(s) incompleto(s) quedan fuera del promedio')
    expect(md).toContain('Al invitado stg-com2h-antes-1 le faltan sesiones: lo-flojo')
    expect(md, 'el informe va al repo público: el nombre, no el id').not.toContain('Al invitado a9')
  })
})

function datos2(): DatosDelResumen {
  return {
    registros: [...ENTERO('antes', 'demoanali1', 'a1'), ...ENTERO('antes', 'democssoc', 'a2'), ...ENTERO('despues', 'demoanali1', 'd1'), ...ENTERO('despues', 'democssoc', 'd2')],
    usdDeLaBase: new Map([['a1', 0.13], ['a2', 0.13], ['d1', 0.01], ['d2', 0.01]]),
    lotes: [LOTE('demoanali1', 1, 0.6), LOTE('democssoc', 2, 0.6)],
    reposicion: { preguntasSumadas: null },
    stockPorPrograma: { demoanali1: 1, democssoc: 1 },
    filasDeGoogle: 0,
  }
}
