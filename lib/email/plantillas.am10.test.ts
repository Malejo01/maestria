import { describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { armarTodos, destinosPermitidos, exigirDestinosPermitidos } from '../../scripts/qa/mails-vista-previa'

const JERGA = /cuestionario IA|prompt|token|\bIA\b|algoritmo|API/i

describe('AM10 · los 5 mails pulidos', () => {
  const todos = armarTodos()

  it('son 5', () => {
    expect(todos).toHaveLength(5)
  })

  it.each(todos.map((t) => [t.archivo, t.mail] as const))('%s: un solo botón, sin jerga y con voseo', (_n, mail) => {
    // Un solo botón: un único enlace con estilo de botón, y el texto plano lo nombra una sola vez.
    expect(mail.html.match(/display:inline-block/g)).toHaveLength(1)
    expect(mail.texto.split('\n').filter((l) => l.startsWith(`${mail.boton.texto}: `))).toHaveLength(1)
    const visible = `${mail.asunto}\n${mail.preheader}\n${mail.texto}`
    expect(visible).not.toMatch(JERGA)
    expect(visible).not.toMatch(/\b(puedes|tienes|quieres|necesitas)\b/i)
  })

  it('los mails de bienvenida nombran «Tus primeros pasos» como el inicio del docente', () => {
    expect(todos[0].mail.texto).toContain('«Tus primeros pasos»')
    expect(todos[1].mail.texto).toContain('«Tus primeros pasos»')
  })

  it('la bienvenida 3 cuenta el flujo de revisar antes de guardar', () => {
    expect(todos[2].mail.texto).toContain('«Revisá tu cuestionario»')
    expect(todos[2].mail.texto).toContain('«Listo: guardar»')
  })

  it('«Tu alumno respondió» se llama así en el asunto', () => {
    expect(todos[3].mail.asunto).toMatch(/^Tu alumno respondió/)
  })
})

describe('AM10 · el script de vista previa', () => {
  it('solo permite ADMIN_EMAILS y delivered@resend.dev', () => {
    const permitidos = destinosPermitidos('Mauro@Ejemplo.test, otra@ejemplo.test')
    expect(permitidos).toContain('mauro@ejemplo.test')
    expect(permitidos).toContain('delivered@resend.dev')
    expect(destinosPermitidos(undefined)).toEqual(['delivered@resend.dev'])
    expect(() => exigirDestinosPermitidos(['mauro@ejemplo.test'], permitidos)).not.toThrow()
    expect(() => exigirDestinosPermitidos(['alguien@real.test'], permitidos)).toThrow()
  })

  it('--enviar sin --env=staging se niega', () => {
    expect(() =>
      execFileSync('npx', ['tsx', 'scripts/qa/mails-vista-previa.ts', '--enviar'], { stdio: 'pipe', shell: true }),
    ).toThrow()
  }, 60_000)

  it('el modo simulado escribe los 5 HTML', () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'mails-'))
    execFileSync('npx', ['tsx', 'scripts/qa/mails-vista-previa.ts', `--salida=${carpeta}`], { stdio: 'pipe', shell: true })
    const html = readdirSync(carpeta).filter((f) => f.endsWith('.html'))
    expect(html).toHaveLength(5)
    expect(existsSync(join(carpeta, html[0]))).toBe(true)
    expect(readFileSync(join(carpeta, html[0]), 'utf8')).toContain('<!doctype html>')
  }, 60_000)
})
