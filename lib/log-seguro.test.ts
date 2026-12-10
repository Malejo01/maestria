import { describe, expect, it } from 'vitest'
import { errorParaLog, largoParaLog } from './log-seguro'

describe('errorParaLog (BL2)', () => {
  it('un error normal deja nombre y mensaje corto', () => {
    expect(errorParaLog(new TypeError('falló algo'))).toBe('TypeError: falló algo')
  })
  it('no deja emails ni citas largas (una respuesta de alumno)', () => {
    const e = new Error(`no se pudo para ana@escuela.edu.ar con "${'respuesta del alumno '.repeat(5)}"`)
    const s = errorParaLog(e)
    expect(s).not.toContain('ana@')
    expect(s).not.toContain('respuesta del alumno')
  })
  it('un error de esquema se reduce a ruta y código, sin el valor recibido', () => {
    const e = new Error('Type validation failed: Value: {"respuesta":"secreto del chico"}. Error message: [{"code":"invalid_type","path":["questions",0,"question"]}]')
    e.name = 'AI_TypeValidationError'
    const s = errorParaLog(e)
    expect(s).not.toContain('secreto')
    expect(s).toContain('invalid_type en questions.0.question')
  })
  it('no imprime el cuerpo del pedido ni la causa del SDK', () => {
    const e = Object.assign(new Error('Bad Request'), { statusCode: 400, requestBodyValues: { prompt: 'texto privado' }, cause: { x: 'privado' } })
    const s = errorParaLog(e)
    expect(s).toBe('Error 400')
  })
  it('suma el código corto y el nombre de la causa; el mensaje se corta a 150 caracteres', () => {
    const e = Object.assign(new Error('x'.repeat(400)), { code: 'ECONNRESET', cause: new TypeError('privado') })
    const s = errorParaLog(e)
    expect(s.startsWith('Error code=ECONNRESET causa=TypeError: ')).toBe(true)
    expect(s).not.toContain('privado')
    expect(s.length).toBeLessThan(220)
  })
  it('un código largo o raro no se imprime', () => {
    expect(errorParaLog(Object.assign(new Error('a'), { code: 'con espacios y email a@b.com' }))).toBe('Error: a')
  })
  it('un error de proveedor con url o pedido: solo nombre, status y code, sin mensaje', () => {
    const e = Object.assign(new Error('Bad Request: prompt privado'), { statusCode: 429, code: 'rate', url: 'https://api.test/x' })
    expect(errorParaLog(e)).toBe('Error 429 code=rate')
  })
  it('un valor que no es Error se acorta y se filtra', () => {
    expect(errorParaLog('x'.repeat(1000)).length).toBeLessThan(320)
  })
  it('largoParaLog cuenta caracteres sin mostrar el texto', () => {
    expect(largoParaLog('hola')).toBe('4 caracteres')
    expect(largoParaLog(undefined)).toBe('0 caracteres')
  })
})
