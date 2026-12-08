import { beforeEach, describe, expect, it, vi } from 'vitest'

// Una «base» mínima en memoria: reconoce las consultas por su texto.
const estado = { tabla: true as boolean, usuario: { email: 'profe@ejemplo.test', role: 'DOCENTE', is_guest: false, ejemplo: false } as Record<string, unknown> | null, filas: new Set<string>(), consultas: [] as string[], grupoEjemplo: false, ultimo: [] as unknown[], columna: true, consent: false }

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?')
    estado.consultas.push(texto)
    if (texto.includes('to_regclass')) return [{ tabla: estado.tabla ? 'hitos_docente' : null, columna: estado.columna }]
    if (texto.includes('SELECT consentimiento_meta')) return estado.filas.has(`${valores[0]}|registro`) ? [{ consentimiento_meta: estado.consent }] : []
    if (texto.includes('UPDATE hitos_docente')) { estado.consent = valores[0] as boolean; return [] }
    if (texto.includes('FROM users WHERE id')) return estado.usuario ? [estado.usuario] : []
    if (texto.includes('FROM classrooms c WHERE')) return [{ ejemplo: estado.grupoEjemplo }]
    if (texto.includes('FROM hitos_docente WHERE')) return estado.filas.has(`${valores[0]}|${valores[1]}`) ? [{ ya: 1 }] : []
    if (texto.includes('INSERT INTO hitos_docente')) {
      const clave = `${valores[0]}|${valores[1]}`
      if (estado.filas.has(clave)) return []
      estado.filas.add(clave)
      estado.ultimo = valores
      estado.consent = valores[valores.length - 1] as boolean
      return [{ hito: valores[1] }]
    }
    return []
  }),
}))
vi.mock('next/server', () => ({ after: () => { throw new Error('fuera de un pedido') } }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'meta|AD-PRUEBA|2026-12-07|meta|cpc|ad-prueba' }) }) }))

import { consintioMeta, guardarConsentimientoMeta, marcarHito, marcarRegistro, olvidarLa064, tieneLa064 } from './hitos-server'

beforeEach(() => {
  olvidarLa064()
  estado.tabla = true
  estado.usuario = { email: 'profe@ejemplo.test', role: 'DOCENTE', is_guest: false, ejemplo: false }
  estado.filas.clear()
  estado.consultas.length = 0
  estado.grupoEjemplo = false
  estado.columna = true
  estado.consent = false
  delete process.env.ADMIN_EMAILS
})

describe('marcarHito', () => {
  it('es idempotente: dos llamadas, una fila; sólo la primera devuelve true', async () => {
    expect(await marcarHito('u1', 'primera_tarea')).toBe(true)
    expect(await marcarHito('u1', 'primera_tarea')).toBe(false)
    expect(estado.filas.size).toBe(1)
    expect(estado.consultas.some((c) => c.includes('ON CONFLICT (user_id, hito) DO NOTHING'))).toBe(true)
  })
  it('hitos distintos son filas distintas', async () => {
    await marcarHito('u1', 'primera_tarea')
    await marcarHito('u1', 'primer_pago')
    expect(estado.filas.size).toBe(2)
  })
  it('sin la 064 no consulta nada más y no tira', async () => {
    estado.tabla = false
    await expect(marcarHito('u1', 'primera_tarea')).resolves.toBe(false)
    expect(estado.consultas).toHaveLength(1)
    expect(estado.consultas[0]).toContain('to_regclass')
  })
  it('si la base falla, no la insiste unos segundos', async () => {
    const { sql } = await import('@/lib/db')
    vi.mocked(sql).mockRejectedValueOnce(new Error('caída'))
    expect(await tieneLa064(1000)).toBe(false)
    const antes = estado.consultas.length
    expect(await tieneLa064(2000)).toBe(false)
    expect(estado.consultas.length).toBe(antes)
  })
  it('si el hito ya existe, corta antes de leer al usuario', async () => {
    await marcarHito('u1', 'primera_tarea')
    estado.consultas.length = 0
    expect(await marcarHito('u1', 'primera_tarea')).toBe(false)
    expect(estado.consultas.some((c) => c.includes('FROM users'))).toBe(false)
  })
  it('recuerda que no hay 064 un rato (no consulta de nuevo)', async () => {
    estado.tabla = false
    expect(await tieneLa064(1000)).toBe(false)
    expect(await tieneLa064(2000)).toBe(false)
    expect(estado.consultas).toHaveLength(1)
  })
  it('un admin no genera hitos', async () => {
    process.env.ADMIN_EMAILS = 'otra@ejemplo.test, Profe@Ejemplo.test'
    expect(await marcarHito('u1', 'primera_tarea')).toBe(false)
    expect(estado.filas.size).toBe(0)
  })
  it('un invitado no genera hitos', async () => {
    estado.usuario = { email: null, role: 'ALUMNO', is_guest: true, ejemplo: false }
    expect(await marcarHito('g1', 'registro')).toBe(false)
  })
  it('un usuario de ejemplo no genera hitos', async () => {
    estado.usuario = { email: 'x@ejemplo.test', role: 'DOCENTE', is_guest: false, ejemplo: true }
    expect(await marcarHito('u1', 'primera_materia')).toBe(false)
  })
  it('un alumno no genera hitos de docente', async () => {
    estado.usuario = { email: 'a@ejemplo.test', role: 'ALUMNO', is_guest: false, ejemplo: false }
    expect(await marcarHito('a1', 'primer_alumno')).toBe(false)
  })
  it('un grupo de ejemplo no cuenta; uno común sí', async () => {
    estado.grupoEjemplo = true
    expect(await marcarHito('u1', 'primera_tarea', { deGrupo: 7 })).toBe(false)
    estado.grupoEjemplo = false
    expect(await marcarHito('u1', 'primera_tarea', { deGrupo: 7 })).toBe(true)
  })
  it('un usuario que no existe no genera nada', async () => {
    estado.usuario = null
    expect(await marcarHito('nadie', 'primera_tarea')).toBe(false)
  })
  it('nunca tira, aunque la base falle', async () => {
    const { sql } = await import('@/lib/db')
    vi.mocked(sql).mockRejectedValueOnce(new Error('caída'))
    await expect(marcarHito('u1', 'primera_tarea')).resolves.toBe(false)
  })
})

describe('marcarRegistro', () => {
  it('guarda el canal y las UTM de la cookie en la fila registro', async () => {
    expect(await marcarRegistro('u1')).toBe(true)
    expect(estado.filas.has('u1|registro')).toBe(true)
    expect(estado.ultimo.slice(3, 8)).toEqual(['meta', 'AD-PRUEBA', 'meta', 'cpc', 'ad-prueba'])
    expect(estado.ultimo[8]).toBe(false) // sin aceptar las cookies, no hay consentimiento
  })
})

describe('consentimiento de Meta', () => {
  it('el registro lo guarda sólo si se aceptó; otro hito, nunca', async () => {
    await marcarRegistro('u1', null, true)
    expect(await consintioMeta('u1')).toBe(true)
    await marcarHito('u1', 'primera_tarea', { consentimientoMeta: true })
    expect(estado.ultimo[8]).toBe(false)
  })
  it('sin la 064, sin la columna o sin fila: false, sin tirar', async () => {
    expect(await consintioMeta('nadie')).toBe(false)
    olvidarLa064()
    estado.columna = false
    expect(await consintioMeta('u1')).toBe(false)
    await expect(guardarConsentimientoMeta('u1', true)).resolves.toBeUndefined()
  })
  it('guardarConsentimientoMeta cambia la fila registro', async () => {
    await marcarRegistro('u1', null, true)
    await guardarConsentimientoMeta('u1', false)
    expect(await consintioMeta('u1')).toBe(false)
  })
})
