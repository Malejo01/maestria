import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { debeGuardarse, debeOfrecerInstalar, esCelular, resultadosOfrecenInstalar, RUTA_SIN_CONEXION, VERSION_DEL_CACHE } from './pwa'

const O = 'https://maestria.app'
const u = (p: string, origen = O) => new URL(p, origen)

describe('debeGuardarse: sólo la cáscara y lo estático', () => {
  it('guarda lo estático con hash, los íconos, el manifiesto y la página sin conexión', () => {
    expect(debeGuardarse(u('/_next/static/chunks/app.js'), O)).toBe(true)
    expect(debeGuardarse(u('/icono-pwa/512'), O)).toBe(true)
    expect(debeGuardarse(u('/manifest.webmanifest'), O)).toBe(true)
    expect(debeGuardarse(u(RUTA_SIN_CONEXION), O)).toBe(true)
  })
  it('nunca la API, nunca una página con datos, nunca otro origen ni otro método', () => {
    expect(debeGuardarse(u('/api/student/repaso'), O)).toBe(false)
    expect(debeGuardarse(u('/api/quiz/save-result'), O)).toBe(false)
    expect(debeGuardarse(u('/aulas'), O)).toBe(false)
    expect(debeGuardarse(u('/history'), O)).toBe(false)
    expect(debeGuardarse(u('/'), O)).toBe(false)
    expect(debeGuardarse(u('/_next/static/x.js', 'https://otro.com'), O)).toBe(false)
    expect(debeGuardarse(u('/_next/static/x.js'), O, 'POST')).toBe(false)
    expect(debeGuardarse(u('/monitoring'), O)).toBe(false)
  })
  it('public/sw.js repite la misma regla y la misma versión', () => {
    const sw = readFileSync(join(__dirname, '..', 'public', 'sw.js'), 'utf8')
    expect(sw).toContain(`'${VERSION_DEL_CACHE}'`)
    expect(sw).toContain(`'${RUTA_SIN_CONEXION}'`)
    expect(sw).toContain("p.startsWith('/api/')")
    expect(sw).toContain("p.startsWith('/_next/static/')")
  })
})

describe('debeOfrecerInstalar', () => {
  const base = { terminados: 1, yaOfrecido: false, instalable: true, instalada: false, celular: true }
  it('al terminar el primer cuestionario, una vez', () => {
    expect(debeOfrecerInstalar(base)).toBe(true)
    expect(debeOfrecerInstalar({ ...base, terminados: 0 })).toBe(false)
    expect(debeOfrecerInstalar({ ...base, yaOfrecido: true })).toBe(false)
  })
  it('no si el navegador no lo permite o ya está instalada', () => {
    expect(debeOfrecerInstalar({ ...base, instalable: false })).toBe(false)
    expect(debeOfrecerInstalar({ ...base, instalada: true })).toBe(false)
  })
  it('nunca en la compu', () => {
    expect(debeOfrecerInstalar({ ...base, celular: false })).toBe(false)
  })
  it('DB3 · si instalar le haría perder la sesión (invitada del portal en el iPhone), nunca', () => {
    expect(debeOfrecerInstalar({ ...base, perderiaLaSesion: true })).toBe(false)
    expect(debeOfrecerInstalar({ ...base, perderiaLaSesion: false })).toBe(true)
  })
})

describe('esCelular', () => {
  it('Android, iPhone y iPad sí; Windows, Mac y Linux no', () => {
    expect(esCelular('Mozilla/5.0 (Linux; Android 10; SM-A105M) Chrome/120 Mobile Safari/537.36')).toBe(true)
    expect(esCelular('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148')).toBe(true)
    expect(esCelular('Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)')).toBe(true)
    expect(esCelular('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36')).toBe(false)
    expect(esCelular('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15')).toBe(false)
    expect(esCelular(null)).toBe(false)
  })
})

describe('resultadosOfrecenInstalar', () => {
  it('no en la vista previa del docente', () => {
    expect(resultadosOfrecenInstalar({ previewOnly: true })).toBe(false)
  })
  it('sí al terminar una tarea, una práctica o la práctica extra de una tarea', () => {
    expect(resultadosOfrecenInstalar({})).toBe(true)
    expect(resultadosOfrecenInstalar({ previewOnly: false, assignmentId: 4, practicaDeTarea: 9 } as never)).toBe(true)
  })
  it('sin configuración no ofrece', () => {
    expect(resultadosOfrecenInstalar(null)).toBe(false)
  })
})
