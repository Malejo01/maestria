import { describe, expect, it } from 'vitest'
import { esRutaPublica, RUTAS_PUBLICAS, RUTAS_PUBLICAS_DE_API } from './rutas-publicas'

describe('esRutaPublica', () => {
  it('BF1: las imágenes para compartir de /, /profes y /precios', () => {
    for (const ruta of ['/opengraph-image', '/twitter-image', '/profes/opengraph-image', '/profes/twitter-image', '/precios/opengraph-image', '/precios/twitter-image']) {
      expect(esRutaPublica(ruta)).toBe(true)
    }
  })
  it('precios y los legales se ven sin cuenta', () => {
    for (const ruta of ['/precios', '/terminos', '/privacidad', '/', '/sign-in', '/aula/ABC234', '/api/quiz/pista', '/history']) {
      expect(esRutaPublica(ruta)).toBe(true)
    }
  })

  it('BI4: /preparar (con o sin código) se ve sin cuenta', () => {
    expect(esRutaPublica('/preparar')).toBe(true)
    expect(esRutaPublica('/preparar/')).toBe(true)
    expect(esRutaPublica('/prepararme')).toBe(false)
  })

  it('BV3: la portada y el modo portal de «Me preparo solo» se ven sin sesión de NextAuth', () => {
    for (const ruta of ['/i/instituto-demo', '/i', '/autodidacta', '/autodidacta/12', '/api/i/instituto-demo/entrar', '/api/autodidacta/12/resultados']) {
      expect(esRutaPublica(ruta), ruta).toBe(true)
    }
    expect(esRutaPublica('/instituto')).toBe(false)
    expect(esRutaPublica('/api/ia')).toBe(false)
    expect(esRutaPublica('/autodidactas')).toBe(false)
  })

  it('el panel, el admin y la API del docente piden sesión', () => {
    for (const ruta of ['/teacher', '/admin/planes', '/api/teacher/plan', '/preciosos']) {
      expect(esRutaPublica(ruta)).toBe(false)
    }
  })
})

describe('BJ5 · las APIs públicas, escritas una por una', () => {
  it('esta lista es el contrato: si una API deja de ser pública, el invitado o el webhook se rompen', () => {
    expect([...RUTAS_PUBLICAS_DE_API].sort()).toEqual(
      [
        '/api/auth',
        '/api/ingreso',
        '/api/generate-quiz',
        '/api/explain-error',
        '/api/classrooms',
        '/api/student',
        '/api/quiz/save-result',
        '/api/quiz/grade-short-answer',
        '/api/quiz/pista',
        '/api/quiz/revancha',
        '/api/feedback',
        '/api/avisos',
        '/api/pagos/mercadopago',
        '/api/cron',
        '/api/avisos-mail/baja',
        '/api/i',
        '/api/autodidacta',
      ].sort(),
    )
    for (const ruta of RUTAS_PUBLICAS_DE_API) {
      expect(esRutaPublica(ruta), ruta).toBe(true)
      expect(esRutaPublica(`${ruta}/x`), ruta).toBe(true)
    }
  })

  it('toda API pública de RUTAS_PUBLICAS está en la lista de APIs, y al revés', () => {
    const deLaLista = RUTAS_PUBLICAS.filter((r) => r.startsWith('/api/')).sort()
    expect([...RUTAS_PUBLICAS_DE_API].sort()).toEqual(deLaLista)
  })

  it('las APIs privadas siguen siéndolo', () => {
    for (const ruta of ['/api/user/profile', '/api/teacher/plan', '/api/admin/x', '/api/pagos/otra']) {
      expect(esRutaPublica(ruta), ruta).toBe(false)
    }
  })
})
