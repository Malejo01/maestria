import { describe, it, expect } from 'vitest'
import { REDACTED, esCorteDelTunel, isSensitiveKey, redactDeep, redactTexto, redactUrl, scrubEvent } from '@/lib/sentry-scrub'

describe('isSensitiveKey', () => {
  it('reconoce la misma clave en cualquier convención de nombre', () => {
    for (const key of ['displayName', 'display_name', 'DISPLAY-NAME', 'displayname']) {
      expect(isSensitiveKey(key)).toBe(true)
    }
  })

  it('no filtra claves que hacen falta para diagnosticar', () => {
    for (const key of ['subject', 'topicName', 'questionCount', 'nivel', 'grado', 'status']) {
      expect(isSensitiveKey(key)).toBe(false)
    }
  })
})

describe('redactDeep', () => {
  it('filtra el nombre del invitado esté donde esté anidado', () => {
    const body = {
      codigo: 'ABC234',
      student: { name: 'Sofía', nivel: 'Primario' },
      attempts: [{ displayName: 'Sofía', score: 8 }],
    }

    expect(redactDeep(body)).toEqual({
      codigo: REDACTED,
      student: { name: REDACTED, nivel: 'Primario' },
      attempts: [{ displayName: REDACTED, score: 8 }],
    })
  })

  it('no muta el objeto original', () => {
    const body = { name: 'Sofía' }
    redactDeep(body)
    expect(body.name).toBe('Sofía')
  })

  it('conserva lo que sirve para depurar', () => {
    const body = { subject: 'Matemática', questionCount: 10, nivel: 'Secundario' }
    expect(redactDeep(body)).toEqual(body)
  })

  it('corta estructuras profundas o cíclicas sin colgarse', () => {
    const cyclic: Record<string, unknown> = { nivel: 'Primario' }
    cyclic.self = cyclic

    expect(() => redactDeep(cyclic)).not.toThrow()
    expect(JSON.stringify(redactDeep(cyclic))).toContain(REDACTED)
  })
})

describe('redactUrl', () => {
  it('borra el código de aula, que funciona como credencial', () => {
    expect(redactUrl('https://app.test/aula/ABC234')).toBe('https://app.test/aula/[codigo]')
    expect(redactUrl('/aula/ABC234/resultados')).toBe('/aula/[codigo]/resultados')
  })

  it('filtra datos personales pasados por query string', () => {
    expect(redactUrl('/api/x?nombre=Sofia&nivel=Primario')).toBe(
      `/api/x?nombre=${REDACTED}&nivel=Primario`
    )
  })
})

describe('scrubEvent', () => {
  it('deja sólo el id del usuario', () => {
    const event = scrubEvent({
      user: { id: 'uuid-123', username: 'Sofía', email: 'sofi@ejemplo.com', ip_address: '1.2.3.4' },
    })

    expect(event.user).toEqual({ id: 'uuid-123' })
  })

  it('filtra body, cookies y URL de la request', () => {
    const event = scrubEvent({
      request: {
        url: 'https://app.test/aula/ABC234',
        data: { name: 'Sofía', subject: 'Lengua' },
        cookies: { maestria_guest: 'token-firmado' },
        headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
      },
    })

    expect(event.request?.url).toBe('https://app.test/aula/[codigo]')
    expect(event.request?.data).toEqual({ name: REDACTED, subject: 'Lengua' })
    expect(event.request?.cookies).toBe(REDACTED)
    expect(event.request?.headers).toEqual({
      authorization: REDACTED,
      'content-type': 'application/json',
    })
  })

  it('filtra breadcrumbs, que es por donde se cuelan las URLs de navegación', () => {
    const event = scrubEvent({
      breadcrumbs: [{ message: 'navigate to /aula/ABC234', data: { name: 'Sofía' } }],
    })

    expect(event.breadcrumbs?.[0].message).toBe('navigate to /aula/[codigo]')
    expect(event.breadcrumbs?.[0].data).toEqual({ name: REDACTED })
  })

  it('no rompe cuando el evento viene casi vacío', () => {
    expect(() => scrubEvent({})).not.toThrow()
    expect(scrubEvent({ extra: undefined })).toEqual({ extra: undefined })
  })
})

describe('esCorteDelTunel (AL1e)', () => {
  it('descarta el "aborted" del túnel de Sentry: es el navegador cortando el envío', () => {
    const e = { request: { url: 'https://x.test/monitoring?o=1' }, exception: { values: [{ type: 'Error', value: 'aborted' }] } }
    expect(esCorteDelTunel(e)).toBe(true)
  })
  it('conserva un "aborted" de cualquier otra ruta', () => {
    const e = { request: { url: 'https://x.test/api/quiz/save-result' }, exception: { values: [{ type: 'Error', value: 'aborted' }] } }
    expect(esCorteDelTunel(e)).toBe(false)
  })
  it('conserva otros errores del túnel', () => {
    const e = { request: { url: 'https://x.test/monitoring' }, exception: { values: [{ type: 'Error', value: 'socket hang up' }] } }
    expect(esCorteDelTunel(e)).toBe(false)
  })
  it('no falla sin request ni excepción', () => {
    expect(esCorteDelTunel({})).toBe(false)
  })
})

describe('BA4 · nada de alumnos, respuestas, emails ni contenido de preguntas en un error de IA', () => {
  const evento = () =>
    scrubEvent({
      message: 'Falló la corrección de docente.ficticia@example.com',
      exception: {
        values: [
          {
            value: 'Invalid input: expected number, received "El alumno Juan Pérez respondió que la fotosíntesis ocurre en la noche"',
            stacktrace: { frames: [{ vars: { alumno: 'Juan Pérez', respuesta: 'x' } }, {}] },
          },
        ],
      },
      extra: {
        // Lo que el SDK de IA arma en un APICallError.
        requestBodyValues: { prompt: 'Pregunta: ¿Dónde ocurre la fotosíntesis?', messages: [{ role: 'user', content: 'texto del alumno' }] },
        responseBody: '{"error":{"message":"no"}}',
        studentAnswer: 'En la noche',
        correctAnswer: 'En los cloroplastos',
        previousQuestions: [{ question: 'otra pregunta' }],
        uso: 'corregir',
      },
      contexts: {
        generacion: { nivel: 'Secundario', materia: 'Biología' },
        http: { status: 503 },
        pregunta: { question: 'El enunciado', options: ['a', 'b'], explanation: 'porque sí' },
      },
      request: { url: 'https://x.test/api/quiz/grade-short-answer?email=ana@example.com', data: { answer: 'En la noche', studentName: 'Ana', question: 'q' } },
      breadcrumbs: [{ message: 'fetch a ana@example.com', data: { body: 'cuerpo del pedido', url: '/api/quiz' } }],
    })

  it('no sale ningún nombre, respuesta, email ni pregunta, en ninguna parte del evento', () => {
    const texto = JSON.stringify(evento())
    for (const filtrado of ['Juan Pérez', 'docente.ficticia@example.com', 'ana@example.com', 'fotosíntesis ocurre en la noche', 'En la noche', 'En los cloroplastos', 'Dónde ocurre', 'texto del alumno', 'otra pregunta', 'El enunciado', 'porque sí', 'cuerpo del pedido', 'no"}}']) {
      expect(texto, filtrado).not.toContain(filtrado)
    }
  })

  it('lo que sirve para agrupar y diagnosticar se conserva', () => {
    const e = evento()
    expect(e.extra?.uso).toBe('corregir')
    expect((e.contexts?.generacion as { materia: string }).materia).toBe('Biología')
    expect((e.contexts?.http as { status: number }).status).toBe(503)
    expect(e.exception?.values?.[0].value).toContain('Invalid input: expected number')
  })

  it('el mensaje de un error se acota y no deja emails ni citas largas', () => {
    expect(redactTexto('x'.repeat(500)).length).toBeLessThanOrEqual(301)
    expect(redactTexto('Falló para a.b@c.com')).toBe(`Falló para ${REDACTED}`)
    expect(redactTexto('sin comillas largas: "corto"')).toContain('"corto"')
  })

  it('las variables locales de las frames no salen', () => {
    expect(evento().exception?.values?.[0].stacktrace?.frames?.[0].vars).toBe(REDACTED)
  })
})
