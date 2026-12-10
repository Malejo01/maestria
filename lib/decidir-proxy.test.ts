import { describe, expect, it } from 'vitest'
import { decidirProxy, type PedidoDelProxy } from './decidir-proxy'
import { RUTAS_PUBLICAS_DE_API } from './rutas-publicas'

const origen = 'https://maestria.test'
function pedido(pathname: string, auth: PedidoDelProxy['auth'] = null): PedidoDelProxy {
  return { nextUrl: { pathname, origin: origen }, auth }
}

describe('BJ5 · decidirProxy sin sesión', () => {
  it('una API privada sin sesión responde 401 sesion_vencida (no un 307)', async () => {
    const r = decidirProxy(pedido('/api/autodidacta/materias'))
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ error: 'sesion_vencida' })
  })

  it('una página privada sigue redirigiendo al ingreso con la ruta de vuelta', () => {
    const r = decidirProxy(pedido('/teacher'))
    expect(r.status).toBe(307)
    expect(r.headers.get('location')).toBe(`${origen}/sign-in?callbackUrl=%2Fteacher`)
  })

  it('las APIs públicas (invitado, auth, webhooks) siguen pasando sin sesión', () => {
    for (const ruta of RUTAS_PUBLICAS_DE_API) {
      const r = decidirProxy(pedido(`${ruta}/algo`))
      expect(r.status, ruta).toBe(200)
      expect(r.headers.get('location'), ruta).toBeNull()
    }
  })

  it('con sesión, nada cambia: pasa, el alumno sigue sin /api/teacher y el admin da 404', () => {
    expect(decidirProxy(pedido('/api/autodidacta/materias', { user: { role: 'ALUMNO' } })).status).toBe(200)
    expect(decidirProxy(pedido('/api/teacher/plan', { user: { role: 'ALUMNO' } })).status).toBe(403)
    expect(decidirProxy(pedido('/api/admin/x', { user: { role: 'DOCENTE', email: 'nadie@x.com' } })).status).toBe(404)
  })
})
