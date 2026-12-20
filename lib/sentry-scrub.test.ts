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
  it('BS0b1 · borra el token del link personal de un alumno', () => {
    expect(redactUrl('https://app.test/aula/p/' + 'aB3_-'.repeat(8) + '123?x=1')).toBe('https://app.test/aula/p/[token]?x=1')
    expect(redactUrl('/aula/ABC234')).toBe('/aula/[codigo]')
  })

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

describe('BA4 · segunda vuelta de la revisión', () => {
  it('un cuerpo de pedido en texto sale entero; en objeto, filtrado', () => {
    expect(scrubEvent({ request: { data: '{"displayName":"Ana Pérez","answer":"x"}' } }).request?.data).toBe(REDACTED)
    expect(scrubEvent({ request: { data: { displayName: 'Ana', subject: 'Lengua' } } }).request?.data).toEqual({ displayName: REDACTED, subject: 'Lengua' })
  })

  it('el query string en texto (con o sin «?»), en pares y en objeto filtra nombre, mail y código', () => {
    const texto = scrubEvent({ request: { query_string: 'name=Ana&x=1&mail=ana@example.com&code=ABC234' } }).request?.query_string
    expect(texto).toBe(`name=${REDACTED}&x=1&mail=${REDACTED}&code=${REDACTED}`)
    expect(scrubEvent({ request: { query_string: '?nombre=Ana&page=2' } }).request?.query_string).toBe(`nombre=${REDACTED}&page=2`)
    expect(scrubEvent({ request: { query_string: [['name', 'Ana'], ['page', '2']] } }).request?.query_string).toEqual([['name', REDACTED], ['page', '2']])
    expect(scrubEvent({ request: { query_string: { email: 'a@b.co', page: '2' } } }).request?.query_string).toEqual({ email: REDACTED, page: '2' })
  })

  it('data, value, received, input y los encabezados de pedido y respuesta son claves sensibles', () => {
    for (const clave of ['data', 'value', 'received', 'input', 'responseHeaders', 'requestHeaders', 'response_headers']) {
      expect(isSensitiveKey(clave), clave).toBe(true)
    }
  })

  it('los datos de cada span salen filtrados', () => {
    const e = scrubEvent({ spans: [{ description: 'POST /api a@b.co', data: { 'http.url': '/api', body: 'x', data: 'y' } }] })
    expect(JSON.stringify(e.spans)).not.toContain('a@b.co')
    expect(e.spans?.[0].data).toEqual({ 'http.url': '/api', body: REDACTED, data: REDACTED })
  })

  it('un error de Zod se reduce a la ruta y el código, sin los valores', () => {
    const zod = JSON.stringify([
      { code: 'invalid_type', expected: 'string', received: 'number', path: ['questions', 0, 'text'], message: 'Expected string, received 42' },
      { code: 'too_small', path: ['questions'], message: 'El alumno Juan Pérez respondió que la fotosíntesis ocurre en la noche' },
    ])
    const e = scrubEvent({ exception: { values: [{ type: 'ZodError', value: zod }] } })
    expect(e.exception?.values?.[0].value).toBe('Error de esquema: invalid_type en questions.0.text; too_small en questions')
    const sdk = scrubEvent({ exception: { values: [{ type: 'AI_TypeValidationError', value: `Type validation failed: Value: {"pregunta":"¿Dónde ocurre la fotosíntesis de Juan Pérez?"}.\nError message: ${zod}` }] } })
    expect(JSON.stringify(sdk)).not.toMatch(/Juan|fotosíntesis|Expected string/)
    const sinLista = scrubEvent({ exception: { values: [{ type: 'AI_NoObjectGeneratedError', value: 'No object generated: response did not match schema {"a":"texto de alumno"}' }] } })
    expect(sinLista.exception?.values?.[0].value).toBe(`No object generated: ${REDACTED}`)
  })

  it('un error común no se toca más que por el límite y los mails', () => {
    expect(scrubEvent({ exception: { values: [{ type: 'TypeError', value: 'Cannot read properties of undefined' }] } }).exception?.values?.[0].value).toBe('Cannot read properties of undefined')
  })

  it('las citas largas no se confunden con apóstrofes: «it\'s» no se come el texto de en medio', () => {
    const texto = "El alumno dijo que it's el 5 de mayo y que no sabe qué pasa ahora, but then it's otra cosa distinta que sigue"
    expect(redactTexto(texto)).toBe(texto.length > 300 ? texto.slice(0, 300) + '…' : texto)
    expect(redactTexto('Falló "una cita entre comillas dobles que es bastante larga de verdad ya" fin')).toBe(`Falló ${REDACTED} fin`)
  })

  it('lo que sirve para agrupar sobrevive: tags uso, proveedor y modelo, y http.status', () => {
    const e = scrubEvent({
      tags: { uso: 'pista', proveedor: 'google', modelo: 'gemini-3.1-flash-lite', status_proveedor: '503', error_kind: 'ai_no_disponible' },
      contexts: { http: { status: 503 } },
    } as Parameters<typeof scrubEvent>[0] & { tags: Record<string, string> })
    expect((e as { tags: Record<string, string> }).tags).toEqual({ uso: 'pista', proveedor: 'google', modelo: 'gemini-3.1-flash-lite', status_proveedor: '503', error_kind: 'ai_no_disponible' })
    expect((e.contexts?.http as { status: number }).status).toBe(503)
  })
})

describe('LS293 · los links con token no llegan a Sentry', () => {
  const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
  it('la URL del informe, de la invitación a la institución y de la baja salen sin el token', () => {
    expect(redactUrl(`https://app.example/informe/${TOKEN}`)).toBe('https://app.example/informe/[token]')
    expect(redactUrl(`https://app.example/informe/${TOKEN}?x=1`)).not.toContain(TOKEN)
    expect(redactUrl(`https://app.example/teacher/institucion/unirse/${TOKEN}`)).toBe('https://app.example/teacher/institucion/unirse/[token]')
    expect(redactUrl(`https://app.example/avisos-mail/baja?t=${TOKEN}`)).not.toContain(TOKEN)
    expect(redactUrl(`https://app.example/api/avisos-mail/baja?foo=1&t=${TOKEN}`)).not.toContain(TOKEN)
  })

  it('scrubEvent los saca de la URL del pedido, de la transacción y de las migas y los spans de navegación', () => {
    const evento = scrubEvent({
      request: { url: `https://app.example/informe/${TOKEN}`, query_string: `t=${TOKEN}` },
      transaction: `GET /informe/${TOKEN}`,
      breadcrumbs: [
        { message: 'navigation', data: { from: `/informe/${TOKEN}`, to: '/' } },
        { message: 'fetch', data: { url: `https://app.example/api/avisos-mail/baja?t=${TOKEN}` } },
      ],
      spans: [{ description: `GET https://app.example/informe/${TOKEN}`, data: { 'http.url': `https://app.example/informe/${TOKEN}`, url: `/informe/${TOKEN}` } }],
    } as Parameters<typeof scrubEvent>[0])
    expect(JSON.stringify(evento)).not.toContain(TOKEN)
  })
})

describe('LS290 · el detalle de un error de Postgres no lleva el dato', () => {
  it('«Key (email)=(…)» y «invalid input syntax … "valor"» salen sin el valor', () => {
    const textos = [
      'duplicate key value violates unique constraint "users_email_key" Key (display_name)=(Ana Pérez) already exists.',
      'invalid input syntax for type integer: "María Gómez"',
      'invalid input syntax for type uuid: "mi respuesta"',
    ]
    for (const t of textos) {
      const salida = redactTexto(t)
      expect(salida, t).not.toMatch(/Ana Pérez|María Gómez|mi respuesta/)
    }
    expect(redactTexto('invalid input syntax for type integer: "abc"')).toContain('invalid input syntax for type integer')
  })
})

describe('BZ2 · el token del link de un curso del instituto no llega a Sentry', () => {
  const TOKEN = 'aB3_-'.repeat(8) + '123'

  it('redactUrl borra el token de /i/<slug>/c/<token> y deja el slug y lo que sigue', () => {
    expect(redactUrl(`https://app.test/i/instituto-demo/c/${TOKEN}`)).toBe('https://app.test/i/instituto-demo/c/[token]')
    expect(redactUrl(`/i/instituto-demo/c/${TOKEN}?x=1`)).toBe('/i/instituto-demo/c/[token]?x=1')
    // la portada y las otras rutas de /i no se tocan
    expect(redactUrl('/i/instituto-demo')).toBe('/i/instituto-demo')
    expect(redactUrl('/i/instituto-demo/materias')).toBe('/i/instituto-demo/materias')
  })

  it('también dentro de un callbackUrl codificado (el ingreso con Google lo lleva así)', () => {
    const url = `https://app.test/sign-in?callbackUrl=%2Fi%2Finstituto-demo%2Fc%2F${TOKEN}`
    expect(redactUrl(url)).not.toContain(TOKEN)
  })

  it('scrubEvent: ni la URL del pedido, ni la transacción, ni las migas, ni los spans, ni el mensaje lo llevan', () => {
    const evento = scrubEvent({
      message: `fallo en /i/instituto-demo/c/${TOKEN}`,
      transaction: `/i/instituto-demo/c/${TOKEN}`,
      request: { url: `https://app.test/i/instituto-demo/c/${TOKEN}`, data: { token: TOKEN } },
      breadcrumbs: [{ message: `navegación a /i/instituto-demo/c/${TOKEN}`, data: { to: `/i/instituto-demo/c/${TOKEN}`, token: TOKEN } }],
      spans: [{ description: `GET /i/instituto-demo/c/${TOKEN}`, data: { url: `/i/instituto-demo/c/${TOKEN}` } }],
    })
    expect(JSON.stringify(evento)).not.toContain(TOKEN)
  })

  it('el cuerpo del POST para sumarse ({ token }) sale entero', () => {
    const evento = scrubEvent({ request: { url: 'https://app.test/api/i/instituto-demo/cursos', data: { token: TOKEN } } })
    expect(JSON.stringify(evento)).not.toContain(TOKEN)
    const crudo = scrubEvent({ request: { url: 'https://app.test/api/i/instituto-demo/cursos', data: `{"token":"${TOKEN}"}` } })
    expect(JSON.stringify(crudo)).not.toContain(TOKEN)
  })
})
