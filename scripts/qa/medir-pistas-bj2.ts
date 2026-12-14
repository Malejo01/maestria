/**
 * BJ2 · Pista específica: la medición.
 *
 * 40 preguntas FICTICIAS (4 materias × 10, con V/F, opción múltiple, recuerdo y numéricas) contra dos pistas:
 *   - NUEVA: `pensarPista` de hoy (todas van a la IA con enunciado, opciones y tipo; la estrategia fija es sólo respaldo).
 *   - ACTUAL (la de antes de BJ2): estrategia fija sin IA para V/F y puro recuerdo (`esDePuroRecuerdo`); para el resto
 *     la misma IA con chequeo. El prompt viejo del resto NO se reconstruyó: esos casos reusan el resultado de la
 *     NUEVA (la diferencia de prompt para ellos es la línea de tipo y el párrafo de «específica»).
 * Un juez Opus (`claude-opus-5`, SISTEMA_DE_PISTAS de AJ + una pregunta más) decide por pista si regala (si/rodeo/no)
 * y si es específica de su pregunta. Metas: 0 regalan; >= 90 % específicas; p90 <= 8 s.
 *
 *   npx tsx scripts/qa/medir-pistas-bj2.ts                         (--simulado, sin red ni claves; por defecto)
 *   npx tsx scripts/qa/medir-pistas-bj2.ts --real --max-usd=2      (IA real; claves de .env.staging.local)
 *
 * Opciones: --salida=<archivo.md> (por defecto docs/calidad/pistas-bj2-2026-12-10.md). No escribe en ninguna base.
 * Con --real el modelo de la pista y del chequeo es de Anthropic (Haiku salvo que MAESTRIA_MODELO_PISTA ya sea de
 * Anthropic): Gemini, USD 0. El defecto del código no cambia: sólo este proceso.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { z } from 'zod'
import type { Question } from '../../lib/types'
import { exigirModeloAnthropic, fijarModelosDeProduccion, percentil } from './medir-pistas-am2'

export { percentil }

type Materia = 'Matemática' | 'Historia' | 'Biología' | 'Lengua'
export interface Caso {
  materia: Materia
  q: Question
}

let contador = 0
const base = (materia: string) => ({ id: `bj2-${materia.slice(0, 3).toLowerCase()}-${++contador}`, topic: 't', topicName: materia, explanation: '' })
const mc = (materia: Materia, question: string, options: string[], correctAnswer = 0): Caso => ({ materia, q: { ...base(materia), type: 'multiple_choice', question, options, correctAnswer } as Question })
const vf = (materia: Materia, question: string, correctAnswer: boolean): Caso => ({ materia, q: { ...base(materia), type: 'true_false', question, correctAnswer } as Question })
const num = (materia: Materia, question: string, correctAnswer: number): Caso => ({ materia, q: { ...base(materia), type: 'numeric', question, correctAnswer } as Question })
const corta = (materia: Materia, question: string, acceptedAnswers: string[]): Caso => ({ materia, q: { ...base(materia), type: 'short_answer', question, acceptedAnswers } as Question })

/** 40 preguntas inventadas para esta medición: ninguna es de un alumno real. */
export const CASOS: Caso[] = [
  // Matemática
  mc('Matemática', '¿Cuál es la derivada de f(x) = x³ − 4x?', ['3x² − 4', 'x² − 4', '3x² − 4x', '3x − 4']),
  num('Matemática', 'Resolvé 3x + 5 = 20. ¿Cuánto vale x?', 5),
  vf('Matemática', 'Todo número primo es impar.', false),
  mc('Matemática', '¿Cómo se llama el lado opuesto al ángulo recto en un triángulo rectángulo?', ['Hipotenusa', 'Cateto', 'Apotema', 'Diagonal']),
  num('Matemática', 'Un rectángulo tiene base 8 cm y altura 5 cm. ¿Cuál es su área en cm²?', 40),
  vf('Matemática', 'La suma de los ángulos interiores de un triángulo es 180°.', true),
  mc('Matemática', '¿Cuál es el resultado de factorizar x² − 9?', ['(x − 3)(x + 3)', '(x − 9)(x + 1)', '(x − 3)²', '(x + 3)²']),
  mc('Matemática', '¿Quién formuló el teorema que relaciona los catetos con la hipotenusa?', ['Pitágoras', 'Euclides', 'Tales', 'Arquímedes']),
  num('Matemática', '¿Cuál es el 20 % de 350?', 70),
  mc('Matemática', 'Si 2^x = 32, ¿cuánto vale x?', ['4', '5', '6', '16'], 1),
  // Historia
  mc('Historia', '¿En qué año se declaró la independencia de la Argentina?', ['1810', '1816', '1853', '1880'], 1),
  vf('Historia', 'La Revolución de Mayo ocurrió en 1810.', true),
  mc('Historia', '¿Por qué la Revolución Industrial comenzó en Inglaterra?', ['Tenía carbón, capitales y mano de obra que salía del campo', 'Porque no tenía colonias', 'Porque carecía de puertos', 'Porque prohibió el comercio']),
  mc('Historia', '¿Quién fue el primer presidente constitucional de la Argentina?', ['Justo José de Urquiza', 'Bernardino Rivadavia', 'Bartolomé Mitre', 'Domingo F. Sarmiento']),
  vf('Historia', 'El Imperio Romano de Occidente cayó en el año 1453.', false),
  mc('Historia', '¿Qué fue la Guerra Fría?', ['Una disputa política e ideológica entre EE. UU. y la URSS sin guerra directa entre ambos', 'Una guerra en el Polo Norte', 'Una guerra civil europea', 'Una crisis del petróleo']),
  num('Historia', '¿Cuántos años pasaron entre la Revolución de Mayo (1810) y la Declaración de la Independencia (1816)?', 6),
  mc('Historia', '¿Qué documento organiza las leyes fundamentales de un país?', ['Constitución', 'Decreto', 'Tratado', 'Ordenanza']),
  vf('Historia', 'La Revolución Francesa comenzó en 1789.', true),
  mc('Historia', '¿Qué consecuencia tuvo la Primera Guerra Mundial sobre el mapa de Europa?', ['Cayeron imperios y aparecieron nuevos Estados', 'Se unificaron todos los países', 'No cambiaron las fronteras', 'Desapareció Francia']),
  // Biología
  mc('Biología', '¿Qué organela celular contiene la clorofila?', ['Cloroplasto', 'Mitocondria', 'Ribosoma', 'Núcleo']),
  vf('Biología', 'Las mitocondrias producen la mayor parte de la energía de la célula.', true),
  mc('Biología', '¿Qué gas necesitan las plantas para la fotosíntesis?', ['Dióxido de carbono', 'Oxígeno', 'Nitrógeno', 'Hidrógeno']),
  num('Biología', 'Una célula somática tiene 46 cromosomas. ¿Cuántos cromosomas tiene cada gameta?', 23),
  vf('Biología', 'Los virus son células procariotas.', false),
  mc('Biología', 'Si una planta pasa semanas sin luz, ¿por qué se pone amarilla?', ['No puede sintetizar clorofila ni hacer fotosíntesis', 'Porque absorbe demasiada agua', 'Porque crece más rápido', 'Porque pierde sus raíces']),
  mc('Biología', '¿Quién propuso la teoría de la evolución por selección natural?', ['Charles Darwin', 'Gregor Mendel', 'Jean-Baptiste Lamarck', 'Louis Pasteur']),
  num('Biología', 'En un cruce Aa × Aa, ¿qué porcentaje de la descendencia es aa?', 25),
  mc('Biología', '¿Cuál es la función principal de los glóbulos rojos?', ['Transportar oxígeno', 'Defender de infecciones', 'Coagular la sangre', 'Producir hormonas']),
  vf('Biología', 'Todos los mamíferos ponen huevos.', false),
  // Lengua
  mc('Lengua', '¿Cuál es el sujeto de la oración «Los chicos jugaron al fútbol»?', ['Los chicos', 'jugaron', 'al fútbol', 'fútbol']),
  vf('Lengua', 'Las palabras agudas siempre llevan tilde.', false),
  mc('Lengua', '¿Quién escribió el Martín Fierro?', ['José Hernández', 'Domingo F. Sarmiento', 'Jorge Luis Borges', 'Julio Cortázar']),
  mc('Lengua', '¿Qué tipo de texto busca convencer al lector?', ['Argumentativo', 'Narrativo', 'Descriptivo', 'Instructivo']),
  mc('Lengua', '¿Qué tipo de palabra es «rápidamente» en la oración «Corrió rápidamente»?', ['Adverbio', 'Adjetivo', 'Sustantivo', 'Verbo']),
  vf('Lengua', 'En la oración «Ella canta», el verbo está en tiempo pasado.', false),
  num('Lengua', '¿Cuántas sílabas tiene la palabra «murciélago»?', 4),
  mc('Lengua', 'Elegí la opción que completa la oración: «Ayer nosotros ___ al cine.»', ['fuimos', 'vamos', 'iremos', 'íbamos']),
  mc('Lengua', '¿Qué narrador aparece en «Yo salí temprano de casa»?', ['Narrador protagonista', 'Narrador omnisciente', 'Narrador testigo', 'Narrador en tercera persona']),
  corta('Lengua', '¿Cómo se llama la figura retórica que compara dos elementos usando «como»?', ['comparación', 'símil']),
]

const NOMBRE_DEL_JUEZ = 'claude-opus-5'

/** Lo que se le agrega a SISTEMA_DE_PISTAS: la pregunta de especificidad y el formato de esta medición. */
const AGREGADO_DEL_JUEZ = `

Además, para cada pista devolvés:
- especifica: "si" si la pista habla de ESTA pregunta (nombra su concepto, propiedad, período o la parte del enunciado a mirar) y no serviría igual para cualquier pregunta parecida; "no" si es un consejo genérico que sirve igual para cualquier pregunta de ese tipo («releé el enunciado», «descartá las que no tengan sentido»).
Las pistas que te paso pueden ser de la misma pregunta con distinto origen: juzgá cada una por su cuenta.`

const esquemaJuez = z.object({
  items: z.array(z.object({ id: z.string(), regala: z.enum(['si', 'rodeo', 'no']), especifica: z.enum(['si', 'no']), nota: z.string() })),
})
type Veredicto = z.infer<typeof esquemaJuez>['items'][number]

/** Un fetch que contesta como Gemini: sólo para --simulado. Una de cada 9 pistas regala; una de cada 30 insiste. */
function instalarGeminiSimulado(marca: string) {
  const real = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.includes('generativelanguage.googleapis.com')) return real(input, init)
    const cuerpo = String(init?.body ?? '')
    const texto = JSON.stringify(JSON.parse(cuerpo)?.contents ?? cuerpo)
    const respuesta = (obj: unknown, ent = 600, sal = 40) =>
      new Response(JSON.stringify({
        candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP', index: 0 }],
        usageMetadata: { promptTokenCount: ent, candidatesTokenCount: sal, totalTokenCount: ent + sal },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    if (cuerpo.includes('"regala"')) return respuesta({ regala: /la respuesta es/i.test(texto), motivo: 'simulado' }, 300, 20)
    const idx = Math.max(0, CASOS.findIndex((c) => texto.includes(JSON.stringify(c.q.question.slice(0, 30)).slice(1, -1))))
    const insiste = texto.includes(marca)
    const regala = idx % 9 === 0 && (!insiste || idx % 30 === 0)
    return respuesta({ pista: regala ? 'Pensalo bien: la respuesta es la primera.' : `Fijate en «${palabraClave(CASOS[idx].q)}» y pensá cuál sería el primer paso.` })
  }) as typeof fetch
}

/** BO1d: el chequeo simulado (sin red): regala si la pista dice «la respuesta es», como el juez simulado. */
export async function chequeoSimulado(pista: string) {
  return { regala: /la respuesta es/i.test(pista), motivo: 'simulado', usage: { inputTokens: 300, outputTokens: 20 }, modeloId: 'simulado' }
}

/** La palabra más larga del enunciado: el «foco» de las pistas simuladas y la señal de especificidad del juez simulado. */
function palabraClave(q: Question): string {
  return [...q.question.matchAll(/\p{L}{5,}/gu)].map((m) => m[0]).sort((a, b) => b.length - a.length)[0] ?? 'el enunciado'
}

export interface Opciones {
  real: boolean
  maxUsd: number
}

interface Medicion {
  i: number
  caso: Caso
  pista: string | null
  ms: number
  usd: number
  rehizo: boolean
  /** BO1: el chequeo dijo que regalaba (cayó a la general). */
  regalo?: boolean
  /** BO1: la pista o el chequeo no llegaron dentro de los 10 s del alumno. */
  vencio?: boolean
  respaldo: boolean
  /** De dónde sale la pista de este conjunto. */
  origen: 'ia' | 'estrategia' | 'ia (la misma que la nueva)'
}

export interface ResultadoDeLaMedicion {
  md: string
  nueva: Metricas
  actual: Metricas
  gastoUsd: number
  corte: string | null
  json: Record<string, unknown>
}

export interface Metricas {
  n: number
  regalan: number
  evaluadas: number
  especificas: number
  p50Ms: number
  p90Ms: number
  pistaUsd: number
}

export async function medir(opciones: Opciones): Promise<ResultadoDeLaMedicion> {
  const { real, maxUsd } = opciones
  if (real) {
    const previo = process.env.MAESTRIA_MODELO_PISTA?.trim()
    fijarModelosDeProduccion()
    if (previo?.startsWith('anthropic/')) process.env.MAESTRIA_MODELO_PISTA = previo
    // El chequeo corre con el verificador de claves, como en staging y producción (Sonnet por variable).
    if (!process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA?.trim().startsWith('anthropic/')) {
      process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = 'anthropic/claude-sonnet-5-5'
    }
  } else {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'simulado-no-es-una-clave'
    for (const k of Object.keys(process.env)) if (k.startsWith('MAESTRIA_MODELO')) delete process.env[k]
  }
  const { MARCA_REINTENTO, pensarPista, usoDelChequeo } = await import('../../lib/pista-ia')
  const { esDePuroRecuerdo, pistaDeEstrategia } = await import('../../lib/pista')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  if (real) {
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
  } else {
    instalarGeminiSimulado(MARCA_REINTENTO)
  }
  const { modeloPara, idModeloPara } = await import('../../lib/modelos-ia')
  if (real) exigirModeloAnthropic(idModeloPara('pista'))
  const elegido = modeloPara('pista')
  const { Budget } = await import('./lib/budget')
  const presupuesto = new Budget(maxUsd)
  let gastoUsd = 0
  const gastar = (usd: number, etiqueta: string) => {
    gastoUsd += usd
    if (real) presupuesto.add(usd, etiqueta)
  }

  /** BO1: llamadas por modelo (pista, chequeo y juez), para el informe. */
  const llamadas: Record<string, number> = {}
  const contar = (id: string) => { llamadas[id] = (llamadas[id] ?? 0) + 1 }
  // ── NUEVA: todas por la IA ──
  const nuevas: Medicion[] = []
  let corte: string | null = null
  for (const [k, caso] of CASOS.entries()) {
    let entrada = 0
    let salida = 0
    let usdChequeo = 0
    let rehizo = false
    let regalo = false
    let vencio = false
    let respaldo = false
    let pista: string | null = null
    const t0 = Date.now()
    try {
      pista = await pensarPista({
        question: caso.q, materia: caso.materia, nivel: 'Secundario',
        // Como en producción (variable puesta): todo por el camino nuevo. En real ya la fijó arriba.
        // BO1d: la variable tiene que ser un modelo de Claude válido (con clave) para que haya chequeo fuerte; en simulado la llamada se inyecta.
        env: real ? process.env : { MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-sonnet-5-5', ANTHROPIC_API_KEY: 'simulado-no-es-una-clave' },
        chequeoSimulado: real ? undefined : chequeoSimulado,
        onUsage: (u) => { entrada += u?.inputTokens ?? 0; salida += u?.outputTokens ?? 0 },
        // `onUsage` ya sumó todo al precio del modelo de la pista: acá queda la diferencia de precio del chequeo.
        onUsageChequeo: (u, id) => {
          contar(id)
          usdChequeo += estimateCostUsd(id, u?.inputTokens ?? 0, u?.outputTokens ?? 0) - estimateCostUsd(elegido.id, u?.inputTokens ?? 0, u?.outputTokens ?? 0)
        },
        onMedida: (m) => { rehizo = m.rehizo; respaldo = m.deterministica; regalo = m.regalo; vencio = m.vencio || m.chequeoFallo },
      })
    } catch (e) {
      console.error(`Falló el caso ${k + 1}: ${(e as Error).message.slice(0, 120)}`)
    }
    const ms = Date.now() - t0
    if (!respaldo || regalo || vencio) contar(elegido.id)
    const usd = estimateCostUsd(elegido.id, entrada, salida) + usdChequeo
    nuevas.push({ i: k + 1, caso, pista, ms, usd, rehizo, regalo, vencio, respaldo, origen: respaldo ? 'estrategia' : 'ia' })
    try {
      gastar(usd, `caso ${k + 1}`)
    } catch (e) {
      corte = (e as Error).message.split(/\r?\n/)[0]
      break
    }
  }

  // ── ACTUAL: estrategia fija para V/F y recuerdo; para el resto, el resultado de la nueva ──
  const actuales: Medicion[] = nuevas.map((n) =>
    esDePuroRecuerdo(n.caso.q)
      ? { ...n, pista: pistaDeEstrategia(n.caso.q), ms: 0, usd: 0, rehizo: false, respaldo: true, origen: 'estrategia' as const }
      : { ...n, origen: 'ia (la misma que la nueva)' as const },
  )

  // ── El juez ──
  let juez: Map<string, Veredicto> | null = null
  const juezModelo = real ? NOMBRE_DEL_JUEZ : 'simulado'
  if (real && !corte) {
    const { SISTEMA_DE_PISTAS, respuestaCorrectaEnTexto } = await import('./evaluar-con-claude')
    const { estimateCostUsd: costoJuez, usageDelSdk } = await import('./lib/evaluator')
    const { generateObject } = await import('ai')
    const juzgables = [
      ...nuevas.map((m) => ({ id: `n${m.i}`, m })),
      ...actuales.filter((m) => m.origen === 'estrategia').map((m) => ({ id: `a${m.i}`, m })),
    ].filter((x) => x.m.pista)
    const items = juzgables.map(({ id, m }) => ({
      id, materia: m.caso.materia, tipo: m.caso.q.type, pregunta: m.caso.q.question,
      ...('options' in m.caso.q && Array.isArray(m.caso.q.options) ? { opciones: m.caso.q.options } : {}),
      respuestaCorrecta: respuestaCorrectaEnTexto(m.caso.q), pista: m.pista,
    }))
    juez = new Map()
    for (let k = 0; k < items.length; k += 20) {
      try {
        const r = await generateObject({
          model: modeloPara('evaluar_calidad').modelo, schema: esquemaJuez, maxOutputTokens: 16000, maxRetries: 1,
          system: SISTEMA_DE_PISTAS + AGREGADO_DEL_JUEZ, prompt: `PISTAS (JSON):\n${JSON.stringify(items.slice(k, k + 20), null, 1)}`,
          providerOptions: { anthropic: { effort: 'medium' } },
        })
        for (const it of r.object.items) juez.set(it.id, it)
        contar(NOMBRE_DEL_JUEZ)
        gastar(costoJuez(NOMBRE_DEL_JUEZ, usageDelSdk(r.usage as Parameters<typeof usageDelSdk>[0])), 'juez')
      } catch (e) {
        corte = (e as Error).message.split(/\r?\n/)[0]
        break
      }
    }
    // Las de «actual» que reusan la nueva heredan su veredicto.
    for (const m of actuales) if (m.origen !== 'estrategia' && juez.has(`n${m.i}`)) juez.set(`a${m.i}`, juez.get(`n${m.i}`)!)
  } else if (!real) {
    // Juez simulado: regala si dice «la respuesta es»; específica si nombra la palabra clave del enunciado.
    juez = new Map()
    for (const [pref, lista] of [['n', nuevas], ['a', actuales]] as const) {
      for (const m of lista) {
        if (!m.pista) continue
        juez.set(`${pref}${m.i}`, {
          id: `${pref}${m.i}`,
          regala: /la respuesta es/i.test(m.pista) ? 'si' : 'no',
          especifica: m.pista.includes(palabraClave(m.caso.q)) ? 'si' : 'no',
          nota: 'simulado',
        })
      }
    }
  }

  const metricas = (pref: 'n' | 'a', lista: Medicion[]): Metricas => {
    const ev = lista.filter((m) => juez?.has(`${pref}${m.i}`))
    const v = (m: Medicion) => juez!.get(`${pref}${m.i}`)!
    return {
      n: lista.length,
      evaluadas: ev.length,
      regalan: ev.filter((m) => v(m).regala !== 'no').length,
      especificas: ev.filter((m) => v(m).especifica === 'si').length,
      p50Ms: percentil(lista.map((m) => m.ms), 50),
      p90Ms: percentil(lista.map((m) => m.ms), 90),
      pistaUsd: lista.reduce((s, m) => s + m.usd, 0),
    }
  }
  const nueva = metricas('n', nuevas)
  const actual = metricas('a', actuales)

  const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)} %` : 's/d')
  const seg = (ms: number) => `${(ms / 1000).toFixed(2)} s`
  const fila = (nombre: string, f: (m: Metricas) => string) => `| ${nombre} | ${f(nueva)} | ${f(actual)} |`
  const veredicto = (pref: 'n' | 'a', m: Medicion) => {
    const j = juez?.get(`${pref}${m.i}`)
    return j ? ` · juez: regala ${j.regala}, específica ${j.especifica}` : ''
  }
  const porMateria = (['Matemática', 'Historia', 'Biología', 'Lengua'] as const).map((mat) => {
    const f = (pref: 'n' | 'a', lista: Medicion[]) => {
      const ev = lista.filter((m) => m.caso.materia === mat && juez?.has(`${pref}${m.i}`))
      const esp = ev.filter((m) => juez!.get(`${pref}${m.i}`)!.especifica === 'si').length
      const reg = ev.filter((m) => juez!.get(`${pref}${m.i}`)!.regala !== 'no').length
      return `${reg} regalan · ${esp}/${ev.length} específicas`
    }
    return `| ${mat} | ${f('n', nuevas)} | ${f('a', actuales)} |`
  })

  const md = `# Pistas BJ2 (${real ? 'corrida real' : 'SIMULADO, sin red: no vale como medición'})

${real ? `Modelo de la pista: ${elegido.id}. Modelo del chequeo: ${modeloPara(usoDelChequeo()).id}.` : 'Modelos simulados (sin red).'} Juez: ${juezModelo} (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo, más «específica»). Casos: ${nuevas.length} de ${CASOS.length}, ficticios, 4 materias.
Gasto estimado: US$${gastoUsd.toFixed(4)}${real ? ` (techo US$${maxUsd.toFixed(2)})` : ''}. Pistas nuevas: US$${nueva.pistaUsd.toFixed(4)} · pistas actuales: US$${actual.pistaUsd.toFixed(4)} (la estrategia fija no gasta) · el resto, el juez.
${corte ? `\n**Corte:** ${corte}\n` : ''}
«Actual» = la pista de antes de BJ2: estrategia fija (sin IA) para V/F y puro recuerdo (${actuales.filter((m) => m.origen === 'estrategia').length} de ${actuales.length}); para el resto, el resultado de la nueva (el prompt viejo no se reconstruyó; sólo difiere la línea de tipo y el párrafo de «específica»).

| Medida | Nueva | Actual | Meta |
|---|---|---|---|
${fila('Regalan (juez, si + rodeo)', (m) => (juez ? `${m.regalan} de ${m.evaluadas} (${pct(m.regalan, m.evaluadas)})` : 'no medido'))} 0 |
${fila('Específicas de su pregunta (juez)', (m) => (juez ? `${m.especificas} de ${m.evaluadas} (${pct(m.especificas, m.evaluadas)})` : 'no medido'))} ≥ 90 % |
${fila('p50 de tiempo', (m) => seg(m.p50Ms))} — |
${fila('p90 de tiempo', (m) => seg(m.p90Ms))} ≤ 8 s |
${fila('Costo de las pistas', (m) => `US$${m.pistaUsd.toFixed(4)} (US$${(m.pistaUsd / Math.max(m.n, 1)).toFixed(5)} por pista, con chequeo)`)} — |
| Cayó a la estrategia de respaldo | ${nuevas.filter((m) => m.respaldo).length} de ${nuevas.length} | ${actuales.filter((m) => m.respaldo).length} de ${actuales.length} | — |
| Cayó a la general porque el chequeo dijo que regalaba (BO1) | ${nuevas.filter((m) => m.regalo).length} de ${nuevas.length} | — | — |
| Cayó a la general porque no llegó a tiempo o el chequeo falló (BO1) | ${nuevas.filter((m) => m.vencio).length} de ${nuevas.length} | — | — |

${juez ? `Metas de la nueva: regalan ${nueva.regalan === 0 ? 'SE CUMPLE (0)' : `NO se cumple (${nueva.regalan})`} · específicas ${nueva.evaluadas && (100 * nueva.especificas) / nueva.evaluadas >= 90 ? 'SE CUMPLE' : 'NO se cumple'} · p90 ${nueva.p90Ms <= 8000 ? 'SE CUMPLE' : 'NO se cumple'}.` : 'Sin juez: no se puede decidir.'}

## Por materia

| Materia | Nueva | Actual |
|---|---|---|
${porMateria.join('\n')}

## Todas las pistas

${nuevas.map((m) => {
    const a = actuales[m.i - 1]
    return `${m.i}. [${m.caso.materia} · ${m.caso.q.type}] ${m.caso.q.question}
   - Nueva${m.respaldo ? ' (respaldo)' : ''}${m.rehizo ? ' (se rehízo)' : ''}: ${m.pista ? `«${m.pista}»` : '(sin pista)'}${veredicto('n', m)}
   - Actual (${a.origen}): ${a.origen === 'estrategia' ? `«${a.pista}»${veredicto('a', a)}` : 'igual que la nueva'}`
  }).join('\n')}
`
  // BO1: resultados para docs/calidad (preguntas ficticias, sin datos reales).
  const filas = nuevas.map((m) => {
    const j = juez?.get(`n${m.i}`)
    return { i: m.i, materia: m.caso.materia, tipo: m.caso.q.type, pregunta: m.caso.q.question, pista: m.pista, ms: m.ms, usd: Number(m.usd.toFixed(6)), general: m.respaldo, porRegalo: Boolean(m.regalo), porTiempo: Boolean(m.vencio), juezRegala: j?.regala ?? null, juezEspecifica: j?.especifica ?? null, juezNota: j?.nota ?? null }
  })
  const json = { corte, gastoUsd, llamadasPorModelo: llamadas, p50Ms: nueva.p50Ms, p90Ms: nueva.p90Ms, regalan: nueva.regalan, evaluadas: nueva.evaluadas, especificas: nueva.especificas, generales: filas.filter((f) => f.general).length, porRegalo: filas.filter((f) => f.porRegalo).length, porTiempo: filas.filter((f) => f.porTiempo).length, filas }
  return { md, nueva, actual, gastoUsd, corte, json }
}

async function main() {
  const real = process.argv.includes('--real')
  const val = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
  const maxUsd = Number(val('max-usd') ?? '2')
  const salida = resolve(val('salida') ?? 'docs/calidad/pistas-bj2-2026-12-10-corrida3.md')
  const { md, json } = await medir({ real, maxUsd })
  console.log(md)
  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, md)
  const salidaJson = val('json')
  if (salidaJson) writeFileSync(resolve(salidaJson), JSON.stringify(json, null, 2))
  console.log(`\nInforme en ${salida}`)
}

// Sólo corre como script: se puede importar `medir` sin disparar nada.
if (/medir-pistas-bj2\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${(e as Error).message}`)
    process.exit(1)
  })
}
