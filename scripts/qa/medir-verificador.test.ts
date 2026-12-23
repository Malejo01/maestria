import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { iaSimulada, type EtiquetaAmpliada } from './medir-claves'
import {
  acuerdoEntre,
  armarMuestra,
  calcularMetricas,
  desacuerdos,
  ejecutar,
  ejecutarSoloCoherencia,
  filtrarPorMaterias,
  itemsDeBn2,
  elegir,
  informeMarkdown,
  rutasEn,
  verdadDe,
  type Ctx,
  type Item,
  type Medicion,
  type Verdad,
} from './medir-verificador'

const etiqueta = (o: Partial<EtiquetaAmpliada> = {}): EtiquetaAmpliada => ({ id: 'x', respuesta_del_juez: '', clave_correcta: true, mas_de_una_correcta: false, explicacion_contradice: false, contenido_falso: false, fuera_del_temario: false, nivel_inadecuado: false, nota: '', ...o })
const item = (id: string, o: Partial<Item> = {}, e: Partial<EtiquetaAmpliada> = {}): Item => ({ id, origen: 'claves', materia: 'Matemática', tipo: 'multiple_choice', numerica: false, pregunta: { type: 'multiple_choice', question: 'q' }, etiqueta: etiqueta(e), ...o })
const med = (id: string, estado: Medicion['estado'], causa: Medicion['causa'] = null, o: Partial<Medicion> = {}): Medicion => ({ id, estado, causa, entrada: 1000, salida: 100, ms: 1000, costoUsd: 0.005, ...o })

describe('medir-verificador · la muestra', () => {
  it('elegir es determinista con la misma semilla, respeta el tamaño y el orden', () => {
    const xs = Array.from({ length: 50 }, (_, i) => i)
    const a = elegir(xs, 10, 7)
    expect(a).toHaveLength(10)
    expect(elegir(xs, 10, 7)).toEqual(a)
    expect(elegir(xs, 10, 8)).not.toEqual(a)
    expect([...a].sort((p, q) => p - q)).toEqual(a)
    expect(new Set(a).size).toBe(10)
  })
  it('armarMuestra: todas las malas, buenas hasta completar, y las nuevas', () => {
    const claves = [
      ...Array.from({ length: 6 }, (_, i) => item(`cm${i}`, {}, { clave_correcta: false })),
      item('cd', {}, { mas_de_una_correcta: true }),
      ...Array.from({ length: 73 }, (_, i) => item(`cb${i}`)),
    ]
    const otras = [
      ...Array.from({ length: 8 }, (_, i) => item(`oe${i}`, { origen: 'otras' }, { contenido_falso: true })),
      ...Array.from({ length: 92 }, (_, i) => item(`ob${i}`, { origen: 'otras' })),
    ]
    const nuevas = Array.from({ length: 30 }, (_, i) => item(`n${i}`, { origen: 'nuevo' }))
    const m = armarMuestra(claves, otras, nuevas, 1)
    expect(m).toHaveLength(120)
    expect(m.filter((i) => i.origen === 'claves')).toHaveLength(60)
    expect(m.filter((i) => i.origen === 'claves' && i.etiqueta.clave_correcta === false)).toHaveLength(6)
    expect(m.find((i) => i.id === 'cd')).toBeUndefined()
    expect(m.filter((i) => i.origen === 'otras' && i.etiqueta.contenido_falso)).toHaveLength(8)
    expect(m.filter((i) => i.origen === 'otras')).toHaveLength(30)
    expect(armarMuestra(claves, otras, nuevas, 1).map((i) => i.id)).toEqual(m.map((i) => i.id))
  })
})

describe('medir-verificador · la matriz con números conocidos', () => {
  // 10 preguntas: 2 con clave mal (a, b), 1 con contenido falso (c), 7 buenas (d..j; i y j numéricas).
  const items = [
    item('a', {}, { clave_correcta: false }),
    item('b', {}, { clave_correcta: false }),
    item('c', { materia: 'Historia' }, { contenido_falso: true }),
    item('d'),
    item('e'),
    item('f', { materia: 'Historia' }),
    item('g', { materia: 'Historia' }),
    item('h'),
    item('i', { tipo: 'numeric', numerica: true }),
    item('j', { tipo: 'numeric', numerica: true }),
  ]
  const verdad = new Map<string, Verdad>(items.map((i) => [i.id, verdadDe(i.etiqueta)]))
  const meds = [
    med('a', 'mal', 'ciego', { ms: 1000, salida: 200, costoUsd: 0.01 }), // atrapada
    med('b', 'ok', null, { ms: 2000 }), // se escapó
    med('c', 'sin_verificar', 'vencido', { ms: 6000, salida: 0, costoUsd: 0 }), // vencida
    med('d', 'mal', 'ciego'), // falso mal por ciego
    med('e', 'mal', 'coherencia'), // falso mal por coherencia
    med('f', 'ok'),
    med('g', 'ok'),
    med('h', 'ok'),
    med('i', 'ok', null, { ms: 3000, salida: 400, costoUsd: 0.02 }),
    med('j', 'sin_verificar', 'vencido', { ms: 4000, salida: 0, costoUsd: 0 }),
  ]
  const m = calcularMetricas(items, meds, verdad)

  it('recall de claves mal y de cualquier error', () => {
    expect(m.claveMal).toMatchObject({ n: 2, atrapadas: 1, pasaron: 1, sinVerificar: 0, recallPct: 50 })
    expect(m.conError).toMatchObject({ n: 3, atrapadas: 1, pasaron: 1, sinVerificar: 1 })
    expect(m.conError.recallPct).toBeCloseTo(33.33, 1)
  })
  it('falsos «mal» por causa, sobre las preguntas sin defecto', () => {
    expect(m.buenas).toMatchObject({ n: 7, falsosMal: 2, ciego: 1, coherencia: 1 })
    expect(m.buenas.pctFalsosMal).toBeCloseTo(28.57, 1)
    expect(m.buenas.pctCiego).toBeCloseTo(14.29, 1)
  })
  it('vencidas, latencia, costo y salida', () => {
    expect(m.global.vencidas).toBe(2)
    expect(m.global.pctVencidas).toBe(20)
    expect(m.global.p50Ms).toBe(1000) // ms ordenados: 1000×6, 2000, 3000, 4000, 6000 → mediana (5º)
    expect(m.global.p90Ms).toBe(4000)
    expect(m.global.costoPorPreguntaUsd).toBeCloseTo((0.01 + 0.005 * 6 + 0.02) / 10, 6)
    expect(m.global.salidaPromedio).toBe((200 + 100 * 6 + 400) / 10)
  })
  it('por materia y por tipo', () => {
    expect(m.porMateria['Historia']).toMatchObject({ n: 3, vencidas: 1 })
    expect(m.porMateria['Matemática'].n).toBe(7)
    expect(m.porTipo.numerica).toMatchObject({ n: 2, vencidas: 1, pctVencidas: 50, salidaPromedio: 200 })
    expect(m.porTipo.noNumerica.n).toBe(8)
  })
  it('los desacuerdos: el veredicto ok/mal que no coincide con «hay error»', () => {
    // b (ok pero con error), d y e (mal pero buenas). c e j quedan afuera: no verificaron.
    expect(desacuerdos(items, { sonnet: meds }, verdad)).toEqual(['b', 'd', 'e'])
  })
  it('el acuerdo entre Haiku y Sonnet', () => {
    const haiku = [
      med('a', 'mal'), med('b', 'mal'), med('c', 'ok'), med('d', 'ok'), med('e', 'mal'),
      med('f', 'ok'), med('g', 'mal'), med('h', 'ok'), med('i', 'sin_verificar', 'vencido'), med('j', 'ok'),
    ]
    const ac = acuerdoEntre(meds, haiku)
    // comparables: a b d e f g h (7); c, i, j no (alguna sin verificar).
    expect(ac).toMatchObject({ comparables: 7, noComparables: 3, coinciden: 4, sonnetOkHaikuOk: 2, sonnetOkHaikuMal: 2, sonnetMalHaikuOk: 1, sonnetMalHaikuMal: 2 })
    expect(ac.pct).toBeCloseTo(57.14, 1)
    expect(ac.haikuCubreASonnetPct).toBeCloseTo(66.67, 1)
  })
  it('el informe sale con la tabla y sin texto de preguntas', () => {
    const md = informeMarkdown({
      simulado: true, fecha: '2026-12-20', topeUsd: 1.2, gastoUsd: 0.5, gastoPorFase: { verificador_sonnet: 0.5 }, cortado: null,
      n: { total: 10 }, relecturas: { revisadas: 3, cambiaronVerdad: 1 }, metricas: { sonnet: m, haiku: m }, metricasConLaEtiquetaInicial: { sonnet: m },
      acuerdo: null, llamadasHechas: { sonnet: 10 }, fallidas: [],
    })
    expect(md).toContain('EN SECO')
    expect(md).toContain('1 de 2 (50,0 %)')
    expect(md).toContain('2 de 10 (20,0 %)')
    expect(md).toContain('Historia')
  })
})

describe('medir-verificador · prueba en seco, de punta a punta', () => {
  it('con IA simulada arma las 120, escribe el informe y no toca la base', async () => {
    const raiz = join(__dirname, '..', '..')
    const salida = mkdtempSync(join(tmpdir(), 'cb1-'))
    const rutas = { ...rutasEn(raiz, true), nuevo: join(salida, 'nuevo.json'), informeMd: join(salida, 'i.md'), informeJson: join(salida, 'i.json') }
    const ctx: Ctx = { real: false, maxUsd: 1.2, concurrencia: 6, semilla: 20261220, gastado: 0, fase: 'generacion', porFase: {}, cortar: new AbortController(), ia: await iaSimulada(), salidaDir: raiz }
    const r = await ejecutar(ctx, rutas)
    // Los sets viejos aportan 60 + 30; la IA simulada genera preguntas de suma (4 pedidos, hasta 30).
    expect(r.n['de claves']).toBe(60)
    expect(r.n['de otras materias']).toBe(30)
    expect(r.n.nuevas).toBeGreaterThan(0)
    expect(r.llamadasHechas).toEqual({ sonnet: r.n.total, haiku: r.n.total })
    expect(existsSync(rutas.informeMd)).toBe(true)
    const json = JSON.parse(readFileSync(rutas.informeJson, 'utf8'))
    expect(json.simulado).toBe(true)
    expect(json.metricas.sonnet.llamadas).toBe(r.n.total)
    expect(json.gastoUsd).toBeLessThan(1.2)
    expect(JSON.stringify(json)).not.toContain('Resolvé') // sin texto de preguntas
  }, 60_000)
  it('el script no escribe en la base', () => {
    const fuente = readFileSync(join(__dirname, 'medir-verificador.ts'), 'utf8')
    expect(fuente).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|TRUNCATE|ALTER)\s/)
    expect(fuente).not.toMatch(/lib\/db['"]|neon\(/)
  })
})

describe('CB3 · sólo coherencia, antes y después', () => {
  it('filtrarPorMaterias ignora tildes y mayúsculas; sin materias deja todo', () => {
    const xs = [{ materia: 'Química' }, { materia: 'Ciencias Naturales' }, { materia: 'Lengua' }]
    expect(filtrarPorMaterias(xs, ['quimica', 'CIENCIAS NATURALES']).map((x) => x.materia)).toEqual(['Química', 'Ciencias Naturales'])
    expect(filtrarPorMaterias(xs, [])).toHaveLength(3)
  })
  it('itemsDeBn2 toma las preguntas con etiqueta de las materias pedidas', () => {
    const q = { type: 'true_false', question: 'q', correctAnswer: true }
    const bn2 = { variantes: { 0: { pedidos: [{ pedido: 'a', materia: 'Química', preguntas: [{ id: 'x-1', pregunta: q, etiqueta: etiqueta() }, { id: 'x-2', pregunta: q }] }, { pedido: 'b', materia: 'Lengua', preguntas: [{ id: 'y-1', pregunta: q, etiqueta: etiqueta() }] }] } } }
    expect(itemsDeBn2(bn2, ['Química']).map((i) => i.id)).toEqual(['b:x-1'])
  })
  it('en seco mide 35 de Química y Naturales (15 de CB1 + 20 de BN2), con las dos condiciones y sin tocar la base', async () => {
    const raiz = join(__dirname, '..', '..')
    const salida = mkdtempSync(join(tmpdir(), 'cb3-'))
    const calidad = join(raiz, 'docs', 'calidad')
    const ctx: Ctx = { real: false, maxUsd: 0.2, concurrencia: 6, semilla: 1, gastado: 0, fase: 'coherencia', porFase: {}, cortar: new AbortController(), ia: await iaSimulada(), salidaDir: raiz }
    const rutas = { md: join(salida, 'cb3.md'), json: join(salida, 'cb3.json') }
    const r = await ejecutarSoloCoherencia(ctx, { nuevo: join(calidad, 'verificador-cb1-set-nuevo.json'), cb1Json: join(calidad, 'verificador-cb1-2026-12-20.json'), bn2: join(calidad, 'final-bn2-claves-2026-12-10.json') }, ['Química', 'Ciencias Naturales', 'Geografía'], rutas)
    expect(r.n).toBe(35)
    expect(r.plazosMs).toEqual({ antes: 4000, despues: 6000 })
    expect(r.metricas.antes?.llamadas).toBe(35)
    expect(r.metricas.despues?.llamadas).toBe(35)
    expect(existsSync(rutas.md)).toBe(true)
    expect(JSON.parse(readFileSync(rutas.json, 'utf8')).simulado).toBe(true)
  }, 30_000)
})
