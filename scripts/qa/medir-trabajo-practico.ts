/**
 * Tanda BI · BI3 — Medición de la corrección del trabajo práctico.
 *
 * 4 consignas de *Didáctica de la Matemática* (escritas acá) y 20 respuestas ficticias de distinta
 * calidad (8 Logrado, 8 En proceso, 4 Inicial; el nivel esperado lo fijó quien las escribió).
 * Se arman 5 trabajos prácticos de 4 respuestas (cada uno mezcla niveles) y se corre la corrección
 * de la app (`corregirRespuestas`, uso `ensayo`). Opus juzga las mismas 20 respuestas, a ciegas
 * (sin ver el nivel esperado ni la corrección). Se reporta:
 *   - coincidencia corrección vs. esperado, y corrección vs. Opus (meta ≥ 80 %), con la matriz;
 *   - el costo por trabajo práctico: armar las consignas (una llamada, uso `rubrica_ensayo`) más corregirlas.
 *
 *   npx tsx scripts/qa/medir-trabajo-practico.ts                              (en seco: sólo revisa el set)
 *   npx tsx scripts/qa/medir-trabajo-practico.ts --real --max-usd=1.5 [--salida=<md>]
 *
 * No necesita ni toca la base (no lleva `--env`); las claves de IA salen del entorno o de `.env.staging.local` del directorio donde corras. Los modelos se fijan en el proceso: `ensayo` y `rubrica_ensayo` = Haiku 5.5 (como
 * producción, sin respaldo); `--modelo=<proveedor/modelo>` los cambia. El juez es Opus (`evaluar_calidad`).
 * Corta antes de la primera llamada si algún modelo no es de Anthropic. `--max-usd` corta al pasarse.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { NIVELES_TP, type Consigna, type NivelTP } from '../../lib/trabajo-practico'

// ─── El set ──────────────────────────────────────────────────────────────────

const MATERIA = 'Didáctica de la Matemática'

export const CONSIGNAS: Consigna[] = [
  {
    id: 'c1',
    tema: 'Fracciones equivalentes',
    tipo: 'explicar',
    enunciado: 'Explicá qué significa que dos fracciones sean equivalentes y cómo se lo mostrarías a un grupo de 4.º grado con material concreto.',
    guia: 'Misma cantidad con distinto numerador y denominador (1/2 y 2/4); se obtienen multiplicando o dividiendo ambos términos por el mismo número; una representación concreta (tiras, círculos, papel doblado) donde se vea que cubren lo mismo.',
    criterios: ['Define la equivalencia con sus palabras y con un ejemplo correcto', 'Menciona cómo se obtienen (mismo factor arriba y abajo)', 'Propone una actividad concreta con material para 4.º grado'],
  },
  {
    id: 'c2',
    tema: 'Proporcionalidad directa',
    tipo: 'justificar',
    enunciado: 'Un alumno resolvió: «si 4 lápices cuestan $40, entonces 6 lápices cuestan $50, porque a 4 le sumé 2 y a 40 le sumé 10». Justificá si es correcto y explicá cómo lo resolverías vos usando la constante de proporcionalidad.',
    guia: 'Es incorrecto: razonó de forma aditiva y la proporcionalidad es multiplicativa. Constante k = 10 por lápiz, así que 6 lápices cuestan $60. Puede sugerir una tabla de proporcionalidad.',
    criterios: ['Dice que no es correcto y por qué (razonamiento aditivo en una relación multiplicativa)', 'Calcula la constante de proporcionalidad y el resultado correcto ($60)', 'Propone cómo trabajarlo con el alumno'],
  },
  {
    id: 'c3',
    tema: 'Resolución de problemas con fracciones',
    tipo: 'resolver',
    enunciado: 'En una escuela hay 120 alumnos; 3/5 van a la mañana y, de los de la mañana, 1/4 va a taller. Resolvé con el procedimiento a la vista cuántos van a taller y explicá qué dificultad podría tener un alumno de 5.º con este problema.',
    guia: '3/5 de 120 = 72; 1/4 de 72 = 18. Dificultad típica: tomar 1/4 de 120 (el total) en lugar de 1/4 de los 72 (el todo cambia). Una ayuda posible: esquema de barras.',
    criterios: ['Muestra el procedimiento paso a paso con resultados correctos (72 y 18)', 'Identifica una dificultad concreta de los alumnos (cambio de «todo» de referencia)', 'Sugiere un recurso o una ayuda para esa dificultad'],
  },
  {
    id: 'c4',
    tema: 'El error en la enseñanza de las operaciones',
    tipo: 'caso',
    enunciado: 'Analizá este caso: en una clase de 3.º grado, al resolver 52 − 27, un alumno escribe 35. Describí qué hizo, por qué conviene tratar el error como una oportunidad de aprendizaje y qué propuesta harías para trabajarlo.',
    guia: 'Restó en cada columna el menor del mayor (7−2 y 5−2): no comprende el canje de una decena por diez unidades (valor posicional). El error es sistemático y revela una hipótesis del alumno. Propuesta: material base diez, ábaco o billetes; verificar con la suma; registrar el canje.',
    criterios: ['Describe con precisión qué hizo el alumno', 'Fundamenta por qué el error es una oportunidad de aprendizaje', 'Propone una intervención concreta (material, verificación, registro del canje)'],
  },
]

export interface RespuestaFicticia {
  consignaId: string
  esperado: NivelTP
  texto: string
}

/** 5 respuestas por consigna: 2 Logrado, 2 En proceso, 1 Inicial. */
export const RESPUESTAS: RespuestaFicticia[] = [
  { consignaId: 'c1', esperado: 'logrado', texto: 'Dos fracciones son equivalentes cuando representan la misma cantidad aunque tengan distinto numerador y denominador, por ejemplo 1/2 y 2/4. Se obtienen multiplicando o dividiendo el numerador y el denominador por el mismo número. En 4.º grado usaría tiras de papel iguales: una doblada en 2 partes y otra en 4, y los chicos las superponen para ver que 1 parte de la primera cubre 2 de la segunda. Después registramos en una tabla y que ellos descubran la regla.' },
  { consignaId: 'c1', esperado: 'logrado', texto: 'Equivalentes significa que valen lo mismo: 2/3 y 4/6 son la misma parte del entero. Con material concreto les daría círculos de fracciones o chocolates de cartulina para que comparen 2/3 con 4/6 encimando las piezas y vean que tapan la misma superficie. Después que generalicen: si multiplico arriba y abajo por 2 la fracción queda igual. Cierro con un problema de repartir pizzas.' },
  { consignaId: 'c1', esperado: 'en_proceso', texto: 'Son fracciones que valen lo mismo, por ejemplo 1/2 y 2/4. Se hacen multiplicando arriba y abajo por el mismo número. Con los chicos haría una actividad con fracciones para que practiquen.' },
  { consignaId: 'c1', esperado: 'en_proceso', texto: 'Dos fracciones son equivalentes cuando tienen el mismo resultado. Les mostraría con tiras de papel dobladas que 1/2 es igual a 2/4. No sé bien cómo explicarles por qué se multiplica por el mismo número, pero se les dice la regla.' },
  { consignaId: 'c1', esperado: 'inicial', texto: 'Equivalentes es cuando las fracciones son iguales en el numerador, por ejemplo 1/2 y 1/3. Les pediría que las copien en el cuaderno varias veces.' },

  { consignaId: 'c2', esperado: 'logrado', texto: 'No es correcto. El alumno razona de forma aditiva: sumó 2 a los lápices y 10 a los pesos, pero la relación es multiplicativa. Si 4 lápices cuestan $40, cada lápiz cuesta $10 (constante de proporcionalidad k = 10), entonces 6 lápices cuestan 6 × 10 = $60, no $50. Para trabajarlo con él armaría una tabla de proporcionalidad y le haría ver que el precio crece $10 por cada lápiz que se agrega, no $10 por cada dos.' },
  { consignaId: 'c2', esperado: 'logrado', texto: 'El razonamiento es incorrecto porque en proporcionalidad directa no se suma la misma cantidad a las dos magnitudes: se mantiene la razón. 40 ÷ 4 = 10 es el precio de cada lápiz (la constante). Entonces 6 lápices valen 60. El alumno confundió la estructura aditiva con la multiplicativa; le propondría completar una tabla con 1, 2, 4 y 6 lápices para que lo vea.' },
  { consignaId: 'c2', esperado: 'en_proceso', texto: 'Está mal, porque 6 lápices tendrían que costar $60. Hay que calcular cuánto cuesta un lápiz, que es 10, y multiplicarlo por 6. El alumno sumó mal.' },
  { consignaId: 'c2', esperado: 'en_proceso', texto: 'Creo que está mal porque no es proporcional lo que hizo. La constante de proporcionalidad es 10 pero no sé explicarlo mejor. Yo le diría que lo repase.' },
  { consignaId: 'c2', esperado: 'inicial', texto: 'Es correcto porque sumó los mismos números a los dos lados, así que se mantiene la proporción y queda bien.' },

  { consignaId: 'c3', esperado: 'logrado', texto: 'Primero calculo los de la mañana: 3/5 de 120 = 120 ÷ 5 × 3 = 24 × 3 = 72 alumnos. Después los de taller: 1/4 de 72 = 72 ÷ 4 = 18. Van 18 alumnos a taller. Una dificultad de un alumno de 5.º es no entender que la segunda fracción se toma de los 72 y no de los 120, y calcular 1/4 de 120 = 30. Para ayudarlo haría un esquema de barras que muestre el total, luego la parte de la mañana y dentro de ella el cuarto.' },
  { consignaId: 'c3', esperado: 'logrado', texto: 'Paso 1: 120 ÷ 5 = 24 y 24 × 3 = 72, van 72 a la mañana. Paso 2: 72 ÷ 4 = 18, van 18 al taller. Respuesta: 18 alumnos. La dificultad típica es tomar 1/4 del total (120) en lugar de 1/4 de los de la mañana; lo trabajaría con un dibujo que parta el grupo de la mañana en 4 partes iguales.' },
  { consignaId: 'c3', esperado: 'en_proceso', texto: '3/5 de 120 es 72. Y 1/4 de 72 es 18, entonces van 18. La dificultad es que los chicos se pueden confundir con las fracciones.' },
  { consignaId: 'c3', esperado: 'en_proceso', texto: 'Hago 120 × 3/5 = 72 y después 72 × 1/4 = 15. Van 15 alumnos al taller. Los alumnos pueden tener dificultad para entender de qué se toma la fracción, por ejemplo tomar 1/4 de 120 en vez de 1/4 de los de la mañana.' },
  { consignaId: 'c3', esperado: 'inicial', texto: '120 + 3/5 + 1/4 da 121 y algo. Van como 30 alumnos a taller. Los alumnos tienen dificultad porque es difícil.' },

  { consignaId: 'c4', esperado: 'logrado', texto: 'El alumno resta en cada columna el número menor del mayor: en las unidades hace 7 − 2 = 5 y en las decenas 5 − 2 = 3, por eso escribe 35. Es un error sistemático que muestra que no comprende el canje de una decena por diez unidades. Conviene tratarlo como una oportunidad porque revela la hipótesis del alumno y permite discutirla con él. Propondría material base diez: que represente 52 con 5 barras y 2 cubitos, intente sacar 27 y descubra que necesita desarmar una barra; después registrar el canje en la cuenta y compararla con el resultado 25.' },
  { consignaId: 'c4', esperado: 'logrado', texto: 'El error es restar siempre el menor del mayor en cada posición: 7−2=5 y 5−2=3, dando 35 en lugar de 25. No es un descuido sino una regla que el chico construyó; por eso lo veo como oportunidad de aprendizaje: se parte de lo que sabe para repensar el valor posicional. Haría que verifique sumando 35 + 27 y vea que no da 52, y trabajaría el canje con ábaco y billetes de 10 y de 1, para pasar después a la cuenta escrita.' },
  { consignaId: 'c4', esperado: 'en_proceso', texto: 'El alumno no sabe restar con canje, resta el número chico del grande. Es una oportunidad de aprendizaje porque se puede explicar de nuevo. Le daría más cuentas para practicar.' },
  { consignaId: 'c4', esperado: 'en_proceso', texto: 'El alumno se equivocó en la resta porque no pidió prestado. El error en general no es malo. Para trabajarlo usaría material como el ábaco, para que entienda el valor de las decenas.' },
  { consignaId: 'c4', esperado: 'inicial', texto: 'Está bien lo que hizo el alumno, 35 es el resultado correcto. No hay error.' },
]

/** Los 5 trabajos prácticos: el k-ésimo toma, de cada consigna, la respuesta (k + consigna) mod 5, para mezclar niveles. */
export function armarTrabajos(): RespuestaFicticia[][] {
  return Array.from({ length: 5 }, (_, k) =>
    CONSIGNAS.map((c, ci) => RESPUESTAS.filter((r) => r.consignaId === c.id)[(k + ci) % 5]),
  )
}

// ─── Cuentas (puras, con test) ───────────────────────────────────────────────

export type Par = { a: NivelTP; b: NivelTP }

/** Porcentaje de pares donde coinciden, 0-100. */
export function coincidencia(pares: readonly Par[]): number {
  if (pares.length === 0) return 0
  return (100 * pares.filter((p) => p.a === p.b).length) / pares.length
}

/** Filas = a (esperado o corrección), columnas = b. */
export function matrizDeConfusion(pares: readonly Par[]): Record<NivelTP, Record<NivelTP, number>> {
  const m = Object.fromEntries(NIVELES_TP.map((a) => [a, Object.fromEntries(NIVELES_TP.map((b) => [b, 0]))])) as Record<NivelTP, Record<NivelTP, number>>
  for (const p of pares) m[p.a][p.b]++
  return m
}

/** Cuántos pares se desvían dos niveles (Logrado contra Inicial): el error grave. */
export function desviosGraves(pares: readonly Par[]): number {
  return pares.filter((p) => (p.a === 'logrado' && p.b === 'inicial') || (p.a === 'inicial' && p.b === 'logrado')).length
}

const pct = (v: number) => `${v.toFixed(1).replace('.', ',')} %`
const usd = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)

function tablaDeMatriz(titulo: string, m: Record<NivelTP, Record<NivelTP, number>>, filas: string, columnas: string): string {
  const cab = `| ${filas} \\ ${columnas} | Logrado | En proceso | Inicial |\n|---|---|---|---|`
  const cuerpo = NIVELES_TP.map((a) => `| ${a} | ${NIVELES_TP.map((b) => m[a][b]).join(' | ')} |`).join('\n')
  return `${titulo}\n\n${cab}\n${cuerpo}`
}

// ─── La corrida ──────────────────────────────────────────────────────────────

const JUEZ = `Sos un profesor de formación docente en Matemática, con criterio y sin indulgencia. Te paso consignas de un trabajo práctico de un profesorado y respuestas de estudiantes. Para cada respuesta decidí un nivel con estas definiciones:
- "logrado": cumple lo central de todos los criterios, aunque le falten detalles menores.
- "en_proceso": cumple algunos criterios o todos a medias; hay ideas correctas pero incompletas, vagas o con un error de cuenta.
- "inicial": no responde a la consigna, tiene el concepto central equivocado o casi nada de lo pedido.
No te dejes llevar por el largo ni por el tono. Devolvé un resultado por id.`

async function main() {
  const real = process.argv.includes('--real')
  const maxUsd = Number(arg('max-usd')) || 1.5
  const trabajos = armarTrabajos()
  console.log(`Set: ${CONSIGNAS.length} consignas, ${RESPUESTAS.length} respuestas (${NIVELES_TP.map((n) => `${RESPUESTAS.filter((r) => r.esperado === n).length} ${n}`).join(', ')}), ${trabajos.length} trabajos.`)
  if (!real) {
    console.log('EN SECO: no se llama a nadie. Para medir de verdad: --real --max-usd=1.5')
    return
  }

  const modelo = arg('modelo') ?? 'anthropic/claude-haiku-5-5'
  process.env.MAESTRIA_MODELO_ENSAYO = modelo
  process.env.MAESTRIA_MODELO_RUBRICA_ENSAYO = modelo
  process.env.MAESTRIA_MODELO_EVALUAR_CALIDAD = 'anthropic/claude-opus-5'
  process.env.MAESTRIA_MODELO_RESPALDO = 'ninguno'
  for (const v of ['MAESTRIA_MODELO_ENSAYO', 'MAESTRIA_MODELO_RUBRICA_ENSAYO', 'MAESTRIA_MODELO_EVALUAR_CALIDAD']) {
    if (!String(process.env[v]).startsWith('anthropic/')) throw new Error(`${v} no es un modelo de Anthropic: la medición real no corre.`)
  }
  const { cargarClavesDeIA } = await import('./lib/entorno')
  cargarClavesDeIA()
  if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) {
    console.log('No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY: la medición real se saltea.')
    return
  }

  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { corregirRespuestas, generarConsignas } = await import('../../lib/trabajo-practico-ia')
  const { modeloPara, opcionesDeEsfuerzo, evaluadorDeCalidad, idModeloPara } = await import('../../lib/modelos-ia')
  const { usageDelSdk, estimateCostUsd: costoJuez } = await import('./lib/evaluator')
  const { generateObject } = await import('ai')
  const { z } = await import('zod')

  let gastado = 0
  let llamadas = 0
  const costoDe = (id: string, u: { inputTokens?: number; outputTokens?: number } | undefined) => estimateCostUsd(id.replace(/^anthropic\//, ''), u?.inputTokens ?? 0, u?.outputTokens ?? 0)
  const idEnsayo = idModeloPara('ensayo')
  const idRubrica = idModeloPara('rubrica_ensayo')
  const verTope = () => {
    if (gastado >= maxUsd) throw new Error(`Tope de gasto alcanzado (${usd(gastado)} de ${usd(maxUsd)}).`)
  }

  // 1) Armar consignas (una llamada): costo de generar y comprobación de que salen válidas.
  verTope()
  let costoGenerar = 0
  const generadas = await generarConsignas({
    materia: MATERIA,
    area: 'educacion',
    temas: CONSIGNAS.map((c) => c.tema),
    onUsage: (u) => {
      costoGenerar += costoDe(idRubrica, u)
    },
  })
  llamadas++
  gastado += costoGenerar
  console.log(`Generar consignas: ${generadas ? `${generadas.length} consignas válidas` : 'sin consignas válidas'} · ${usd(costoGenerar)}`)

  // 2) Corregir los 5 trabajos con la corrección de la app.
  const corregidas: { r: RespuestaFicticia; nivel: NivelTP }[] = []
  let costoCorregir = 0
  for (const [k, t] of trabajos.entries()) {
    verTope()
    let costo = 0
    const res = await corregirRespuestas({
      materia: MATERIA,
      area: 'educacion',
      consignas: CONSIGNAS,
      respuestas: t.map((r) => ({ consignaId: r.consignaId, texto: r.texto })),
      onUsage: (u) => {
        costo += costoDe(idEnsayo, u)
      },
    })
    llamadas++
    gastado += costo
    costoCorregir += costo
    if (!res) {
      console.log(`Trabajo ${k + 1}: la corrección no fue válida.`)
      continue
    }
    res.forEach((c, i) => corregidas.push({ r: t[i], nivel: c.nivel }))
    console.log(`Trabajo ${k + 1}: ${res.map((c) => c.nivel).join(', ')} · ${usd(costo)}`)
  }

  // 3) Opus juzga las 20 respuestas, a ciegas.
  verTope()
  const items = RESPUESTAS.map((r, i) => {
    const c = CONSIGNAS.find((x) => x.id === r.consignaId)!
    return { id: `r${i + 1}`, consigna: c.enunciado, guia: c.guia, criterios: c.criterios, respuesta: r.texto }
  })
  const salida = (await generateObject({
    model: modeloPara('evaluar_calidad', {}, process.env).modelo,
    schema: z.object({ items: z.array(z.object({ id: z.string(), nivel: z.enum(NIVELES_TP), motivo: z.string() })) }),
    maxOutputTokens: 8000,
    maxRetries: 1,
    system: JUEZ,
    prompt: `RESPUESTAS (JSON):\n${JSON.stringify(items, null, 1)}`,
    providerOptions: { anthropic: opcionesDeEsfuerzo('medio') } as never,
  } as never)) as unknown as { object: { items: { id: string; nivel: NivelTP; motivo: string }[] }; usage: Parameters<typeof usageDelSdk>[0] }
  llamadas++
  const gastoJuez = costoJuez(evaluadorDeCalidad(process.env).id, usageDelSdk(salida.usage))
  gastado += gastoJuez
  const deOpus = new Map(salida.object.items.map((x) => [x.id, x.nivel]))
  const idDe = new Map(RESPUESTAS.map((r, i) => [r, `r${i + 1}`]))

  const contraEsperado: Par[] = corregidas.map((c) => ({ a: c.r.esperado, b: c.nivel }))
  const contraOpus: Par[] = corregidas.flatMap((c) => {
    const o = deOpus.get(idDe.get(c.r)!)
    return o ? [{ a: o, b: c.nivel }] : []
  })
  const opusContraEsperado: Par[] = RESPUESTAS.flatMap((r) => {
    const o = deOpus.get(idDe.get(r)!)
    return o ? [{ a: r.esperado, b: o }] : []
  })

  const nTP = trabajos.length
  const costoPorTP = (costoGenerar + costoCorregir / nTP)
  const informe = [
    `# Medición de la corrección del trabajo práctico (BI3)`,
    ``,
    `Modelo de la corrección y de las consignas: \`${modelo}\`. Juez: Opus (\`evaluar_calidad\`). ${RESPUESTAS.length} respuestas ficticias de *${MATERIA}*, ${nTP} trabajos de ${CONSIGNAS.length} consignas.`,
    ``,
    `| Medida | Resultado |`,
    `|---|---|`,
    `| Corrección = nivel esperado | ${pct(coincidencia(contraEsperado))} (${contraEsperado.filter((p) => p.a === p.b).length} de ${contraEsperado.length}) |`,
    `| Corrección = nivel de Opus | ${pct(coincidencia(contraOpus))} (${contraOpus.filter((p) => p.a === p.b).length} de ${contraOpus.length}) |`,
    `| Opus = nivel esperado (control del set) | ${pct(coincidencia(opusContraEsperado))} |`,
    `| Desvíos graves vs. esperado (Logrado contra Inicial) | ${desviosGraves(contraEsperado)} |`,
    `| Costo de armar las consignas | ${usd(costoGenerar)} |`,
    `| Costo de corregir un trabajo (${CONSIGNAS.length} consignas) | ${usd(costoCorregir / nTP)} |`,
    `| **Costo por trabajo práctico (armar + corregir)** | **${usd(costoPorTP)}** |`,
    `| Costo del juez | ${usd(gastoJuez)} |`,
    `| Llamadas | ${llamadas} (1 armar, ${nTP} corregir, 1 juez) |`,
    `| Gasto total de la corrida | ${usd(gastado)} |`,
    ``,
    tablaDeMatriz('Corrección (columnas) contra lo esperado (filas):', matrizDeConfusion(contraEsperado), 'esperado', 'corrección'),
    ``,
    tablaDeMatriz('Corrección (columnas) contra Opus (filas):', matrizDeConfusion(contraOpus), 'Opus', 'corrección'),
    ``,
    `Gasto de la estimación: no cuenta el pensamiento del modelo (si lo hubiera): es una cota baja.`,
  ].join('\n')
  const destino = resolve(arg('salida') ?? 'docs/calidad/trabajo-practico-2026-12-09.md')
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, informe, 'utf8')
  console.log(`\n${informe}\n\nEscrito en ${destino}`)
}

// Sólo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-trabajo-practico\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
