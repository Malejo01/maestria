import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * COM8a y COM8b · El aviso cuando se publica la materia pedida: la tabla `avisos_de_pedido` (083), la válvula `tieneLa083`, el mail al
 * publicar y el borrado del email. La base es una tabla en memoria; `fetch` SIEMPRE es un espía (ningún mail real, ninguna IA).
 */
interface Fila {
  id: number
  user_id: string
  email: string | null
  estado: string
  consentido_el: Date
  enviado_el: Date | null
  materia: string
  instituto: string
  instituto_slug: string | null
}

const m = vi.hoisted(() => ({
  con083: true,
  filas: [] as unknown[],
  consultas: [] as string[],
  insertados: [] as unknown[][],
  reservar: vi.fn(),
  cerrar: vi.fn(),
  tiene054: vi.fn(),
  acepta: vi.fn(),
  prodReal: false,
  falla: false,
  captura: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (strings: TemplateStringsArray, ...v: unknown[]) => {
    const q = strings.join('?').replace(/\s+/g, ' ')
    m.consultas.push(q)
    if (m.falla) throw new Error('caída de la base')
    const filas = m.filas as Fila[]
    if (q.includes('to_regclass')) return [{ tabla: m.con083 ? 'avisos_de_pedido' : null }]
    if (q.includes('INSERT INTO avisos_de_pedido')) {
      m.insertados.push(v)
      return []
    }
    if (q.includes('SELECT a.id')) return filas.filter((f) => f.estado === 'pendiente' && f.email)
    if (q.includes("SET estado = 'enviado'")) {
      const f = filas.find((x) => x.id === v[0])!
      f.estado = 'enviado'
      f.email = null
      f.enviado_el = new Date()
      return []
    }
    if (q.includes("SET estado = 'omitido', email = NULL WHERE id = ")) {
      const f = filas.find((x) => x.id === v[0])!
      f.estado = 'omitido'
      f.email = null
      return []
    }
    if (q.includes("SET estado = 'error'")) {
      const f = filas.find((x) => x.id === v[0])!
      f.estado = 'error'
      f.email = null
      return []
    }
    if (q.includes('WHERE programa_id = ?') && q.includes('SET email = NULL')) {
      const tocadas = filas.filter((f) => f.email && f.estado === 'pendiente')
      for (const f of tocadas) {
        f.email = null
        f.estado = 'omitido'
      }
      return tocadas.map((f) => ({ id: f.id }))
    }
    if (q.includes('consentido_el < NOW()')) {
      const dias = Number(v[0])
      const tocadas = filas.filter((f) => f.email && Date.now() - f.consentido_el.getTime() > dias * 86_400_000)
      for (const f of tocadas) {
        f.email = null
        f.estado = f.estado === 'enviado' ? f.estado : 'omitido'
      }
      return tocadas.map((f) => ({ id: f.id }))
    }
    throw new Error(`consulta no prevista: ${q}`)
  }),
}))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: vi.fn() }))
vi.mock('@/lib/email/enviar-server', () => ({ produccionRealAhora: async () => m.prodReal }))
vi.mock('@/lib/email/preferencias-server', () => ({ tieneLa054: m.tiene054 }))
vi.mock('@/lib/email/registro-server', () => ({ reservarEnvio: m.reservar, cerrarEnvio: m.cerrar }))
vi.mock('@/lib/email/tipos-server', () => ({ elCheckAceptaElTipo: m.acepta }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/programas-compartidos-lectura-server', () => ({ DEPENDENCIAS_REALES_DE_LECTURA: {}, leerArchivoDePrograma: vi.fn() }))

import { DIAS_QUE_VIVE_EL_EMAIL } from '@/lib/pedido-de-materia'
import {
  avisarMateriaPublicada,
  barrerEmailsViejosDelAviso,
  borrarEmailsDelAviso,
  elAvisoPuedeSalir,
  guardarAvisoDelPedido,
  olvidarLa083,
  tieneLa083,
} from '@/lib/pedido-de-materia-server'

const ENV = {
  MAESTRIA_MAILS_ACTIVOS: '1',
  MAESTRIA_AVISO_MATERIA_PUBLICADA: '1',
  AUTH_RESEND_KEY: 'k',
  AUTH_EMAIL_FROM: 'MaestrIA <a@b.co>',
  ADMIN_EMAILS: 'admin@ejemplo.com',
}
const fila = (extra: Partial<Fila> = {}): Fila => ({
  id: 1,
  user_id: 'guest_1',
  email: 'stg-com8-1@example.com',
  estado: 'pendiente',
  consentido_el: new Date(),
  enviado_el: null,
  materia: 'Lengua y Literatura',
  instituto: 'Instituto Demo',
  instituto_slug: 'instituto-demo',
  ...extra,
})
const espia = (estado = 200) => vi.fn(async (..._a: unknown[]) => new Response(JSON.stringify({ id: 're_1' }), { status: estado }))
const cuerpo = (f: ReturnType<typeof espia>, n = 0) => JSON.parse((f.mock.calls[n][1] as { body: string }).body)

beforeEach(() => {
  m.con083 = true
  m.filas = [fila()]
  m.consultas = []
  m.insertados = []
  m.prodReal = false
  m.falla = false
  m.reservar.mockReset().mockResolvedValue(11)
  m.cerrar.mockReset().mockResolvedValue(undefined)
  m.tiene054.mockReset().mockResolvedValue(true)
  m.acepta.mockReset().mockResolvedValue(true)
  m.captura.mockReset()
  olvidarLa083()
})

describe('la válvula tieneLa083', () => {
  it('con la tabla, sí, y se recuerda', async () => {
    expect(await tieneLa083()).toBe(true)
    const antes = m.consultas.length
    expect(await tieneLa083()).toBe(true)
    expect(m.consultas.length).toBe(antes)
  })
  it('sin la tabla, no, y no se insiste con la consulta unos minutos', async () => {
    m.con083 = false
    expect(await tieneLa083(1000)).toBe(false)
    m.con083 = true
    expect(await tieneLa083(2000)).toBe(false)
    expect(await tieneLa083(1000 + 6 * 60 * 1000)).toBe(true)
  })
  it('si la base falla, no, y no lanza', async () => {
    m.falla = true
    expect(await tieneLa083()).toBe(false)
  })
})

describe('elAvisoPuedeSalir (COM8c)', () => {
  it('con las cinco guardas, sí', async () => {
    expect(await elAvisoPuedeSalir(ENV)).toBe(true)
    expect(m.acepta).toHaveBeenCalledWith('materia_publicada')
  })
  it.each([
    ['sin MAESTRIA_AVISO_MATERIA_PUBLICADA', { MAESTRIA_AVISO_MATERIA_PUBLICADA: undefined }],
    ['sin MAESTRIA_MAILS_ACTIVOS', { MAESTRIA_MAILS_ACTIVOS: '0' }],
    ['sin Resend', { AUTH_EMAIL_FROM: '' }],
  ])('%s: no, y sin tocar la base', async (_t, cambio) => {
    expect(await elAvisoPuedeSalir({ ...ENV, ...cambio })).toBe(false)
    expect(m.consultas).toHaveLength(0)
  })
  it('sin la 083: no', async () => {
    m.con083 = false
    expect(await elAvisoPuedeSalir(ENV)).toBe(false)
  })
  it('sin el tipo en el CHECK: no', async () => {
    m.acepta.mockResolvedValue(false)
    expect(await elAvisoPuedeSalir(ENV)).toBe(false)
  })
  it('si algo falla, no, y no lanza', async () => {
    m.acepta.mockRejectedValue(new Error('caída'))
    expect(await elAvisoPuedeSalir(ENV)).toBe(false)
  })
})

describe('guardarAvisoDelPedido (COM8a)', () => {
  it('guarda una fila con el email, el texto que vio y un solo aviso por persona y programa', async () => {
    expect(await guardarAvisoDelPedido({ programaId: 7, userId: 'guest_1', email: 'stg-com8-1@example.com', textoVersion: 'v1' })).toBe('guardado')
    const q = m.consultas.find((x) => x.includes('INSERT INTO avisos_de_pedido'))!
    expect(q).toContain("'pendiente'")
    expect(q).toMatch(/ON CONFLICT \(programa_id, user_id\)/)
    expect(m.insertados[0]).toEqual(expect.arrayContaining([7, 'guest_1', 'stg-com8-1@example.com', 'v1']))
  })
  it('sin la 083 no guarda nada', async () => {
    m.con083 = false
    expect(await guardarAvisoDelPedido({ programaId: 7, userId: 'g', email: 'a@b.co', textoVersion: 'v1' })).toBe('sin_migracion')
    expect(m.insertados).toHaveLength(0)
  })
})

describe('avisarMateriaPublicada (COM8b)', () => {
  it('1 · sin MAESTRIA_AVISO_MATERIA_PUBLICADA no llama a fetch, no toca la base y la fila queda pendiente con el email', async () => {
    const f = espia()
    const r = await avisarMateriaPublicada(7, { ...ENV, MAESTRIA_AVISO_MATERIA_PUBLICADA: undefined }, f as never)
    expect(r.estado).toBe('apagado')
    expect(f).not.toHaveBeenCalled()
    expect(m.consultas).toHaveLength(0)
    expect((m.filas as Fila[])[0]).toMatchObject({ estado: 'pendiente', email: 'stg-com8-1@example.com' })
  })
  it.each([
    ['sin MAESTRIA_MAILS_ACTIVOS', { MAESTRIA_MAILS_ACTIVOS: '0' }],
    ['sin Resend', { AUTH_RESEND_KEY: '' }],
    ['con la variable en 0', { MAESTRIA_AVISO_MATERIA_PUBLICADA: '0' }],
  ])('1 · %s: apagado, sin fetch y la fila intacta', async (_t, cambio) => {
    const f = espia()
    expect((await avisarMateriaPublicada(7, { ...ENV, ...cambio }, f as never)).estado).toBe('apagado')
    expect(f).not.toHaveBeenCalled()
    expect((m.filas as Fila[])[0].estado).toBe('pendiente')
  })
  it('sin la 083 o sin el tipo en el CHECK, no manda', async () => {
    const f = espia()
    m.con083 = false
    expect((await avisarMateriaPublicada(7, ENV, f as never)).estado).toBe('sin_migracion')
    m.con083 = true
    olvidarLa083()
    m.acepta.mockResolvedValue(false)
    expect((await avisarMateriaPublicada(7, ENV, f as never)).estado).toBe('sin_migracion')
    expect(f).not.toHaveBeenCalled()
  })
  it('2 · con las tres guardas: un envío a la dirección de la fila, con su clave, y la fila queda enviada con el email en NULL', async () => {
    m.filas = [fila({ email: 'admin@ejemplo.com' })]
    const f = espia()
    const r = await avisarMateriaPublicada(7, ENV, f as never)
    expect(r).toMatchObject({ estado: 'enviado', enviados: 1, omitidos: 0, errores: 0 })
    expect(f).toHaveBeenCalledTimes(1)
    const [url, init] = f.mock.calls[0] as [string, { headers: Record<string, string> }]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers['Idempotency-Key']).toBe('materia-publicada:7:guest_1')
    const c = cuerpo(f)
    expect(c.to).toEqual(['admin@ejemplo.com'])
    expect(c.subject).toBe('Ya está Lengua y Literatura para practicar')
    expect(c.text).toContain('/i/instituto-demo')
    expect(m.reservar).toHaveBeenCalledWith('guest_1', 'materia_publicada', 'materia-7')
    expect(m.cerrar).toHaveBeenCalledWith(11, { estado: 'enviado', resendId: 're_1' })
    expect((m.filas as Fila[])[0]).toMatchObject({ estado: 'enviado', email: null })
    expect((m.filas as Fila[])[0].enviado_el).toBeInstanceOf(Date)
  })
  it('2 · publicar, archivar y publicar otra vez no manda un segundo mail', async () => {
    m.filas = [fila({ email: 'admin@ejemplo.com' })]
    const f = espia()
    await avisarMateriaPublicada(7, ENV, f as never)
    await borrarEmailsDelAviso(7) // archivar
    await avisarMateriaPublicada(7, ENV, f as never) // publicar otra vez
    expect(f).toHaveBeenCalledTimes(1)
    expect((m.filas as Fila[])[0].estado).toBe('enviado')
  })
  it('2 · si el registro dice que ese envío ya estaba reservado, no manda y la fila queda como está (no se marca enviada)', async () => {
    m.filas = [fila({ email: 'admin@ejemplo.com' })]
    m.reservar.mockResolvedValue(null)
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const f = espia()
    await avisarMateriaPublicada(7, ENV, f as never)
    expect(f).not.toHaveBeenCalled()
    expect((m.filas as Fila[])[0]).toMatchObject({ estado: 'pendiente', email: 'admin@ejemplo.com' })
    expect(aviso.mock.calls.flat().join(' ')).not.toContain('admin@ejemplo.com')
    aviso.mockRestore()
  })
  it('3 · fuera de producción real, una dirección que no es de admin se omite y su email queda en NULL', async () => {
    const f = espia()
    const r = await avisarMateriaPublicada(7, ENV, f as never)
    expect(r).toMatchObject({ enviados: 0, omitidos: 1 })
    expect(f).not.toHaveBeenCalled()
    expect((m.filas as Fila[])[0]).toMatchObject({ estado: 'omitido', email: null })
  })
  it('3 · delivered@resend.dev sí sale fuera de producción real', async () => {
    m.filas = [fila({ email: 'delivered@resend.dev' })]
    const f = espia()
    await avisarMateriaPublicada(7, ENV, f as never)
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('en producción real sale a quien lo pidió', async () => {
    m.prodReal = true
    const f = espia()
    await avisarMateriaPublicada(7, ENV, f as never)
    expect(f).toHaveBeenCalledTimes(1)
    expect(cuerpo(f).to).toEqual(['stg-com8-1@example.com'])
  })
  it('4 · Resend responde 500: la fila queda en error con el email en NULL (definitivo), el registro se cierra y nada lanza', async () => {
    m.filas = [fila({ email: 'admin@ejemplo.com' })]
    const f = espia(500)
    const r = await avisarMateriaPublicada(7, ENV, f as never)
    expect(r).toMatchObject({ estado: 'error', enviados: 0, errores: 1 })
    expect((m.filas as Fila[])[0]).toMatchObject({ estado: 'error', email: null })
    expect(m.cerrar).toHaveBeenCalledWith(11, { estado: 'error', motivo: 'resend_500' })
  })
  it('4 · un fetch que lanza cierra la reserva como error y la fila no termina en enviado; otra corrida no manda nada', async () => {
    m.filas = [fila({ email: 'admin@ejemplo.com' })]
    const roto = vi.fn(async () => {
      throw new Error('red')
    })
    expect((await avisarMateriaPublicada(7, ENV, roto as never)).estado).toBe('error')
    expect(m.cerrar).toHaveBeenCalledWith(11, { estado: 'error', motivo: 'resend_red' })
    expect((m.filas as Fila[])[0]).toMatchObject({ estado: 'error', email: null })
    const ok = espia()
    await avisarMateriaPublicada(7, ENV, ok as never)
    expect(ok).not.toHaveBeenCalled()
    expect((m.filas as Fila[])[0].estado).toBe('error')
  })
  it('4 · una base caída no lanza', async () => {
    m.falla = true
    olvidarLa083()
    expect((await avisarMateriaPublicada(7, ENV, espia() as never)).estado).not.toBe('enviado')
  })
  it('sin filas pendientes no manda nada', async () => {
    m.filas = []
    const f = espia()
    expect((await avisarMateriaPublicada(7, ENV, f as never)).estado).toBe('sin_pendientes')
    expect(f).not.toHaveBeenCalled()
  })
  it('el SQL solo mira filas pendientes o con error, con email, de un programa publicado', async () => {
    await avisarMateriaPublicada(7, ENV, espia() as never)
    const q = m.consultas.find((x) => x.includes('SELECT a.id'))!
    expect(q).toContain("p.estado = 'publicado'")
    expect(q).toContain("a.estado = 'pendiente'")
    expect(q).toContain('a.email IS NOT NULL')
  })
})

describe('el email se borra (C294)', () => {
  it('al archivar el borrador, borra el email de lo que seguía pendiente', async () => {
    expect(await borrarEmailsDelAviso(7)).toBe(1)
    expect((m.filas as Fila[])[0]).toMatchObject({ estado: 'omitido', email: null })
  })
  it('6 · el barrido borra el email de una fila de 91 días sin publicar y deja la de 10 días', async () => {
    m.filas = [fila({ id: 1, consentido_el: new Date(Date.now() - 91 * 86_400_000) }), fila({ id: 2, user_id: 'guest_2', consentido_el: new Date(Date.now() - 10 * 86_400_000) })]
    expect(DIAS_QUE_VIVE_EL_EMAIL).toBe(90)
    expect(await barrerEmailsViejosDelAviso()).toBe(1)
    const [vieja, nueva] = m.filas as Fila[]
    expect(vieja).toMatchObject({ email: null, estado: 'omitido' })
    expect(nueva.email).toBe('stg-com8-1@example.com')
  })
  it('sin la 083 no hace nada y no lanza', async () => {
    m.con083 = false
    expect(await barrerEmailsViejosDelAviso()).toBe(0)
    expect(await borrarEmailsDelAviso(7)).toBe(0)
  })
})
