import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { reglaDeTope } from '@/lib/tope-de-escrituras'
import { esRutaPublica } from '@/lib/rutas-publicas'
import { mensajeRecordatorio } from '@/lib/mensajes-whatsapp'
import { muestraAvisoDeInvitado } from '@/lib/navegacion'
import { GUARDAR_PROGRESO, INVITADO, PORTAL_MATERIA } from '@/lib/textos'

describe('BS0b1 · tope de la ruta pública del link personal', () => {
  it('GET /aula/p/<token> lleva su propio tope (60 por hora por IP), no el de la vista previa', () => {
    const regla = reglaDeTope('GET', '/aula/p/' + 'x'.repeat(43), false)
    expect(regla).toMatchObject({ grupo: 'link-personal', max: 60, soloPorIp: true })
  })
  it('la vista previa del grupo sigue con el suyo', () => {
    expect(reglaDeTope('GET', '/aula/ABC234', false)?.grupo).toBe('vista-previa')
  })
  it('crear links es una escritura con tope por docente', () => {
    expect(reglaDeTope('POST', '/api/teacher/links-personales', true)).toMatchObject({ grupo: 'links-personales', max: 60 })
  })
  it('el link se abre sin sesión de Google (el invitado no tiene)', () => {
    expect(esRutaPublica('/aula/p/' + 'x'.repeat(43))).toBe(true)
  })
})

describe('BS0b3 · empujar a crear cuenta', () => {
  it('el mensaje de WhatsApp a un alumno sin cuenta suma una línea corta; con cuenta, no', () => {
    const base = { nombre: 'Ana', tarea: 'Fracciones', hasta: null, link: 'https://x/aula/p/T' }
    const sin = mensajeRecordatorio({ ...base, sugerirCuenta: true })
    expect(sin.split('\n')).toEqual([expect.stringContaining('Hola Ana'), 'https://x/aula/p/T', GUARDAR_PROGRESO.lineaDeWhatsApp])
    expect(sin.split('\n').pop()!.length).toBeLessThan(80)
    expect(mensajeRecordatorio(base).split('\n')).toHaveLength(2)
  })
  it('el texto es uno solo: el portal (BV5) y el mensaje salen de GUARDAR_PROGRESO', () => {
    expect(PORTAL_MATERIA.guardarTitulo).toBe(GUARDAR_PROGRESO.titulo)
    expect(PORTAL_MATERIA.guardarDetalle).toBe(GUARDAR_PROGRESO.detalle)
    expect(PORTAL_MATERIA.guardarBoton).toBe(GUARDAR_PROGRESO.boton)
  })
  it('«Crear mi cuenta» se ve en todo lo del alumno invitado de aula (el cartel solo falta en «Me preparo solo»)', () => {
    expect(INVITADO.crearCuenta).toBe('Crear mi cuenta')
    for (const ruta of ['/aulas', '/aula/ABC234', '/history', '/student/classrooms/4']) expect(muestraAvisoDeInvitado(ruta), ruta).toBe(true)
    expect(muestraAvisoDeInvitado('/autodidacta')).toBe(false)
  })
})

describe('BS0b · la válvula y el vocabulario', () => {
  it('toda la parte de servidor de la 075 pasa por tieneLa075 (sin la migración, como hoy)', () => {
    const fuente = readFileSync('lib/links-personales-server.ts', 'utf8')
    for (const fn of ['crearLinkPersonal', 'revocarLinksPersonales', 'canjearLinkPersonal', 'hayInvitadoConEseNombre', 'duplicadosDeLaDocente', 'descartarDuplicado', 'unirMiembros']) {
      const cuerpo = fuente.slice(fuente.indexOf(`export async function ${fn}`))
      expect(cuerpo.slice(0, 400), fn).toContain('tieneLa075()')
    }
  })
  it('la migración es aditiva e idempotente', () => {
    const sql = readFileSync('scripts/075-links-personales.sql', 'utf8').replace(/--.*$/gm, '')
    expect(sql).not.toMatch(/DROP|TRUNCATE|DELETE FROM/i)
    expect(sql).not.toMatch(/ALTER TABLE/i)
    for (const l of sql.split(';')) if (/CREATE (UNIQUE )?(TABLE|INDEX)/.test(l)) expect(l).toContain('IF NOT EXISTS')
  })
})
