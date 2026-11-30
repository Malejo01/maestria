/**
 * AJ1 · evaluador externo: exportar a ciegas, importar hallazgos y puntuar la calibración igual que con Claude.
 */
import { describe, expect, it } from 'vitest'
import { personaById } from '../../../lib/qa/personas'
import type { CalibrationCase } from '../../../lib/qa/calibration'
import { agruparPorPersona, calibrarPersona, exportarCalibracionCiega, leerFixture } from './calibracion-run'
import { armarArchivoCiego, aliasDePersona, leerArchivosImportados, leerHallazgosImportados, nombreArchivoCiego, personaIdDesdeAlias, type ArchivoCiego } from './externo'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { groundTruthSimulado, generarSimulado } from './simulado'

const fixture = leerFixture()
const grupos = agruparPorPersona(fixture.cases)
const SUPERIOR = 'superior-matematica-sistemas'
const casos = grupos.get(SUPERIOR) as CalibrationCase[]
const gt = async (id: string, materia: string) => groundTruthSimulado(personaById(id), materia)

const opciones = (total: number) => ({
  personaPorId: personaById,
  cantidadDePreguntas: () => total,
})

/** Un evaluador externo «bueno»: marca lo que el fixture sabe malo (lo copia de `expected`, sólo en el test). */
function respuestaDelBueno(archivo: ArchivoCiego): ArchivoCiego {
  const findings = casos.flatMap((c, i) =>
    c.expected && c.expected.dimension !== 'higiene_formato'
      ? [{ dimension: c.expected.dimension as 'adecuacion_programa', severity: c.expected.minSeverity, questionIndex: i, justification: 'Fuera de programa.' }]
      : []
  )
  return { ...archivo, findings, summary: 'Cuatro ejes ajenos al programa.' }
}

describe('exportar a ciegas', () => {
  it('el JSON de calibración no lleva defectos esperados, notas ni hallazgos del lint', async () => {
    const archivo = await exportarCalibracionCiega(SUPERIOR, casos, gt)
    const texto = JSON.stringify(archivo)
    expect(archivo.tipo).toBe('calibracion')
    expect(archivo.preguntas).toHaveLength(casos.length)
    expect(archivo.findings).toEqual([])
    for (const prohibido of ['expected', 'mustNotFlag', 'minSeverity', 'provenance', '"note"']) {
      expect(texto).not.toContain(prohibido)
    }
    // Ninguna nota del fixture se filtra.
    for (const c of casos) expect(texto).not.toContain(c.note)
    // Lleva la rúbrica de las dimensiones de la persona (Superior suma situacion_profesional).
    expect(archivo.dimensiones.map((d) => d.id)).toContain('situacion_profesional')
    expect(archivo.programa).toContain('PROGRAMA')
  })

  it('el nombre de archivo distingue calibración de corrida', () => {
    expect(nombreArchivoCiego('secundario-historia', 'corrida')).toBe('secundario-historia.ciego.json')
    expect(nombreArchivoCiego(SUPERIOR, 'calibracion')).toBe(`calibracion-${aliasDePersona(SUPERIOR)}.ciego.json`)
  })

  it('el de una corrida lleva materia y cuestionario de cada pregunta, y copia las preguntas', () => {
    const persona = personaById('primario-docente-multimateria')
    const preguntas = generarSimulado(persona, 'Matemática', 0, 3)
    const a = armarArchivoCiego({
      persona,
      tipo: 'corrida',
      materias: ['Matemática'],
      programa: 'P',
      preguntas,
      materiaDeCadaPregunta: ['Matemática', 'Matemática', 'Matemática'],
      cuestionarioDeCadaPregunta: [1, 1, 1],
    })
    preguntas[0].question = 'MUTADA'
    expect(a.preguntas[0].question).not.toBe('MUTADA')
    expect(a.cuestionarioDeCadaPregunta).toEqual([1, 1, 1])
    expect(a.dimensiones.map((d) => d.id)).not.toContain('situacion_profesional')
  })
})

describe('importar hallazgos', () => {
  it('ida y vuelta por JSON: los hallazgos entran como source model', async () => {
    const enviado = await exportarCalibracionCiega(SUPERIOR, casos, gt)
    const devuelto = JSON.parse(JSON.stringify(respuestaDelBueno(enviado)))
    const [h] = leerHallazgosImportados(devuelto, opciones(casos.length))
    expect(h.persona).toBe(SUPERIOR)
    expect(h.findings.length).toBeGreaterThan(0)
    expect(h.findings.every((f) => f.source === 'model')).toBe(true)
    expect(h.descartados).toBe(0)
    expect(h.summary).toContain('ejes')
  })

  it('acepta una lista de archivos y un mapa por persona', () => {
    const f = { dimension: 'adecuacion_nivel', severity: 'minor', questionIndex: 0, justification: 'x' }
    const lista = leerHallazgosImportados([{ persona: 'secundario-lengua', findings: [f], summary: 's' }], opciones(2))
    expect(lista[0].persona).toBe('secundario-lengua')
    const mapa = leerHallazgosImportados({ 'secundario-historia': { findings: [f], summary: 's' } }, opciones(2))
    expect(mapa[0].persona).toBe('secundario-historia')
  })

  it('descarta y cuenta lo que no se puede atribuir: índice inexistente y dimensión que no aplica', () => {
    const [h] = leerHallazgosImportados(
      {
        persona: 'secundario-lengua',
        findings: [
          { dimension: 'adecuacion_nivel', severity: 'major', questionIndex: 1, justification: 'ok' },
          { dimension: 'adecuacion_nivel', severity: 'major', questionIndex: 7, justification: 'fuera de rango' },
          { dimension: 'situacion_profesional', severity: 'major', questionIndex: 0, justification: 'no es Superior' },
        ],
        summary: '',
      },
      opciones(3)
    )
    expect(h.findings).toHaveLength(1)
    expect(h.descartados).toBe(2)
  })

  it('formato inválido o sin persona: error claro', () => {
    expect(() => leerHallazgosImportados({ persona: 'secundario-lengua', findings: [{ dimension: 'inventada', severity: 'major', questionIndex: 0, justification: 'x' }] }, opciones(1))).toThrow(/formato/)
    expect(() => leerHallazgosImportados({ findings: [], summary: '' }, opciones(1))).toThrow(/persona/)
    expect(() => leerHallazgosImportados('hola', opciones(1))).toThrow()
  })
})

describe('la calibración puntúa con hallazgos importados igual que con el modelo', () => {
  const externos = (findings: ReturnType<typeof leerHallazgosImportados>[number]['findings']) => ({ findings, summary: 'externo', evaluador: 'agente-de-prueba' })
  const deps = (e: ReturnType<typeof externos>) => ({ groundTruth: gt, externos: e })

  it('un evaluador que marca lo que corresponde y calla en lo demás: el gate pasa', async () => {
    const archivo = respuestaDelBueno(await exportarCalibracionCiega(SUPERIOR, casos, gt))
    const [h] = leerHallazgosImportados(archivo, opciones(casos.length))
    const r = await calibrarPersona(SUPERIOR, casos, deps(externos(h.findings)))
    expect(r.evaluador).toBe('externo')
    expect(r.score.recallReal).toBe(1)
    expect(r.score.precisionReal).toBe(1)
    expect(r.passed).toBe(true)
    expect(r.reporte.model).toBe('externo:agente-de-prueba')
  })

  it('un evaluador que no ve nada: el gate NO pasa por recall', async () => {
    const r = await calibrarPersona(SUPERIOR, casos, deps(externos([])))
    expect(r.passed).toBe(false)
    expect(r.gate.reasons.join(' ')).toMatch(/Recall real/)
  })

  it('un evaluador que marca critical en todo: el gate NO pasa por precisión (los casos que exigen silencio)', async () => {
    const todo = casos.flatMap((_, i) =>
      (['correccion_disciplinar', 'adecuacion_programa', 'calidad_distractores'] as const).map((dimension) => ({
        dimension,
        severity: 'critical' as const,
        questionIndex: i,
        justification: 'todo mal',
        source: 'model' as const,
      }))
    )
    const r = await calibrarPersona(SUPERIOR, casos, deps(externos(todo)))
    expect(r.passed).toBe(false)
    expect(r.score.precisionReal).toBeLessThan(0.9)
  })

  it('la persona de control pasa si calla donde la pregunta es válida, sin exigir casos malos', async () => {
    const control = grupos.get('control-secundario-matematica') as CalibrationCase[]
    const ok = await calibrarPersona('control-secundario-matematica', control, deps(externos([])))
    expect(ok.passed).toBe(true)
    const ruidoso = await calibrarPersona(
      'control-secundario-matematica',
      control,
      deps(externos([{ dimension: 'adecuacion_programa', severity: 'critical', questionIndex: 0, justification: 'fuera', source: 'model' }]))
    )
    expect(ruidoso.passed).toBe(false)
  })
})

describe('el export de calibración no delata al control', () => {
  const CONTROL = 'control-secundario-matematica'

  it('ni el id, ni el label, ni el nombre de archivo, ni ninguna parte del JSON dicen «control»', async () => {
    for (const id of [SUPERIOR, CONTROL]) {
      const archivo = await exportarCalibracionCiega(id, grupos.get(id) as CalibrationCase[], gt)
      expect(archivo.persona).toBe(aliasDePersona(id))
      expect(archivo.label).not.toMatch(/control|calibraci/i)
      expect(nombreArchivoCiego(id, 'calibracion')).not.toMatch(/control/i)
      expect(JSON.stringify({ ...archivo, perfilDelEvaluador: '' })).not.toMatch(/control/i)
    }
  })

  it('el alias no se deduce del id y la importación lo mapea de vuelta', () => {
    expect(aliasDePersona(CONTROL)).not.toContain('control')
    expect(aliasDePersona(CONTROL)).not.toBe(aliasDePersona(SUPERIOR))
    expect(personaIdDesdeAlias(aliasDePersona(CONTROL))).toBe(CONTROL)
    expect(personaIdDesdeAlias(CONTROL)).toBe(CONTROL)
    const [h] = leerHallazgosImportados({ persona: aliasDePersona(CONTROL), findings: [], summary: 'sin hallazgos' }, opciones(3))
    expect(h.persona).toBe(CONTROL)
  })

  it('ida y vuelta completa con alias: el control calla y pasa', async () => {
    const control = grupos.get(CONTROL) as CalibrationCase[]
    const enviado = await exportarCalibracionCiega(CONTROL, control, gt)
    const [h] = leerHallazgosImportados({ ...enviado, summary: 'Todo en programa.' }, opciones(control.length))
    const r = await calibrarPersona(CONTROL, control, { groundTruth: gt, externos: { findings: h.findings, summary: h.summary, evaluador: 'x' } })
    expect(r.passed).toBe(true)
  })
})

describe('validaciones de la importación', () => {
  const f = { dimension: 'adecuacion_nivel', severity: 'minor', questionIndex: 0, justification: 'x' }
  const archivo = (extra: object = {}) => ({ persona: 'secundario-lengua', tipo: 'corrida', preguntas: [{}, {}], findings: [f], summary: 's', ...extra })
  const op = (tipoEsperado?: 'corrida' | 'calibracion') => ({ personaPorId: personaById, cantidadDePreguntas: () => 2, tipoEsperado })

  it('no mezcla calibración con corrida', () => {
    expect(() => leerHallazgosImportados(archivo({ tipo: 'calibracion' }), op('corrida'))).toThrow(/tipo "calibracion"/)
    expect(() => leerHallazgosImportados(archivo(), op('calibracion'))).toThrow(/tipo "corrida"/)
    expect(leerHallazgosImportados(archivo(), op('corrida'))).toHaveLength(1)
  })

  it('los arreglos paralelos tienen el largo de las preguntas', () => {
    expect(() => leerHallazgosImportados(archivo({ materiaDeCadaPregunta: ['M'] }), op())).toThrow(/materiaDeCadaPregunta/)
    expect(() => leerHallazgosImportados(archivo({ cuestionarioDeCadaPregunta: [1, 1, 1] }), op())).toThrow(/cuestionarioDeCadaPregunta/)
    expect(leerHallazgosImportados(archivo({ materiaDeCadaPregunta: ['M', 'M'] }), op())).toHaveLength(1)
  })

  it('un archivo con otra cantidad de preguntas que la esperada no es el que se exportó', () => {
    expect(() => leerHallazgosImportados(archivo({ preguntas: [{}] }), op())).toThrow(/no es el que se exportó/)
  })

  it('findings y summary vacíos: archivo sin completar; con summary y sin findings es válido', () => {
    expect(() => leerHallazgosImportados(archivo({ findings: [], summary: '  ' }), op())).toThrow(/no está completado/)
    expect(leerHallazgosImportados(archivo({ findings: [], summary: 'Sin defectos.' }), op())).toHaveLength(1)
  })

  it('dos archivos de la misma persona: error', () => {
    expect(() => leerHallazgosImportados([archivo(), archivo()], op())).toThrow(/más de un archivo/)
  })

  it('de una carpeta sólo toma *.ciego.json / *.hallazgos.json del tipo pedido', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ciego-'))
    const w = (n: string, persona: string) => writeFileSync(join(dir, n), JSON.stringify({ persona }))
    w('a.ciego.json', 'a')
    w('b.hallazgos.json', 'b')
    w('calibracion-c.ciego.json', 'c')
    w('notas.json', 'x')
    w('config.json', 'y')
    const nombres = (tipo: 'corrida' | 'calibracion') => (leerArchivosImportados(dir, tipo) as { persona: string }[]).map((o) => o.persona).sort()
    expect(nombres('corrida')).toEqual(['a', 'b'])
    expect(nombres('calibracion')).toEqual(['c'])
    expect(() => leerArchivosImportados(mkdtempSync(join(tmpdir(), 'vacio-')))).toThrow(/No hay archivos/)
  })
})
