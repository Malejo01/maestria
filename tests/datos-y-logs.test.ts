import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** BL2 · Datos de menores: Sentry, ai_usage_log y logs del servidor. */
describe('Sentry: las tres configuraciones filtran', () => {
  for (const archivo of ['sentry.server.config.ts', 'sentry.edge.config.ts', 'instrumentation-client.ts']) {
    it(`${archivo} usa scrubEvent en eventos y transacciones, sin PII por defecto`, () => {
      const f = readFileSync(archivo, 'utf8')
      expect(f).toContain('sendDefaultPii: false')
      expect(f).toMatch(/beforeSend:[^\n]*scrubEvent/)
      expect(f).toMatch(/beforeSendTransaction:[^\n]*scrubEvent/)
    })
  }
  it('el navegador no graba sesiones (el DOM tiene nombres y respuestas)', () => {
    const f = readFileSync('instrumentation-client.ts', 'utf8')
    expect(f).toContain('replaysSessionSampleRate: 0')
    expect(f).toContain('replaysOnErrorSampleRate: 0')
  })
})

describe('ai_usage_log: solo ids, modelo, estado y conteos', () => {
  const fuente = readFileSync('lib/ai-usage.ts', 'utf8')
  const sentencias = [...fuente.matchAll(/(INSERT INTO ai_usage_log|UPDATE ai_usage_log)[\s\S]*?`/g)].map((m) => m[0])
  it('hay sentencias que revisar', () => expect(sentencias.length).toBeGreaterThanOrEqual(4))
  it('las columnas escritas son una lista cerrada, sin prompt, respuesta ni email', () => {
    const permitidas = new Set([
      'user_id', 'is_guest', 'endpoint', 'model', 'status', 'created_at', 'input_tokens', 'output_tokens',
      'estimated_cost_usd', 'preguntas_crudas', 'preguntas_descartadas', 'teacher_program_id',
    ])
    const usadas = new Set<string>()
    for (const s of sentencias) {
      const insert = s.match(/INSERT INTO ai_usage_log \(([^)]*)\)/)
      if (insert) insert[1].split(',').forEach((c) => usadas.add(c.trim()))
      for (const set of s.matchAll(/\b(\w+)\s*=\s*\$\{/g)) usadas.add(set[1])
      for (const set of s.matchAll(/SET\s+(\w+)\s*=/g)) usadas.add(set[1])
    }
    usadas.delete('id')
    usadas.delete('user_id_where')
    for (const c of usadas) expect(permitidas.has(c), `columna no prevista: ${c}`).toBe(true)
    for (const c of usadas) expect(c).not.toMatch(/prompt|respuesta|response|email|texto|text|body|nombre|name/i)
  })
})

describe('logs del servidor: nada de contenido de alumnos', () => {
  function archivos(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n)
      if (statSync(p).isDirectory()) return archivos(p)
      return /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : []
    })
  }
  const servidor = [...archivos('app'), ...archivos('lib')].filter((p) => !/-cliente\.tsx$|[\\/]components[\\/]/.test(p))
  const lineas = servidor.flatMap((p) =>
    readFileSync(p, 'utf8')
      .split('\n')
      .map((l, i) => ({ p, n: i + 1, l }))
      .filter(({ l }) => /console\.(log|info|warn|error)\(/.test(l)),
  )

  it('ningún log imprime el texto de una pregunta, una respuesta, un email ni un nombre', () => {
    const malos = lineas.filter(({ l }) => /(?<!largoParaLog\()question\.question|\.selectedAnswer|userAnswer|studentAnswer|respuestaDelAlumno|\.email\b|displayName|(?<!errors)\.substring\(/.test(l))
    expect(malos.map(({ p, n }) => `${p}:${n}`)).toEqual([])
  })

  it('ningún log pasa el objeto de un error de IA entero (arrastra el pedido): se usa errorParaLog', () => {
    const delSdk = ['lib/quiz-generation.ts', 'lib/modelos-ia.ts', 'lib/corregir-tipos-server.ts', 'app/api/quiz/grade-short-answer/route.ts', 'app/api/quiz/revancha/route.ts', 'app/api/ayuda/como-hago/route.ts', 'app/api/generate-quiz/route.ts']
    const malos = lineas
      .filter(({ p }) => delSdk.includes(p.replace(/\\/g, '/')))
      .filter(({ l }) => /console\.(warn|error)\([^)]*,\s*(error|err|e|primaryErr|primaryError|textGenErr)\)/.test(l))
    expect(malos.map(({ p, n }) => `${p}:${n}`)).toEqual([])
  })
})
