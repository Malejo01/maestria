import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Migrations are numbered by hand and applied by hand, so nothing but this test
 * stops two branches from both claiming the next number. Two files called 016
 * merge cleanly in git and then silently diverge: whoever runs them second gets
 * a schema nobody else has, and the mistake only surfaces in production.
 */
const SCRIPTS_DIR = join(process.cwd(), 'scripts')
const FILES = readdirSync(SCRIPTS_DIR)

/**
 * 012 was never authored — the number was skipped, not lost. Listing it here
 * keeps the gap check meaningful: a NEW skip (someone jumping 018 → 020) fails,
 * while the one piece of accepted history stays quiet.
 *
 * 085: reservada por el equipo A (28/12) y todavía sin archivo; al llegar su .sql, se saca de esta lista.
 */
const KNOWN_GAPS = [12, 85]

interface Numbered {
  file: string
  number: number
}

function collect(pattern: RegExp): Numbered[] {
  return FILES.map((file) => {
    const match = pattern.exec(file)
    return match ? { file, number: Number.parseInt(match[1], 10) } : null
  })
    .filter((entry): entry is Numbered => entry !== null)
    .sort((a, b) => a.number - b.number)
}

function duplicates(entries: Numbered[]): string[] {
  const byNumber = new Map<number, string[]>()
  for (const entry of entries) {
    byNumber.set(entry.number, [...(byNumber.get(entry.number) ?? []), entry.file])
  }
  return [...byNumber.entries()]
    .filter(([, files]) => files.length > 1)
    .map(([number, files]) => `${String(number).padStart(3, '0')}: ${files.join(', ')}`)
}

const sqlFiles = collect(/^(\d{3})-.*\.sql$/)
const runners = collect(/^run-migration-(\d{3})\.ts$/)

describe('numeración de migraciones', () => {
  it('encuentra las migraciones', () => {
    expect(sqlFiles.length).toBeGreaterThan(0)
    expect(runners.length).toBeGreaterThan(0)
  })

  it('no tiene dos archivos .sql con el mismo número', () => {
    expect(duplicates(sqlFiles)).toEqual([])
  })

  it('no tiene dos runners con el mismo número', () => {
    expect(duplicates(runners)).toEqual([])
  })

  it('no saltea números sin declararlo', () => {
    // Un número está tomado si lo reclama un .sql O un runner. La 018 no tiene
    // archivo .sql porque no es DDL: normaliza `origin_host` y todo su SQL vive
    // en el runner. Mirando sólo los .sql aparecía como hueco, que es lo
    // contrario de lo que pasa — el número está ocupado, y declararlo libre
    // invitaría a que una rama futura lo reutilice, que es exactamente el
    // choque que este archivo existe para evitar.
    const present = new Set([...sqlFiles, ...runners].map((entry) => entry.number))
    const highest = Math.max(...present)
    const gaps: number[] = []

    for (let n = 1; n <= highest; n += 1) {
      if (!present.has(n) && !KNOWN_GAPS.includes(n)) gaps.push(n)
    }

    expect(gaps).toEqual([])
  })
})

describe('runners de migración', () => {
  // Runners 009-011 embed their SQL as tagged templates; 013+ read a .sql file.
  // Only the second kind can dangle, so the check is driven by what the source
  // actually references rather than by the numbering convention. Asserting the
  // reverse (every .sql needs a runner) would be wrong: 001-008 predate the
  // runners and were applied by hand.
  it.each(runners.map((runner) => runner.file))('%s referencia archivos .sql que existen', (file) => {
    const source = readFileSync(join(SCRIPTS_DIR, file), 'utf8')
    const referenced = [...source.matchAll(/'(\d{3}-[a-z0-9-]+\.sql)'/g)].map((match) => match[1])

    for (const name of referenced) {
      expect(FILES, `${file} lee ${name}, que no existe`).toContain(name)
    }
  })
})

describe('077 · la sugerencia del curso (CI3)', () => {
  const sql = readFileSync(join(SCRIPTS_DIR, '077-sugerencia-del-curso.sql'), 'utf8')
  const ejecutable = sql.replace(/--.*$/gm, '')

  it('es aditiva e idempotente: solo ADD COLUMN IF NOT EXISTS, nullable, sobre cursos_institucion', () => {
    expect(ejecutable).toMatch(/ALTER TABLE cursos_institucion/)
    expect([...ejecutable.matchAll(/ADD COLUMN IF NOT EXISTS (\w+) (\w+) NULL/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(['sugerencia JSONB', 'sugerida_el TIMESTAMPTZ'])
    expect(ejecutable).not.toMatch(/\b(DROP|DELETE|UPDATE|TRUNCATE|NOT NULL|RENAME)\b/i)
  })

  it('tiene su runner con resolveDbTarget y la registra', () => {
    const runner = readFileSync(join(SCRIPTS_DIR, 'run-migration-077.ts'), 'utf8')
    expect(runner).toContain('resolveDbTarget')
    expect(runner).toContain('077-sugerencia-del-curso.sql')
    expect(runner).toContain("recordMigration(sql, '077')")
    expect(runner).not.toMatch(/process\.env\.DATABASE_URL/)
  })
})

describe('080 · el banco de preguntas por programa (COM2a)', () => {
  const sql = readFileSync(join(SCRIPTS_DIR, '080-banco-del-programa.sql'), 'utf8')
  const ejecutable = sql.replace(/--.*$/gm, '')

  it('es aditiva e idempotente: solo CREATE ... IF NOT EXISTS, sin DROP ni cambios a datos', () => {
    const creates = [...ejecutable.matchAll(/CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+(IF NOT EXISTS)?/g)]
    expect(creates.length).toBeGreaterThan(0)
    for (const c of creates) expect(c[1], c[0]).toBe('IF NOT EXISTS')
    expect(ejecutable.replace(/ON (DELETE|UPDATE) (CASCADE|SET NULL)/gi, '')).not.toMatch(/\b(DROP|DELETE|UPDATE|TRUNCATE|RENAME|ALTER)\b/i)
  })

  it('tiene su runner con resolveDbTarget y la registra', () => {
    const runner = readFileSync(join(SCRIPTS_DIR, 'run-migration-080.ts'), 'utf8')
    expect(runner).toContain('resolveDbTarget')
    expect(runner).toContain('080-banco-del-programa.sql')
    expect(runner).toContain("recordMigration(sql, '080')")
    expect(runner).not.toMatch(/process\.env\.DATABASE_URL/)
  })
})

describe('081 · el calendario del instituto y los pases de todas las materias (COM4b)', () => {
  const sql = readFileSync(join(SCRIPTS_DIR, '081-calendario-y-pases-del-instituto.sql'), 'utf8')
  const ejecutable = sql.replace(/--.*$/gm, '')

  it('es aditiva e idempotente: IF NOT EXISTS en todo y ningún DROP, DELETE, UPDATE ni TRUNCATE', () => {
    const creates = [...ejecutable.matchAll(/CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+(IF NOT EXISTS)?/g)]
    expect(creates.length).toBeGreaterThan(0)
    for (const c of creates) expect(c[1], c[0]).toBe('IF NOT EXISTS')
    const alters = [...ejecutable.matchAll(/ALTER\s+TABLE\s+\w+\s+ADD\s+COLUMN\s+(IF NOT EXISTS)?/gi)]
    expect(alters.length).toBe(1)
    for (const a of alters) expect(a[1], a[0]).toBe('IF NOT EXISTS')
    expect(ejecutable.replace(/ON (DELETE|UPDATE) (CASCADE|SET NULL)/gi, '').replace(/ALTER\s+TABLE\s+\w+\s+ADD\s+COLUMN\s+IF NOT EXISTS/gi, '')).not.toMatch(/\b(DROP|DELETE|UPDATE|TRUNCATE|RENAME|ALTER)\b/i)
  })

  it('el calendario nace vacío y la tabla de pases cubre los dos alcances de todas las materias', () => {
    expect(ejecutable).toMatch(/calendario\s+JSONB\s+NOT NULL\s+DEFAULT\s+'\[\]'::jsonb/)
    expect(ejecutable).toContain("alcance IN ('mesa_todas', 'cuatrimestral')")
    expect(ejecutable).toMatch(/pago_id\s+INTEGER\s+NULL UNIQUE/)
  })

  it('tiene su runner con resolveDbTarget y la registra', () => {
    const runner = readFileSync(join(SCRIPTS_DIR, 'run-migration-081.ts'), 'utf8')
    expect(runner).toContain('resolveDbTarget')
    expect(runner).toContain('081-calendario-y-pases-del-instituto.sql')
    expect(runner).toContain("recordMigration(sql, '081')")
    expect(runner).not.toMatch(/process\.env\.DATABASE_URL/)
  })
})

describe('082 · «¿Cómo te fue en la mesa?» guarda la respuesta (COM6a)', () => {
  const sql = readFileSync(join(SCRIPTS_DIR, '082-resultados-de-examen.sql'), 'utf8')
  const ejecutable = sql.replace(/--.*$/gm, '')

  it('es aditiva e idempotente: IF NOT EXISTS y ningún DROP, DELETE, UPDATE, TRUNCATE ni ALTER', () => {
    const creates = [...ejecutable.matchAll(/CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+(IF NOT EXISTS)?/g)]
    expect(creates.length).toBeGreaterThan(0)
    for (const c of creates) expect(c[1], c[0]).toBe('IF NOT EXISTS')
    expect(ejecutable.replace(/ON (DELETE|UPDATE) (CASCADE|SET NULL)/gi, '')).not.toMatch(/\b(DROP|DELETE|UPDATE|TRUNCATE|RENAME|ALTER)\b/i)
  })

  it('tiene el índice por materia', () => {
    expect(ejecutable).toMatch(/CREATE INDEX IF NOT EXISTS idx_resultados_de_examen_materia ON resultados_de_examen \(materia_id\)/)
  })

  it('guarda uno de tres valores por persona, materia y turno, y ninguna columna de texto libre ni de nota', () => {
    expect(ejecutable).toContain("resultado IN ('aprobe', 'no_aprobe', 'no_rendi')")
    expect(ejecutable).toMatch(/UNIQUE \(user_id, materia_id, turno\)/)
    expect(ejecutable).toMatch(/materia_id\s+INTEGER\s+NOT NULL REFERENCES teacher_programs\(id\) ON DELETE CASCADE/)
    expect(ejecutable).not.toMatch(/\b(nota|comentario|texto|detalle)\b/i)
  })

  it('tiene su runner con resolveDbTarget y la registra', () => {
    const runner = readFileSync(join(SCRIPTS_DIR, 'run-migration-082.ts'), 'utf8')
    expect(runner).toContain('resolveDbTarget')
    expect(runner).toContain('082-resultados-de-examen.sql')
    expect(runner).toContain("recordMigration(sql, '082')")
  })
})

describe('083 · el aviso cuando se publica la materia pedida (COM8a)', () => {
  const sql = readFileSync(join(SCRIPTS_DIR, '083-aviso-de-materia-publicada.sql'), 'utf8')
  const ejecutable = sql.replace(/--.*$/gm, '')
  // Los tipos de mail de la 065, tal como los lista su CHECK.
  const de065 = [
    ...readFileSync(join(SCRIPTS_DIR, '065-tipos-de-mail-ay.sql'), 'utf8')
      .replace(/--.*$/gm, '')
      .match(/tipo IN \(([^)]*)\)/)![1]
      .matchAll(/'([a-z0-9_]+)'/g),
  ].map((m) => m[1])

  it('es aditiva e idempotente: CREATE ... IF NOT EXISTS, sin DROP de tablas ni de columnas ni DELETE, UPDATE o TRUNCATE', () => {
    const creates = [...ejecutable.matchAll(/CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+(IF NOT EXISTS)?/g)]
    expect(creates.length).toBeGreaterThan(0)
    for (const c of creates) expect(c[1], c[0]).toBe('IF NOT EXISTS')
    expect(ejecutable).not.toMatch(/DROP\s+(TABLE|COLUMN|INDEX)/i)
    expect(ejecutable.replace(/ON (DELETE|UPDATE) (CASCADE|SET NULL)/gi, '')).not.toMatch(/\b(DELETE|UPDATE|TRUNCATE|RENAME)\b/i)
    // el único DROP es el del CHECK viejo de mails_enviados.tipo, con IF EXISTS
    for (const d of ejecutable.matchAll(/DROP\s+CONSTRAINT\s+(IF EXISTS)?/gi)) expect(d[1], d[0]).toBeTruthy()
  })

  it('la tabla guarda el consentimiento: FK con CASCADE, email que puede ser NULL, versión del texto, cuatro estados y una fila por persona y programa', () => {
    expect(ejecutable).toMatch(/CREATE TABLE IF NOT EXISTS avisos_de_pedido/)
    expect(ejecutable).toMatch(/programa_id\s+INTEGER\s+NOT NULL REFERENCES programas_compartidos\(id\) ON DELETE CASCADE/)
    expect(ejecutable).toMatch(/user_id\s+TEXT\s+NOT NULL REFERENCES users\(id\) ON DELETE CASCADE/)
    expect(ejecutable).toMatch(/email\s+TEXT\s+NULL/)
    expect(ejecutable).toMatch(/consentido_el\s+TIMESTAMPTZ\s+NOT NULL/)
    expect(ejecutable).toMatch(/texto_version\s+TEXT\s+NOT NULL/)
    expect(ejecutable).toMatch(/enviado_el\s+TIMESTAMPTZ\s+NULL/)
    expect(ejecutable).toContain("estado IN ('pendiente', 'enviado', 'omitido', 'error')")
    expect(ejecutable).toMatch(/UNIQUE \(programa_id, user_id\)/)
  })

  it('el CHECK nuevo de mails_enviados.tipo nombra todos los tipos de la 065 más materia_publicada', () => {
    expect(de065.length).toBeGreaterThan(5)
    const nuevo = ejecutable.slice(ejecutable.indexOf('tipo IN ('), ejecutable.indexOf(') NOT VALID'))
    const literales = [...nuevo.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])
    for (const t of de065) expect(literales, t).toContain(t)
    expect(literales).toContain('materia_publicada')
    expect(literales.length).toBe(de065.length + 1)
  })

  it('sin hueco: agrega el nuevo NOT VALID, borra los viejos y recién después valida el nuevo', () => {
    const orden = ['ADD CONSTRAINT mails_enviados_tipo_check_cm', ') NOT VALID;', 'DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check_ay;', 'DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check;', 'VALIDATE CONSTRAINT mails_enviados_tipo_check_cm'].map((x) => ejecutable.indexOf(x))
    expect(orden.every((n) => n >= 0)).toBe(true)
    expect([...orden].sort((a, b) => a - b)).toEqual(orden)
  })

  it('tiene su runner con resolveDbTarget, que no vuelve a tocar el CHECK si ya está validado, y la registra', () => {
    const runner = readFileSync(join(SCRIPTS_DIR, 'run-migration-083.ts'), 'utf8')
    expect(runner).toContain('resolveDbTarget')
    expect(runner).toContain('083-aviso-de-materia-publicada.sql')
    expect(runner).toContain('mails_enviados_tipo_check_cm')
    expect(runner).toContain('convalidated')
    expect(runner).toContain("recordMigration(sql, '083')")
    expect(runner).not.toMatch(/process\.env\.DATABASE_URL/)
  })
})
