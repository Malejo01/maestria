import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { ejecutar, leerArgumentos, MODELO_DEL_JUEZ, MODELO_DEL_REVISOR, type Deps } from './revisar-cortas-del-banco'
import { ejecutar as ejecutarF8, soloLectura } from './medir-banco-del-programa'
import type { Sql } from './lib/db-target'

const pregunta = (id: number, tipo: string) => {
  const base = { id: `q${id}`, type: tipo, topic: 't', topicName: 'Tema', question: `ENUNCIADO-${id}: ¿cuánto es ${id} más ${id}?`, explanation: 'Se suma.' }
  if (tipo === 'multiple_choice') return { ...base, options: [`${2 * id}`, `${2 * id + 1}`, `${2 * id + 2}`, `${2 * id + 3}`], correctAnswer: 0 }
  if (tipo === 'true_false') return { ...base, correctAnswer: true }
  if (tipo === 'numeric') return { ...base, correctAnswer: 2 * id }
  return { ...base, acceptedAnswers: [`${2 * id}`] }
}
const TIPOS = ['multiple_choice', 'true_false', 'short_answer', 'numeric']
const FILAS = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, programa_id: 7, programa_nombre: 'Prog', carrera: 'C', nivel: 'Superior', tema_nombre: 'Tema', tipo: TIPOS[i % 4], pregunta: pregunta(i + 1, TIPOS[i % 4]) }))

const USO = { inputTokens: 1000, outputTokens: 300 }
const revisionLimpia = { admite_varias: false, ambigua: false, falta_informacion: false, faltan_aceptadas: [] as string[], motivo: '' }
const veredictoLimpio = { respuesta_propia: '2', clave_correcta: true, mas_de_una_correcta: false, falta_informacion: false, ambigua: false, motivo: '' }
const idDe = (prompt: string) => Number(prompt.match(/ENUNCIADO-(\d+):/)![1])

function armar(o: { revisar?: Deps['revisar']; juzgar?: Deps['juzgar']; filas?: unknown[] } = {}) {
  const consultas: string[] = []
  const sql = Object.assign(
    (partes: TemplateStringsArray) => {
      consultas.push(partes.join('?'))
      return o.filas ?? FILAS
    },
    { transaction: async (qs: unknown[]) => qs },
  ) as unknown as Sql
  const lineas: string[] = []
  const guardado: { ruta: string; contenido: string }[] = []
  const orden: string[] = []
  const revisarBase: Deps['revisar'] = o.revisar ?? (async () => ({ objeto: revisionLimpia, usage: USO }))
  const juzgarBase: Deps['juzgar'] = o.juzgar ?? (async () => ({ objeto: veredictoLimpio, usage: USO }))
  const revisar = vi.fn<Deps['revisar']>(async (p) => {
    orden.push(`revisar ${idDe(p.prompt)}`)
    return revisarBase(p)
  })
  const juzgar = vi.fn<Deps['juzgar']>(async (p) => {
    orden.push(`juzgar ${idDe(p.prompt)}`)
    return juzgarBase(p)
  })
  const d: Deps = { sql, revisar, juzgar, log: (m) => lineas.push(m), guardar: (ruta, contenido) => guardado.push({ ruta, contenido }), produccion: false }
  const json = () => JSON.parse(guardado.at(-1)!.contenido)
  return { d, consultas, lineas, guardado, revisar, juzgar, orden, json, salida: () => lineas.join('\n') }
}

describe('argumentos', () => {
  it('por defecto no llama a la IA, la muestra es la de F8 y el tope es 1,5', () => {
    expect(leerArgumentos([])).toMatchObject({ correr: false, todas: false, topeUsd: 1.5, semilla: 'f8', n: 80 })
  })
  it('el tope no puede pasar de 1,5 y rechaza lo mal escrito', () => {
    expect(() => leerArgumentos(['--tope-usd=1.51'])).toThrow(/1,5/)
    for (const mal of [['--tope-usd=0'], ['--tope-usd=x'], ['--modelo=claude-opus-5'], ['--n=0'], ['--correr', '--estimar']]) expect(() => leerArgumentos(mal)).toThrow()
  })
  it('el revisor es otro modelo que el juez', () => {
    expect([MODELO_DEL_REVISOR, MODELO_DEL_JUEZ]).toEqual(['claude-sonnet-5-5', 'claude-opus-5'])
  })
})

describe('no toca nada', () => {
  it('con --env=production tira antes de leer la base', async () => {
    for (const [argv, produccion] of [[['--env=production'], false], [['--env=production', '--correr'], true], [['--correr'], true]] as const) {
      const { d, consultas, revisar, juzgar } = armar()
      await expect(ejecutar([...argv], { ...d, produccion })).rejects.toThrow(/producción/i)
      expect(consultas).toEqual([])
      expect(revisar).not.toHaveBeenCalled()
      expect(juzgar).not.toHaveBeenCalled()
    }
  })
  it('solo consulta con SELECT, y una sentencia que no lo es tira', async () => {
    const { d, consultas } = armar()
    await ejecutar(['--correr'], d)
    expect(consultas.length).toBeGreaterThan(0)
    for (const c of consultas) expect(c.trim()).toMatch(/^SELECT/i)
    expect(() => soloLectura(d.sql)`UPDATE x SET a = 1`).toThrow(/solo lee/)
  })
  it('el código no escribe en la base, no anota uso ni toca el armado', () => {
    for (const archivo of [join(__dirname, 'revisar-cortas-del-banco.ts'), join(__dirname, '..', 'lib', 'qa', 'revisor-de-cortas.ts')]) {
      const codigo = readFileSync(archivo, 'utf8')
      expect(codigo).not.toMatch(/\b(insert\s+into|delete\s+from|update\s+\w+\s+set|truncate|drop\s+table|alter\s+table|create\s+table)\b/i)
      expect(codigo).not.toMatch(/startAiUsage|finishAiUsage|registrarLlamadaDeVerificador|guardAiCall|sumarAlBanco|marcarServidas|programas-compartidos-banco-server|ai-guard|sql\.query|neon\(/)
    }
  })
  it('sin --correr no llama a la IA ni escribe, y dice cuántas y cuánto', async () => {
    const { d, revisar, juzgar, guardado, salida } = armar()
    const r = await ejecutar(['--estimar'], d)
    expect(revisar).not.toHaveBeenCalled()
    expect(juzgar).not.toHaveBeenCalled()
    expect(guardado).toEqual([])
    expect(r.cortas).toBe(20)
    expect(r.estimadoUsd).toBeGreaterThan(0)
    expect(salida()).toMatch(/20 cortas/)
    expect(salida()).not.toContain('ENUNCIADO-')
  })
})

describe('la muestra', () => {
  it('son las cortas de la muestra de F8, y el juez recibe lo mismo que en F8', async () => {
    const f8 = armar()
    const prompts = new Map<number, string>()
    let detalle = ''
    await ejecutarF8(['--correr', '--semilla=f8', '--n=80'], {
      sql: f8.d.sql, produccion: false, log: () => {}, guardar: (_r, c) => { detalle = c },
      juzgar: async ({ prompt }) => {
        prompts.set(idDe(prompt), prompt)
        return { objeto: veredictoLimpio, usage: { inputTokens: 100, outputTokens: 100 } }
      },
    })
    const esperadas = (JSON.parse(detalle).muestra.servibles as number[]).filter((id) => FILAS[id - 1].tipo === 'short_answer')
    const { d, juzgar, json, salida } = armar()
    await ejecutar(['--correr'], d)
    expect(json().ids).toEqual(esperadas)
    for (const [p] of juzgar.mock.calls) expect(p.prompt).toBe(prompts.get(idDe(p.prompt)))
    expect(salida()).toContain(esperadas.join(', '))
  })
  it('--todas revisa todas las cortas servibles y no llama al juez', async () => {
    const { d, revisar, juzgar, salida } = armar()
    await ejecutar(['--correr', '--todas'], d)
    expect(revisar).toHaveBeenCalledTimes(50)
    expect(juzgar).not.toHaveBeenCalled()
    expect(salida()).toMatch(/Retiradas: 0\/50.*IC 95 %/)
    expect(salida()).not.toMatch(/C420/)
  })
})

describe('por corta', () => {
  it('revisor, juez de la original y, solo si quedó completada, juez de la revisada', async () => {
    let n = 0
    const { d, orden, juzgar, json } = armar({ revisar: async () => ({ objeto: ++n === 1 ? { ...revisionLimpia, faltan_aceptadas: ['SUMADA'] } : revisionLimpia, usage: USO }) })
    await ejecutar(['--correr'], d)
    const [a, b] = json().ids
    expect(orden.slice(0, 5)).toEqual([`revisar ${a}`, `juzgar ${a}`, `juzgar ${a}`, `revisar ${b}`, `juzgar ${b}`])
    expect(juzgar.mock.calls[0][0].prompt).not.toContain('SUMADA')
    expect(juzgar.mock.calls[1][0].prompt).toContain('SUMADA')
    expect(juzgar).toHaveBeenCalledTimes(21)
  })
  it('el informe trae los agregados y la lectura de C420, sin enunciados ni respuestas', async () => {
    let r = 0
    let j = 0
    const { d, salida, json } = armar({
      // 1.ª retirada, 2.ª completada, 3.ª completada que frenan las reglas; el resto, dejadas.
      revisar: async () => {
        r++
        const objeto = r === 1 ? { ...revisionLimpia, ambigua: true, motivo: 'MOTIVO-SECRETO' } : r === 2 || r === 3 ? { ...revisionLimpia, faltan_aceptadas: ['ACEPTADA-SECRETA'] } : revisionLimpia
        return { objeto, usage: USO }
      },
      // Marca la original de la 1.ª y la de la 2.ª (llamadas 1 y 2) y deja sanas las demás.
      juzgar: async () => {
        j++
        return { objeto: j === 1 || j === 2 ? { ...veredictoLimpio, mas_de_una_correcta: true } : veredictoLimpio, usage: USO }
      },
    })
    await ejecutar(['--correr'], d)
    const texto = salida()
    expect(texto).toMatch(/retiradas 1 · completadas 2 · dejadas 17/)
    expect(texto).toMatch(/Marcadas por el juez en la original: 2; el revisor ataca 2/)
    expect(texto).toMatch(/Sanas retiradas: 0\/18/)
    expect(texto).toMatch(/más de una correcta 0\/2.*IC 95 %/)
    expect(texto).toMatch(/frenan las reglas: 0/)
    expect(texto).toMatch(/USD [\d.]+ por corta/)
    expect(texto).toMatch(/Gastado: USD/)
    expect(texto).toMatch(/C420: se recomienda/)
    for (const no of ['ENUNCIADO-', 'MOTIVO-SECRETO', 'ACEPTADA-SECRETA']) expect(texto).not.toContain(no)
    expect(json()).toMatchObject({ terminado: true, lectura: { lectura: 'se recomienda' } })
    expect(json().resultados).toHaveLength(20)
  })
  it('las completadas que frenan las reglas se cuentan y no dejan recomendar', async () => {
    // Un segundo número distinto entre las aceptadas: lo frena la regla de clave.
    const { d, json, salida } = armar({ revisar: async () => ({ objeto: { ...revisionLimpia, faltan_aceptadas: ['999999'] }, usage: USO }) })
    await ejecutar(['--correr'], d)
    expect(json().resumen).toMatchObject({ completadas: 20, completadasFrenadas: 20 })
    expect(json().resultados[0].revisada.motivoDeNoApta).toBe('clave')
    expect(salida()).toMatch(/frenan las reglas: 20/)
  })
})

describe('el tope', () => {
  it('corta antes de pasarse, aunque cada llamada gaste el máximo, y la lectura queda sin datos', async () => {
    const maximo = async ({ maxSalida }: { maxSalida: number }) => ({ objeto: {}, usage: { inputTokens: 2000, outputTokens: maxSalida } })
    const { d, revisar, juzgar, salida } = armar({ revisar: maximo, juzgar: maximo })
    const r = await ejecutar(['--correr', '--tope-usd=0.3'], d)
    expect(r.gastadoUsd).toBeLessThanOrEqual(0.3)
    const llamadas = revisar.mock.calls.length + juzgar.mock.calls.length
    expect(llamadas).toBeGreaterThan(0)
    expect(llamadas).toBeLessThan(40)
    expect(salida()).toMatch(/Corte por el tope/)
    expect(salida()).toMatch(/C420: sin datos/)
  })
  it('si no entra ni la primera, no llama', async () => {
    const { d, revisar } = armar()
    await ejecutar(['--correr', '--tope-usd=0.001'], d)
    expect(revisar).not.toHaveBeenCalled()
  })
  it('sin reintentos: tres llamadas fallidas seguidas cortan y se cobran como el peor caso', async () => {
    const falla = async () => {
      throw new Error('red')
    }
    const { d, revisar, juzgar } = armar({ revisar: falla })
    const r = await ejecutar(['--correr'], d)
    expect(revisar).toHaveBeenCalledTimes(3)
    expect(juzgar).not.toHaveBeenCalled()
    expect(r.gastadoUsd).toBeGreaterThan(0)
  })
})
