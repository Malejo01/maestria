import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { DIAS_DE_VIDA_DEL_TOKEN, firmarBaja, leerBaja, urlDeBaja, urlDeBajaUnClic } from '@/lib/email/baja'

const SECRETO = 'secreto-de-prueba'
const AHORA = new Date('2026-11-30T12:00:00Z')

describe('token de baja', () => {
  it('uno válido devuelve el docente y el tipo', () => {
    const token = firmarBaja({ userId: 'doc-1', tipo: 'semanal' }, AHORA, SECRETO)
    expect(leerBaja(token, AHORA, SECRETO)).toEqual({ ok: true, userId: 'doc-1', tipo: 'semanal' })
  })

  it('acepta el tipo «todo» y ids con barras verticales', () => {
    const token = firmarBaja({ userId: 'a|b|c', tipo: 'todo' }, AHORA, SECRETO)
    expect(leerBaja(token, AHORA, SECRETO)).toEqual({ ok: true, userId: 'a|b|c', tipo: 'todo' })
  })

  it('sigue vigente a los 89 días y vence a los 90', () => {
    const token = firmarBaja({ userId: 'doc-1', tipo: 'practico' }, AHORA, SECRETO)
    const dia = 86_400_000
    expect(leerBaja(token, new Date(AHORA.getTime() + (DIAS_DE_VIDA_DEL_TOKEN - 1) * dia), SECRETO).ok).toBe(true)
    expect(leerBaja(token, new Date(AHORA.getTime() + DIAS_DE_VIDA_DEL_TOKEN * dia), SECRETO)).toEqual({ ok: false, motivo: 'vencido' })
  })

  it('uno adulterado no pasa (carga cambiada)', () => {
    const token = firmarBaja({ userId: 'doc-1', tipo: 'semanal' }, AHORA, SECRETO)
    const [, firma] = token.split('.')
    const otraCarga = Buffer.from(`doc-2|semanal|${Math.floor(AHORA.getTime() / 1000) + 999_999}`).toString('base64url')
    expect(leerBaja(`${otraCarga}.${firma}`, AHORA, SECRETO)).toEqual({ ok: false, motivo: 'firma' })
  })

  it('uno firmado con otro secreto no pasa', () => {
    const token = firmarBaja({ userId: 'doc-1', tipo: 'semanal' }, AHORA, 'otro')
    expect(leerBaja(token, AHORA, SECRETO)).toEqual({ ok: false, motivo: 'firma' })
  })

  it('basura, vacío y sin punto son mal formados', () => {
    for (const t of ['', 'abc', 'a.b.c', '.', null, undefined, 'x'.repeat(700)]) {
      expect(leerBaja(t as string, AHORA, SECRETO).ok).toBe(false)
    }
  })

  it('las URL llevan el token escapado', () => {
    const token = firmarBaja({ userId: 'doc-1', tipo: 'semanal' }, AHORA, SECRETO)
    expect(urlDeBaja(token)).toContain('/avisos-mail/baja?t=')
    expect(urlDeBajaUnClic(token)).toContain('/api/avisos-mail/baja?t=')
  })

  it('la firma lleva separación de dominio: una firma sin el prefijo «baja-mail:» no vale', () => {
    const carga = Buffer.from(`doc-1|todo|${Math.floor(AHORA.getTime() / 1000) + 1000}`).toString('base64url')
    const sinPrefijo = createHmac('sha256', SECRETO).update(carga).digest('base64url')
    const conPrefijo = createHmac('sha256', SECRETO).update(`baja-mail:${carga}`).digest('base64url')
    expect(leerBaja(`${carga}.${sinPrefijo}`, AHORA, SECRETO)).toEqual({ ok: false, motivo: 'firma' })
    expect(leerBaja(`${carga}.${conPrefijo}`, AHORA, SECRETO)).toEqual({ ok: true, userId: 'doc-1', tipo: 'todo' })
  })
})
