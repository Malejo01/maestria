import { describe, expect, it } from 'vitest'
import {
  AHORA,
  CASOS_MALOS,
  CLAIM,
  abrir,
  claimsDelLaunch,
  crearPlataformaFalsa,
  firmaValida,
  launchValido,
  type Escenario,
  type Plataforma,
} from './plataforma-falsa'

const plataforma = crearPlataformaFalsa()

/** En qué difiere un escenario del válido: claims y cabecera del token, si la firma verifica y el resto del escenario. */
function diferencias(p: Plataforma, malo: Escenario): string[] {
  const valido = launchValido(p)
  const a = abrir(valido.idToken)
  const b = abrir(malo.idToken)
  const distintos = (x: object, y: object, prefijo: string) =>
    [...new Set([...Object.keys(x), ...Object.keys(y)])]
      .filter((k) => JSON.stringify(x[k as keyof typeof x]) !== JSON.stringify(y[k as keyof typeof y]))
      .map((k) => `${prefijo}${k}`)
  const { idToken: _a, registro: _ra, ...restoValido } = valido
  const { idToken: _b, registro: _rb, ...restoMalo } = malo
  void [_a, _b, _ra, _rb]
  return [
    ...distintos(a.cabecera, b.cabecera, 'cabecera.'),
    ...distintos(a.claims, b.claims, 'claims.'),
    ...(firmaValida(malo.idToken, malo.registro.jwks) ? [] : ['firma']),
    ...distintos(restoValido, restoMalo, ''),
  ].sort()
}

describe('L68-4 · plataforma LTI falsa', () => {
  it('lo que firma se verifica con la clave pública de su JWKS, y el JWKS no lleva nada privado', () => {
    const { idToken } = launchValido(plataforma)
    expect(firmaValida(idToken, plataforma.jwks())).toBe(true)
    expect(abrir(idToken).cabecera).toMatchObject({ alg: 'RS256', kid: plataforma.jwks().keys[0].kid })
    expect(Object.keys(plataforma.jwks().keys[0]).sort()).toEqual(['alg', 'e', 'kid', 'kty', 'n', 'use'])
  })

  it('el launch válido cumple cada regla', () => {
    const { idToken, state, cookie, guardado, registro, origen } = launchValido(plataforma)
    const c = abrir(idToken).claims
    const s = AHORA.getTime() / 1000
    expect(c).toMatchObject({ iss: registro.issuer, aud: registro.clientId, [CLAIM.version]: '1.3.0', [CLAIM.tipo]: 'LtiResourceLinkRequest' })
    expect(registro.despliegues).toContain(c[CLAIM.despliegue])
    expect(new URL(String(c[CLAIM.destino])).origin).toBe(origen)
    expect(c.exp).toBeGreaterThan(s)
    expect(s - Number(c.iat)).toBeLessThan(300)
    expect([cookie, guardado?.state]).toEqual([state, state])
    expect(guardado).toMatchObject({ nonce: c.nonce, usadoEl: null })
  })

  it('el pedido para elegir la tarea trae adónde contestar y el dato a devolver', () => {
    const c = claimsDelLaunch(plataforma, { rol: 'docente', elegirTarea: true })
    expect(c[CLAIM.tipo]).toBe('LtiDeepLinkingRequest')
    expect(c[CLAIM.elegir]).toMatchObject({ data: expect.any(String), deep_link_return_url: expect.stringContaining(plataforma.issuer) })
    expect(c[CLAIM.notas]).toBeUndefined()
  })

  it.each(CASOS_MALOS)('caso malo · $regla: cambia solo eso', ({ cambia, armar }) => {
    expect(diferencias(plataforma, armar(plataforma))).toEqual([...cambia].sort())
  })

  it('al rotar, el token nuevo no verifica con el JWKS viejo y sí con el nuevo', () => {
    const otra = crearPlataformaFalsa()
    const viejo = otra.jwks()
    otra.rotar()
    const { idToken } = launchValido(otra)
    expect(firmaValida(idToken, viejo)).toBe(false)
    expect(firmaValida(idToken, otra.jwks())).toBe(true)
  })
})
