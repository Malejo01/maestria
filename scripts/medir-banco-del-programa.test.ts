import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { argumentosConEntorno, ejecutar, leerArgumentos, rutaDeSalida, soloLectura, MODELO_POR_DEFECTO, type Deps } from './medir-banco-del-programa'
import type { Sql } from './lib/db-target'

const pregunta = (id: number, tipo: string) => {
  const base = { id: `q${id}`, type: tipo, topic: 't', topicName: 'Tema', question: `ENUNCIADO-${id}: ¿cuánto es ${id} más ${id}?`, explanation: 'Se suma.' }
  if (tipo === 'multiple_choice') return { ...base, options: [`${2 * id}`, `${2 * id + 1}`, `${2 * id + 2}`, `${2 * id + 3}`], correctAnswer: 0 }
  if (tipo === 'true_false') return { ...base, correctAnswer: true }
  if (tipo === 'numeric') return { ...base, correctAnswer: 2 * id }
  return { ...base, acceptedAnswers: [`${2 * id}`] }
}
const TIPOS = ['multiple_choice', 'true_false', 'short_answer', 'numeric']
const FILAS = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, programa_id: 7, programa_nombre: 'Prog', carrera: 'C', nivel: 'Superior', tema_nombre: 'Tema', tipo: TIPOS[i % 4], pregunta: pregunta(i + 1, TIPOS[i % 4]) }))

function armar(juzgar?: Deps['juzgar'], filas: unknown[] = FILAS) {
  const consultas: string[] = []
  const transacciones: unknown[] = []
  const sql = Object.assign(
    (partes: TemplateStringsArray) => {
      consultas.push(partes.join('?'))
      return filas
    },
    {
      transaction: async (qs: unknown[], opciones: unknown) => {
        transacciones.push(opciones)
        return qs
      },
    },
  ) as unknown as Sql
  const lineas: string[] = []
  const guardado: { ruta: string; contenido: string }[] = []
  const llamada = vi.fn<Deps['juzgar']>(
    juzgar ??
      (async () => ({ objeto: { respuesta_propia: '2', clave_correcta: true, mas_de_una_correcta: false, falta_informacion: false, ambigua: false, motivo: '' }, usage: { inputTokens: 1000, outputTokens: 500 } })),
  )
  const d: Deps = { sql, juzgar: llamada, log: (m) => lineas.push(m), guardar: (ruta, contenido) => guardado.push({ ruta, contenido }), produccion: false }
  return { d, consultas, transacciones, lineas, guardado, llamada }
}

describe('argumentos', () => {
  it('por defecto no llama a la IA y el tope es 2', () => {
    expect(leerArgumentos([])).toMatchObject({ correr: false, topeUsd: 2, cuantas: { total: 80 }, modelo: MODELO_POR_DEFECTO })
  })
  it('acepta el modelo con o sin prefijo y rechaza lo que no es Claude', () => {
    expect(leerArgumentos(['--modelo=claude-sonnet-5-5']).modelo).toBe('claude-sonnet-5-5')
    expect(leerArgumentos(['--modelo=anthropic/claude-opus-5']).modelo).toBe('claude-opus-5')
    expect(() => leerArgumentos(['--modelo=google/gemini-2.5-flash'])).toThrow()
  })
  it('rechaza lo mal escrito', () => {
    expect(() => leerArgumentos(['--tope=5'])).toThrow()
    expect(() => leerArgumentos(['--tope-usd=abc'])).toThrow()
    expect(() => leerArgumentos(['--correr', '--estimar'])).toThrow()
    expect(() => leerArgumentos(['--n=10', '--n-por-tipo=5'])).toThrow()
  })
  it('la salida queda fuera del repo por defecto y nunca adentro', () => {
    const repo = join(__dirname, '..')
    expect(rutaDeSalida(null, repo).startsWith(repo)).toBe(false)
    for (const adentro of ['.', 'qa-fixtures', repo, join(repo, 'docs', 'calidad'), join(repo, 'Docs'), join(repo, '..foo')]) {
      expect(() => rutaDeSalida(adentro, repo)).toThrow(/repo/)
    }
    const ficticio = join(tmpdir(), 'repo-ficticio')
    expect(rutaDeSalida(join(ficticio, '..', 'afuera'), ficticio)).toBe(join(tmpdir(), 'afuera'))
  })
  it('desde un worktree tampoco vale el checkout que lo contiene', () => {
    const principal = join(__dirname, 'ficticio')
    const worktree = join(principal, '.claude', 'worktrees', 'x')
    expect(() => rutaDeSalida(join(principal, 'qa-fixtures'), worktree)).toThrow(/repo/)
  })
  it('sin --env va a staging aunque DB_TARGET diga otra cosa', () => {
    const env = { DB_TARGET: 'production' } as Record<string, string | undefined>
    expect(argumentosConEntorno(['--estimar'], env)).toEqual({ argv: ['--estimar', '--env=staging'], pedido: 'staging' })
    expect(env.DB_TARGET).toBeUndefined()
    expect(argumentosConEntorno(['--env=production'], {})).toEqual({ argv: ['--env=production'], pedido: 'production' })
  })
})

describe('solo lectura', () => {
  it('el código del script no tiene sentencias que escriban ni importa nada que anote uso', () => {
    for (const archivo of [join(__dirname, 'medir-banco-del-programa.ts'), join(__dirname, '..', 'lib', 'qa', 'muestra-banco.ts')]) {
      const codigo = readFileSync(archivo, 'utf8')
      expect(codigo).not.toMatch(/\b(insert\s+into|delete\s+from|update\s+\w+\s+set|truncate|drop\s+table|alter\s+table|create\s+table)\b/i)
      expect(codigo).not.toMatch(/startAiUsage|finishAiUsage|registrarLlamadaDeVerificador|guardAiCall|sumarAlBanco|marcarServidas|programas-compartidos-banco-server|ai-guard|sql\.query/)
    }
  })
  it('el cliente de la base deja pasar solo SELECT', async () => {
    const real = Object.assign(vi.fn(() => 'consulta'), { transaction: vi.fn(async () => [[]]) })
    const sql = soloLectura(real as unknown as Sql)
    await sql`SELECT 1`
    for (const hacer of [() => sql`INSERT INTO x VALUES (1)`, () => sql`UPDATE x SET a = 1`, () => sql`DELETE FROM x`, () => sql`WITH a AS (DELETE FROM x RETURNING 1) SELECT 1`]) {
      expect(hacer).toThrow(/solo lee/)
    }
    expect(real).toHaveBeenCalledTimes(1)
  })
  it('una corrida entera solo consulta con SELECT, en transacción de solo lectura', async () => {
    const { d, consultas, transacciones } = armar()
    await ejecutar(['--correr', '--n=8'], d)
    expect(consultas.length).toBeGreaterThan(0)
    for (const c of consultas) expect(c.trim()).toMatch(/^SELECT/i)
    expect(transacciones).toHaveLength(consultas.length)
    for (const t of transacciones) expect(t).toEqual({ readOnly: true })
  })
})

describe('ejecutar', () => {
  it('sin --correr no llama a la IA y muestra cuántas por tipo, por programa y el costo', async () => {
    const { d, lineas, llamada, guardado } = armar()
    const r = await ejecutar(['--estimar', '--n=8'], d)
    expect(llamada).not.toHaveBeenCalled()
    expect(guardado).toEqual([])
    expect(r.estimadoUsd).toBeGreaterThan(0)
    const salida = lineas.join('\n')
    expect(salida).toMatch(/multiple_choice.*2/)
    expect(salida).toMatch(/Prog.*8/)
    expect(salida).toMatch(/USD/)
  })
  it('juzga la muestra, informa los que fallan por id sin el enunciado y guarda el detalle', async () => {
    let n = 0
    const { d, lineas, guardado } = armar(async () => ({ objeto: { respuesta_propia: '1', clave_correcta: ++n !== 1, mas_de_una_correcta: false, falta_informacion: n === 2, ambigua: false, motivo: 'mal' }, usage: { inputTokens: 100, outputTokens: 100 } }))
    const r = await ejecutar(['--correr', '--n=8'], d)
    expect(r.juzgadas).toBe(8)
    const salida = lineas.join('\n')
    expect(salida).toContain('IC 95 %')
    expect(salida).not.toContain('ENUNCIADO-')
    const json = JSON.parse(guardado.at(-1)!.contenido)
    expect(json.resultados).toHaveLength(8)
    expect(json.resultados.filter((x: { pregunta?: unknown }) => x.pregunta)).toHaveLength(2)
  })
  it('el motivo del juez no sale por la consola, solo al JSON; la consola dice la clase del defecto', async () => {
    const cita = 'El enunciado «ENUNCIADO-1: ¿cuánto es 1 más 1?» no alcanza'
    const { d, lineas, guardado } = armar(async () => ({ objeto: { respuesta_propia: 'SECRETO', clave_correcta: false, mas_de_una_correcta: true, falta_informacion: false, ambigua: true, motivo: cita }, usage: { inputTokens: 100, outputTokens: 100 } }))
    await ejecutar(['--correr', '--n=4'], d)
    const salida = lineas.join('\n')
    expect(salida).not.toContain('ENUNCIADO-')
    expect(salida).not.toContain('no alcanza')
    expect(salida).not.toContain('SECRETO')
    expect(salida).toMatch(/id \d+ · \w+ · clave y consigna \(más de una correcta, ambigua\)$/m)
    expect(guardado.at(-1)!.contenido).toContain('no alcanza')
  })
  it('dice que la total es de la muestra, que la ponderada no tiene intervalo, y cuenta aparte las sin juzgar', async () => {
    let n = 0
    const { d, lineas } = armar(async () => ({ objeto: ++n === 1 ? {} : { respuesta_propia: '1', clave_correcta: true, mas_de_una_correcta: false, falta_informacion: false, ambigua: false, motivo: '' }, usage: { inputTokens: 100, outputTokens: 100 } }))
    await ejecutar(['--correr', '--n=8'], d)
    const salida = lineas.join('\n')
    expect(salida).toMatch(/total de la muestra estratificada \(no es la tasa del banco\)/)
    expect(salida).toMatch(/Ponderado.*sin intervalo/)
    expect(salida).toMatch(/Sin juzgar: 1 de 8 intentadas/)
    expect(salida).toMatch(/clave hasta 12\.5 %/)
  })
  it('nunca pasa el tope, ni siquiera con llamadas que gastan el máximo', async () => {
    const { d, llamada, lineas } = armar(async ({ maxSalida }) => ({ objeto: {}, usage: { inputTokens: 2000, outputTokens: maxSalida } }))
    const r = await ejecutar(['--correr', '--n=40', '--tope-usd=0.3'], d)
    expect(r.gastadoUsd).toBeLessThanOrEqual(0.3)
    expect(llamada.mock.calls.length).toBeGreaterThan(0)
    expect(llamada.mock.calls.length).toBeLessThan(40)
    expect(lineas.join('\n')).toMatch(/tope/i)
  })
  it('una llamada que falla sin informar uso se cobra como el peor caso, y tres seguidas cortan', async () => {
    const { d, llamada } = armar(async () => {
      throw new Error('red')
    })
    const r = await ejecutar(['--correr', '--n=20'], d)
    expect(llamada).toHaveBeenCalledTimes(3)
    expect(r.gastadoUsd).toBeGreaterThan(0)
    expect(r.juzgadas).toBe(0)
  })
  it('en producción no acepta un tope mayor que 2', async () => {
    const { d } = armar()
    await expect(ejecutar(['--correr', '--tope-usd=5'], { ...d, produccion: true })).rejects.toThrow(/USD 2/)
  })
})

describe('lectura y reglas de clave (C359–C361)', () => {
  const fila = (id: number, p: Record<string, unknown>) => ({ id, programa_id: 7, programa_nombre: 'Prog', carrera: 'C', nivel: 'Superior', tema_nombre: 'Tema', tipo: 'multiple_choice', pregunta: p })
  const marcada = fila(101, { ...pregunta(101, 'multiple_choice'), explanation: 'La respuesta correcta es la B.' })
  const sinFormato = fila(102, { ...pregunta(102, 'multiple_choice'), question: '¿Cuál es la palabra subrayada en el texto?' })
  const banco = [...FILAS, marcada, sinFormato]
  const juez = (claveCorrecta: boolean): Deps['juzgar'] => async ({ prompt }) => ({
    objeto: { respuesta_propia: '1', clave_correcta: claveCorrecta || !prompt.includes('ENUNCIADO-101:'), mas_de_una_correcta: false, falta_informacion: false, ambigua: false, motivo: '' },
    usage: { inputTokens: 100, outputTokens: 100 },
  })

  it('la marcada por una regla de clave entra y aparece en el cruce; la de formato nunca entra', async () => {
    const { d, lineas, guardado } = armar(juez(false), banco)
    await ejecutar(['--correr', '--n=200'], d)
    const json = JSON.parse(guardado.at(-1)!.contenido)
    expect(json.muestra.marcadasPorLasReglas).toEqual([101])
    expect([...json.muestra.servibles, ...json.muestra.marcadasPorLasReglas]).not.toContain(102)
    expect(json.marcadasPorLasReglas[0].reglas).toEqual(['explicacion_nombra_otra_opcion'])
    expect(json.resultados.map((x: { id: number }) => x.id)).not.toContain(101)
    expect(lineas.join('\n')).toContain('Las reglas marcan 1; el juez confirma 1')
  })
  it('si el juez no confirma, el cruce lo dice', async () => {
    const { d, lineas } = armar(juez(true), banco)
    await ejecutar(['--correr', '--n=200'], d)
    expect(lineas.join('\n')).toContain('Las reglas marcan 1; el juez confirma 0')
  })
  it('las marcadas no suman en tasas ni en la lectura: solo van al cruce (C365)', async () => {
    const servibles = Array.from({ length: 18 }, (_, i) => fila(i + 1, pregunta(i + 1, 'multiple_choice')))
    const marcadas = [101, 103].map((id) => fila(id, { ...pregunta(id, 'multiple_choice'), explanation: 'La respuesta correcta es la B.' }))
    const { d, lineas, guardado } = armar(
      async ({ prompt }) => ({ objeto: { respuesta_propia: '1', clave_correcta: !/ENUNCIADO-10[13]:/.test(prompt), mas_de_una_correcta: false, falta_informacion: false, ambigua: false, motivo: '' }, usage: { inputTokens: 100, outputTokens: 100 } }),
      [...servibles, ...marcadas],
    )
    const r = await ejecutar(['--correr', '--n-por-tipo=20'], d)
    const salida = lineas.join('\n')
    expect(r.juzgadas).toBe(18)
    expect(salida).toMatch(/multiple_choice: servibles 18 \/ 18 · marcadas por las reglas 2 \/ 2/)
    expect(salida).toMatch(/multiple_choice: 18 juzgadas · clave 0\/18/)
    expect(salida).toContain('multiple_choice: clave sin señal · consigna sin señal')
    expect(salida).toContain('numeric: clave sin datos · consigna sin datos')
    expect(salida).toContain('Las reglas marcan 2; el juez confirma 2 (error de clave según el juez)')
    const json = JSON.parse(guardado.at(-1)!.contenido)
    expect(json.enElBanco).toEqual({ servibles: { multiple_choice: 18 }, marcadasPorLasReglas: { multiple_choice: 2 } })
    expect(json.resultados).toHaveLength(18)
    expect(json.marcadasPorLasReglas).toHaveLength(2)
    expect(json.cruce).toEqual({ marcan: 2, confirma: 2, sinJuzgar: 0 })
    expect(json.resumen.at(-1)).toMatchObject({ n: 18, clave: 0 })
  })
  it('imprime la lectura y la guarda en el JSON', async () => {
    const { d, lineas, guardado } = armar(undefined, banco)
    await ejecutar(['--correr', '--n=200'], d)
    expect(lineas.join('\n')).toMatch(/total: clave sin señal · consigna sin señal/)
    expect(JSON.parse(guardado.at(-1)!.contenido).lectura).toContainEqual({ tipo: 'total', clave: 'sin señal', consigna: 'sin señal' })
  })
  it('en la corta, «más de una correcta» sola se informa como aceptadas incompletas', async () => {
    const { d, lineas } = armar(async () => ({ objeto: { respuesta_propia: '1', clave_correcta: true, mas_de_una_correcta: true, falta_informacion: false, ambigua: false, motivo: '' }, usage: { inputTokens: 100, outputTokens: 100 } }))
    await ejecutar(['--correr', '--n=8'], d)
    const salida = lineas.join('\n')
    expect(salida).toMatch(/short_answer: 2 juzgadas.*consigna 0\/2.*aceptadas incompletas 2/)
    expect(salida).toMatch(/id \d+ · short_answer · aceptadas incompletas/)
  })
})

describe('las marcadas van aparte (C366)', () => {
  const fila = (id: number, tipo: string, extra: Record<string, unknown>) => ({ id, programa_id: 7, programa_nombre: 'Prog', carrera: 'C', nivel: 'Superior', tema_nombre: 'Tema', tipo, pregunta: { ...pregunta(id, tipo), ...extra } })
  const marcadas = [
    ...Array.from({ length: 15 }, (_, i) => fila(100 + i, 'multiple_choice', { explanation: 'La respuesta correcta es la B.' })),
    ...Array.from({ length: 15 }, (_, i) => fila(200 + i, 'numeric', { tolerance: 100_000 })),
  ]
  const banco = [...FILAS, ...marcadas]
  const correr = async (...args: string[]) => {
    const armado = armar(undefined, banco)
    await ejecutar(['--correr', ...args], armado.d)
    return { ...armado, json: JSON.parse(armado.guardado.at(-1)!.contenido) }
  }
  const tiposDe = (ids: number[]) => ids.map((id) => banco.find((f) => f.id === id)!.tipo)
  const cuantas = (ids: number[], tipo: string) => tiposDe(ids).filter((t) => t === tipo).length

  it('--marcadas: 10 por defecto, de 0 a 20', () => {
    expect(leerArgumentos([]).marcadas).toBe(10)
    expect(leerArgumentos(['--marcadas=0']).marcadas).toBe(0)
    expect(leerArgumentos(['--marcadas=20']).marcadas).toBe(20)
    for (const mal of ['21', '-1', '2.5', 'x']) expect(() => leerArgumentos([`--marcadas=${mal}`])).toThrow(/marcadas/)
  })
  it('las servibles tienen el cupo completo y las marcadas se reparten entre los tipos', async () => {
    const { json } = await correr('--n-por-tipo=5')
    for (const tipo of TIPOS) expect(cuantas(json.muestra.servibles, tipo)).toBe(5)
    expect(json.muestra.marcadasPorLasReglas).toHaveLength(10)
    expect(cuantas(json.muestra.marcadasPorLasReglas, 'multiple_choice')).toBe(5)
    expect(cuantas(json.muestra.marcadasPorLasReglas, 'numeric')).toBe(5)
  })
  it('la misma semilla da las mismas y otra semilla, otras', async () => {
    const de = async (s: string) => (await correr('--n=4', `--semilla=${s}`)).json.muestra.marcadasPorLasReglas
    expect(await de('x')).toEqual(await de('x'))
    expect(await de('x')).not.toEqual(await de('y'))
  })
  it('con --marcadas=0 no muestrea ninguna, y las servibles son las mismas', async () => {
    const sin = await correr('--n=8', '--marcadas=0')
    expect(sin.json.muestra.marcadasPorLasReglas).toEqual([])
    expect(sin.llamada).toHaveBeenCalledTimes(8)
    expect(sin.json.muestra.servibles).toEqual((await correr('--n=8')).json.muestra.servibles)
  })
  it('juzga primero todas las servibles y después las marcadas', async () => {
    const { llamada, json } = await correr('--n=8')
    const ids = llamada.mock.calls.map(([p]) => Number(p.prompt.match(/ENUNCIADO-(\d+):/)![1]))
    expect(ids).toEqual([...json.muestra.servibles, ...json.muestra.marcadasPorLasReglas])
  })
  it('si el tope llega antes, lo que queda sin juzgar son marcadas', async () => {
    const { json } = await correr('--n=8', '--tope-usd=0.27')
    expect(json.resultados).toHaveLength(8)
    expect(json.marcadasPorLasReglas.length).toBeGreaterThan(0)
    expect(json.marcadasPorLasReglas.length).toBeLessThan(10)
  })
  it('el estimado de --estimar las suma', async () => {
    const estimar = async (m: number) => (await ejecutar(['--estimar', '--n=8', `--marcadas=${m}`], armar(undefined, banco).d)).estimadoUsd
    const [cero, diez, veinte] = [await estimar(0), await estimar(10), await estimar(20)]
    expect(diez).toBeGreaterThan(cero * 2)
    expect(veinte).toBeGreaterThan(diez)
    const { d, lineas } = armar(undefined, banco)
    await ejecutar(['--estimar', '--n=8'], d)
    expect(lineas.join('\n')).toMatch(/por 18 preguntas \(8 servibles y 10 marcadas\)/)
  })
})
