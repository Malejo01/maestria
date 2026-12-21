/**
 * LS287 · Guardia de fuente de los mails: quién puede mandar uno, a quién, y quién puede disparar el envío.
 * No manda nada: lee el código (el estilo de LS241/LS275).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), 'utf8')
function archivos(dir: string): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
    if (n === 'node_modules' || n === '.next') return []
    const rel = `${dir}/${n}`
    if (statSync(path.join(RAIZ, rel)).isDirectory()) return archivos(rel)
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [rel] : []
  })
}

/** Los únicos que le hablan a Resend desde la app, y cómo se aseguran de que el mail sólo salga a quien corresponde. */
const REMITENTES = ['lib/email/enviar-server.ts', 'lib/gasto-ia-alerta-server.ts', 'lib/ingreso-email-server.ts', 'lib/pedido-de-materia-server.ts']

describe('LS287 · quién le habla a Resend', () => {
  it('sólo los tres remitentes conocidos (más el script de vista previa de QA)', () => {
    const quienes = [...archivos('lib'), ...archivos('app'), 'auth.ts'].filter((f) => /api\.resend\.com/.test(leer(f))).sort()
    expect(quienes).toEqual([...REMITENTES].sort())
  })

  it.each(REMITENTES)('%s filtra el destinatario fuera de producción real con la regla compartida', (rel) => {
    const fuente = leer(rel)
    expect(fuente).toMatch(/destinatarioPermitido\(/)
    expect(fuente, 'la regla es una sola (null o preview no son producción)').toMatch(/produccionRealParaMails|produccionRealAhora/)
    expect(fuente, 'esProduccionReal sola es la regla vieja').not.toMatch(/\besProduccionReal\(/)
  })

  it('los mails al docente salen sólo a la dirección guardada de la cuenta, nunca a una que mande el cliente', () => {
    const fuente = leer('lib/email/enviar-server.ts')
    expect(fuente).toMatch(/to: \[destinatario\]/)
    expect(fuente).toMatch(/WHERE u\.id = \$\{userId\} AND u\.role = 'DOCENTE'/)
  })

  it('el mail del código sólo lleva el código: nada de texto de otra persona en el asunto ni el cuerpo', () => {
    const fuente = leer('lib/ingreso-email.ts')
    const armar = fuente.slice(fuente.indexOf('export function armarMail'), fuente.indexOf('// ─── Topes por IP'))
    expect(armar).toMatch(/armarMail\(codigo: string\)/)
    expect(armar.match(/\$\{(?!codigo\b|VENCE_EN_MINUTOS\b)[^}]+\}/g) ?? []).toEqual([])
  })
})

describe('LS287 · quién dispara los envíos', () => {
  it.each(['app/api/cron/aviso-semanal/route.ts', 'app/api/cron/mails-docente/route.ts'])('%s exige el CRON_SECRET', (rel) => {
    const fuente = leer(rel)
    expect(fuente).toMatch(/pedidoAutorizado\(/)
    expect(fuente.indexOf('pedidoAutorizado(')).toBeLessThan(fuente.indexOf('{ status: 401 }'))
  })

  it('la baja saca el docente del token firmado, nunca del cuerpo, y la página no la aplica al abrirse', () => {
    const ruta = leer('app/api/avisos-mail/baja/route.ts')
    expect(ruta).toMatch(/leerBaja\(token\)/)
    expect(ruta).not.toMatch(/cuerpo\??\.(userId|docenteId)/)
    expect(leer('app/(entrada)/avisos-mail/baja/page.tsx')).not.toMatch(/aplicarBaja\(/)
  })
})
