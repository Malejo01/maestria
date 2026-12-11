import { describe, expect, it } from 'vitest'
import {
  armarMail,
  destinatarioPermitido,
  emailDisponible,
  esProduccionReal,
  ipDelPedido,
  evaluarCodigo,
  generarCodigo,
  hashDelCodigo,
  normalizarCodigo,
  normalizarEmail,
  pedidoPermitido,
  resolverIdDeCuenta,
  venceElCodigo,
} from '@/lib/ingreso-email'

const ahora = new Date('2026-11-30T12:00:00Z')
const hash = (c: string) => hashDelCodigo('a@b.com', c, 's')

describe('regla de cuenta única', () => {
  it('con email existente usa el id del usuario que ya existe', () => {
    expect(resolverIdDeCuenta('uuid-nuevo', { id: '1098765' })).toBe('1098765')
  })
  it('Google después de email: el id es el del usuario creado por email', () => {
    expect(resolverIdDeCuenta('sub-de-google', { id: 'uuid-del-email' })).toBe('uuid-del-email')
  })
  it('un usuario de Google existente conserva exactamente su id', () => {
    expect(resolverIdDeCuenta('1098765', { id: '1098765' })).toBe('1098765')
  })
  it('sin usuario previo usa el del proveedor', () => {
    expect(resolverIdDeCuenta('uuid-nuevo', null)).toBe('uuid-nuevo')
  })
})

describe('límite de pedidos', () => {
  it('permite 5 y rechaza el 6.º en la hora', () => {
    expect([1, 2, 3, 4, 5].every(pedidoPermitido)).toBe(true)
    expect(pedidoPermitido(6)).toBe(false)
  })
})

describe('verificación del código', () => {
  const guardado = { token: hash('123456'), expires: venceElCodigo(ahora) }
  it('vence a los 10 minutos', () => {
    expect(venceElCodigo(ahora).getTime() - ahora.getTime()).toBe(10 * 60_000)
    expect(evaluarCodigo({ guardado, hashRecibido: hash('123456'), intentosVigentes: 1, ahora: new Date(ahora.getTime() + 9 * 60_000) })).toBe('ok')
    expect(evaluarCodigo({ guardado, hashRecibido: hash('123456'), intentosVigentes: 1, ahora: new Date(ahora.getTime() + 10 * 60_000) })).toBe('vencido')
  })
  it('un código equivocado no entra', () => {
    expect(evaluarCodigo({ guardado, hashRecibido: hash('000000'), intentosVigentes: 1, ahora })).toBe('incorrecto')
  })
  it('un código ya usado (sin fila) no sirve', () => {
    expect(evaluarCodigo({ guardado: null, hashRecibido: hash('123456'), intentosVigentes: 1, ahora })).toBe('sin_codigo')
  })
  it('después de 5 intentos ni el código correcto sirve', () => {
    expect(evaluarCodigo({ guardado, hashRecibido: hash('123456'), intentosVigentes: 5, ahora })).toBe('ok')
    expect(evaluarCodigo({ guardado, hashRecibido: hash('123456'), intentosVigentes: 6, ahora })).toBe('sin_intentos')
  })
  it('lo guardado es un hash, no el código', () => {
    expect(guardado.token).not.toContain('123456')
    expect(guardado.token).toHaveLength(64)
  })
})

describe('formato', () => {
  it('genera 6 dígitos', () => {
    for (let i = 0; i < 50; i++) expect(generarCodigo()).toMatch(/^\d{6}$/)
  })
  it('normaliza el código y el email', () => {
    expect(normalizarCodigo('123 456')).toBe('123456')
    expect(normalizarCodigo('12345')).toBeNull()
    expect(normalizarCodigo('abcdef')).toBeNull()
    expect(normalizarEmail('  Ana@Ejemplo.COM ')).toBe('ana@ejemplo.com')
    expect(normalizarEmail('no-es-un-email')).toBeNull()
  })
})

describe('válvula', () => {
  it('sin clave o sin remitente la opción no existe', () => {
    expect(emailDisponible({})).toBe(false)
    expect(emailDisponible({ AUTH_RESEND_KEY: 'k' })).toBe(false)
    expect(emailDisponible({ AUTH_EMAIL_FROM: 'MaestrIA <a@b.com>' })).toBe(false)
    expect(emailDisponible({ AUTH_RESEND_KEY: 'k', AUTH_EMAIL_FROM: 'MaestrIA <a@b.com>' })).toBe(true)
  })
})

describe('destinatarios fuera de producción', () => {
  const f = { produccionReal: false, adminEmails: 'Admin@x.com, otro@x.com' }
  it('sólo la dirección de prueba y los admins', () => {
    expect(destinatarioPermitido('delivered@resend.dev', f)).toBe(true)
    expect(destinatarioPermitido('admin@x.com', f)).toBe(true)
    expect(destinatarioPermitido('docente@escuela.edu.ar', f)).toBe(false)
  })
  it('en producción real se manda a cualquiera', () => {
    expect(destinatarioPermitido('docente@escuela.edu.ar', { produccionReal: true })).toBe(true)
  })
  it('producción real exige NODE_ENV production y base no staging', () => {
    expect(esProduccionReal('production', 'production')).toBe(true)
    expect(esProduccionReal('production', 'staging')).toBe(false)
    expect(esProduccionReal('development', 'production')).toBe(false)
  })
})

describe('mail', () => {
  it('lleva el código, el vencimiento y el aviso, sin imágenes externas', () => {
    const m = armarMail('123456')
    expect(m.asunto).toBe('Tu código para entrar a MaestrIA')
    expect(m.texto).toBe('Tu código para entrar a MaestrIA: 123456. Vence en 10 minutos. Si no lo pediste, ignorá este mail.')
    expect(m.html).toContain('123456')
    expect(m.html).not.toMatch(/<img|https?:\/\//)
  })
})

describe('seguridad de la cuenta única', () => {
  it('un Google con email sin verificar no entra', async () => {
    const { googleConEmailVerificado } = await import('@/lib/ingreso-email')
    expect(googleConEmailVerificado('google', { email_verified: true })).toBe(true)
    expect(googleConEmailVerificado('google', { email_verified: false })).toBe(false)
    expect(googleConEmailVerificado('google', {})).toBe(false)
    expect(googleConEmailVerificado('google', undefined)).toBe(false)
    expect(googleConEmailVerificado('email-codigo', undefined)).toBe(true)
  })
  it('en producción sin AUTH_SECRET no hay secreto de respaldo', async () => {
    const { secretoDelHmac } = await import('@/lib/ingreso-email')
    expect(() => secretoDelHmac({ NODE_ENV: 'production' })).toThrow()
    expect(secretoDelHmac({ NODE_ENV: 'production', AUTH_SECRET: 's' })).toBe('s')
    expect(secretoDelHmac({ NODE_ENV: 'development' })).toBeTruthy()
  })
  it('la IP se guarda como hash y el tope diario se configura', async () => {
    const { hashDeIp, ipDelPedido, topeDiario } = await import('@/lib/ingreso-email')
    expect(hashDeIp('1.2.3.4', 's')).not.toContain('1.2.3.4')
    expect(hashDeIp('1.2.3.4', 's')).toBe(hashDeIp('1.2.3.4', 's'))
    expect(ipDelPedido('9.9.9.9, 10.0.0.1')).toBe('9.9.9.9')
    expect(ipDelPedido(null)).toBe('desconocida')
    expect(topeDiario({})).toBe(300)
    expect(topeDiario({ MAESTRIA_MODELO_X: '1', MAESTRIA_MAILS_CODIGO_DIA: '50' })).toBe(50)
    expect(topeDiario({ MAESTRIA_MAILS_CODIGO_DIA: 'x' })).toBe(300)
  })
})

describe('ipDelPedido (LS287)', () => {
  it('prefiere la IP que pone la plataforma a la primera de x-forwarded-for, que el cliente puede escribir', () => {
    expect(ipDelPedido('1.2.3.4, 9.9.9.9', '9.9.9.9')).toBe('9.9.9.9')
    expect(ipDelPedido('1.2.3.4', null)).toBe('1.2.3.4')
    expect(ipDelPedido(null, '9.9.9.9')).toBe('9.9.9.9')
    expect(ipDelPedido(null, null)).toBe('desconocida')
  })
})
