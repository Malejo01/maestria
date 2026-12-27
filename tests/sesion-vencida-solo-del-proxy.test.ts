import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { decidirProxy, type PedidoDelProxy } from '@/lib/decidir-proxy'
import { esRespuestaDeSesionVencida } from '@/lib/sesion-vencida'
import { leerFuente } from './lib/fuente'

/**
 * LS312 · «Tu sesión venció» sólo sale cuando NO hay sesión.
 *
 * El aviso global se dispara con un 401 cuyo cuerpo es exactamente `sesion_vencida`, y ese texto sólo lo emite el proxy
 * cuando no hay sesión de Auth.js. Las rutas que responden 401 «No autorizado» a quien tiene sesión pero no es docente
 * (correcciones, informes, referidos, tour, ejemplo, rúbrica, sugerir, guide) NO disparan el aviso: se ve su texto, no
 * la franja. Este test fija las tres piezas para que nadie rompa la separación sin darse cuenta.
 * EQD4.3/4.4 · La excepción: las rutas públicas de la pantalla del alumno (el proxy no las mira) lo dicen ellas, solo cuando no hay nadie.
 * Ver docs/calidad/ls312-401-o-403.md.
 */

const RAIZ = join(__dirname, '..')
const origen = 'https://maestria.test'
const pedido = (pathname: string, auth: PedidoDelProxy['auth'] = null): PedidoDelProxy => ({ nextUrl: { pathname, origin: origen }, auth })

function rutas(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return rutas(p)
    return n === 'route.ts' ? [p] : []
  })
}

describe('el código sesion_vencida', () => {
  it('de app/api solo lo emiten las públicas que usa el alumno: el resto es del proxy', () => {
    const emisoras = rutas(join(RAIZ, 'app', 'api'))
      .map((r) => relative(RAIZ, r).replace(/\\/g, '/'))
      .filter((r) => /sesion_vencida|CODIGO_SESION_VENCIDA|respuestaSinSesion|avisaSinSesion/.test(leerFuente(join(RAIZ, r))))
    expect(emisoras.sort()).toEqual([
      // EQD5.3: la campanita y «Mi progreso» solo se dibujan con alguien adentro.
      'app/api/avisos/route.ts',
      'app/api/explain-error/route.ts',
      'app/api/quiz/grade-short-answer/route.ts',
      'app/api/quiz/pista/route.ts',
      'app/api/quiz/revancha/route.ts',
      'app/api/quiz/save-result/route.ts',
      'app/api/student/assignments/[id]/corregir/route.ts',
      'app/api/student/progreso/route.ts',
    ])
  })

  it('el cliente sólo lo reconoce con status 401 y ese texto exacto', async () => {
    const res = (estado: number, error: string) => new Response(JSON.stringify({ error }), { status: estado })
    expect(await esRespuestaDeSesionVencida(res(401, 'sesion_vencida'))).toBe(true)
    for (const [estado, texto] of [
      [401, 'No autorizado'],
      [401, 'No autenticado'],
      [401, 'Necesitás entrar con tu cuenta'],
      [403, 'Solo docentes'],
      [403, 'sesion_vencida'],
    ] as const) {
      expect(await esRespuestaDeSesionVencida(res(estado, texto)), `${estado} ${texto}`).toBe(false)
    }
  })
})

describe('el proxy en /api/teacher', () => {
  it('sin sesión: 401 sesion_vencida (el único caso del aviso)', async () => {
    const r = decidirProxy(pedido('/api/teacher/tour'))
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ error: 'sesion_vencida' })
  })

  it('con sesión de alumno: 403 con otro texto, nunca el aviso de sesión vencida', async () => {
    const r = decidirProxy(pedido('/api/teacher/tour', { user: { id: 'u1', role: 'ALUMNO' } }))
    expect(r.status).toBe(403)
    expect((await r.json()).error).not.toBe('sesion_vencida')
  })

  it('con sesión sin rol todavía (sin onboarding) o de docente: pasa, y la ruta decide', () => {
    expect(decidirProxy(pedido('/api/teacher/tour', { user: { id: 'u1', role: null } })).status).toBe(200)
    expect(decidirProxy(pedido('/api/teacher/tour', { user: { id: 'u1', role: 'DOCENTE' } })).status).toBe(200)
  })
})
