/**
 * Tanda BD · BD14 — Medición del contexto variado.
 *
 * La orientación de la carrera (`contextoProfesional`) entra en como máximo un tercio de las preguntas; el resto
 * usa contextos cotidianos distintos entre sí y de la edad (ver `instruccionDeContexto` en lib/education-context.ts).
 * Esto mide si el modelo lo cumple: 3 cuestionarios de 10 en DOS materias con orientación técnica, por el mismo camino
 * que la app (`generateQuiz` en vivo + verificador de claves).
 *
 *   npx tsx --tsconfig <worktree>/tsconfig.json scripts/medir-contexto.ts                          (en seco, IA simulada, no gasta)
 *   npx tsx --tsconfig <worktree>/tsconfig.json scripts/medir-contexto.ts --real --env=staging     (gasta: ~USD 0,45 los 6 cuestionarios)
 *
 * Opciones: --max-usd=<tope, por defecto 1,5> · --cuestionarios=<por materia, por defecto 3> · --salida=<md>
 *
 * Pedidos: dos armados a mano con datos ficticios (el seed de staging sólo trae la Tecnicatura en Análisis de Sistemas, una
 * materia; y la orientación sólo entra por `curriculum.contexto_profesional`, que no se escribe desde acá). La orientación se pasa
 * por `opciones.contextoProfesional` de `generateQuiz`, que existe sólo para medir: el resto del camino es el de la app.
 *
 * Modelos (nunca Gemini): generación Haiku 5.5 con esfuerzo bajo, verificador Sonnet 5.5, juez de contexto Haiku 5.5. Se fijan
 * dentro del proceso y la guardia corta ANTES de la primera llamada si alguno no es de Anthropic. Sin `--real` no llama a nadie.
 *
 * Quién decide «usa la orientación»: el juez Haiku (lee el enunciado y dice si el problema está situado en el dominio de la
 * orientación, no si nombra una palabra) y, aparte, una heurística de palabras clave de la orientación como contrapeso barato
 * y determinista. El informe trae las dos y marca las preguntas donde discrepan. «Contextos distintos» sale de la etiqueta que
 * el juez le pone al escenario de cada pregunta (2 a 4 palabras), normalizada; es una cota: dos etiquetas casi iguales cuentan
 * como distintas.
 *
 * Costo: estimado por tokens (`estimateCostUsd`); este script no escribe en `ai_usage_log`, así que no hay fila que leer.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { exigirModelosAnthropic, fijarModelosDeProduccion, HAIKU, SONNET, VARIANTES } from './qa/medir-claves'

// ─── Lo que se importa en los tests (sin efectos) ────────────────────────────

export interface PedidoDeContexto {
  id: string
  materia: string
  nivel: string
  grado: string
  carrera: string
  temas: string[]
  /** Aplicación profesional de la unidad (lo que declara el programa; ficticio). */
  aplicacion: string
  herramientas: string[]
  /** Palabras (en minúscula, sin tildes) que delatan que el enunciado está en el dominio de la orientación. */
  palabrasClave: string[]
}

export const PEDIDOS_DE_CONTEXTO: PedidoDeContexto[] = [
  {
    id: 'electronica-mat',
    materia: 'Matemática',
    nivel: 'Superior',
    grado: '1er Año',
    carrera: 'Tecnicatura Superior en Electrónica',
    temas: ['Ecuaciones lineales y sistemas de dos ecuaciones', 'Funciones lineales y su gráfica', 'Proporcionalidad y porcentajes'],
    aplicacion: 'Cálculo de tensiones, corrientes y resistencias en circuitos de continua; calibración de sensores con una recta de ajuste',
    herramientas: ['Multímetro', 'Simulador de circuitos'],
    palabrasClave: ['circuito', 'resistencia', 'resistor', 'ohm', 'voltaje', 'tension', 'corriente', 'amperio', 'ampere', 'volt', 'sensor', 'led', 'placa', 'capacitor', 'condensador', 'bateria', 'multimetro', 'electronic', 'electric', 'transistor', 'soldar', 'microcontrolador', 'senal'],
  },
  {
    id: 'mecatronica-fis',
    materia: 'Física',
    nivel: 'Superior',
    grado: '1er Año',
    carrera: 'Tecnicatura Superior en Mecatrónica',
    temas: ['Movimiento rectilíneo uniforme y uniformemente variado', 'Fuerza, masa y aceleración (segunda ley de Newton)', 'Trabajo y potencia'],
    aplicacion: 'Dimensionamiento de motores, cintas transportadoras y actuadores; cálculo de la potencia necesaria para mover una carga en una línea automatizada',
    herramientas: ['Planilla de cálculo', 'Simulador de sistemas mecánicos'],
    palabrasClave: ['motor', 'cinta transportadora', 'actuador', 'robot', 'brazo robotico', 'sensor', 'plc', 'automatiz', 'linea de produccion', 'linea de montaje', 'engranaje', 'servo', 'pieza', 'maquina', 'torno', 'fresadora', 'carga', 'cinta', 'planta', 'industrial', 'mecatron'],
  },
]

export const sinTildes = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Heurística barata: ¿el texto nombra algo del dominio de la orientación? */
export function usaOrientacionPorPalabras(texto: string, palabrasClave: readonly string[]): boolean {
  const t = sinTildes(texto)
  return palabrasClave.some((p) => t.includes(sinTildes(p)))
}

/** Etiquetas de contexto distintas (normalizadas), sin contar las «sin contexto». */
export function contextosDistintos(etiquetas: readonly string[]): number {
  const vistas = new Set<string>()
  for (const e of etiquetas) {
    const n = sinTildes(e).replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim()
    if (!n || n === 'sin contexto' || n === 'abstracto' || n === 'ninguno') continue
    vistas.add(n)
  }
  return vistas.size
}

export interface PreguntaMedida {
  enunciado: string
  usaJuez: boolean
  usaPalabras: boolean
  contexto: string
  sinVerificar: boolean
}

export interface CuestionarioMedido {
  pedido: string
  materia: string
  pedidas: number
  preguntas: PreguntaMedida[]
  rehechas: number
  descartadas: number
  costoUsd: number
}

export const tope = (n: number) => Math.floor(n / 3)

/**
 * Lo que cuesta un cuestionario de 10 con su verificación y su juez: ~US$0,07 medido (4 cuestionarios = US$0,27 el 8/12).
 * Se usa para no EMPEZAR uno que el tope no alcanza a cubrir; con datos reales se usa el promedio si es mayor.
 */
export const COSTO_ESTIMADO_POR_CUESTIONARIO_USD = 0.08

/** ¿Alcanza el tope para otro cuestionario? Con `--max-usd=0` nunca. */
export function alcanzaParaOtro(gastado: number, maxUsd: number, yaMedidos: number, costoReal: number): boolean {
  const porCuestionario = Math.max(COSTO_ESTIMADO_POR_CUESTIONARIO_USD, yaMedidos > 0 ? costoReal / yaMedidos : 0)
  return gastado + porCuestionario <= maxUsd
}

export function resumirCuestionario(c: CuestionarioMedido) {
  const n = c.preguntas.length
  const usan = c.preguntas.filter((p) => p.usaJuez).length
  const usanPalabras = c.preguntas.filter((p) => p.usaPalabras).length
  const discrepan = c.preguntas.filter((p) => p.usaJuez !== p.usaPalabras).length
  const verificadas = c.preguntas.filter((p) => !p.sinVerificar).length
  return {
    n,
    usan,
    usanPalabras,
    discrepan,
    verificadas,
    contextos: contextosDistintos(c.preguntas.map((p) => p.contexto)),
    sinContexto: c.preguntas.filter((p) => contextosDistintos([p.contexto]) === 0).length,
    cumple: usan <= tope(c.pedidas),
  }
}

/** Una tabla por materia y el total de «usan la orientación» sobre lo que llegó. */
export function armarInforme(
  cuestionarios: CuestionarioMedido[],
  datos: { simulado: boolean; modelos: { generador: string; verificador: string; juez: string }; gastoUsd: number; fecha: string; topes: number },
): string {
  const materias = [...new Set(cuestionarios.map((c) => c.materia))]
  const secciones = materias.map((materia) => {
    const cs = cuestionarios.filter((c) => c.materia === materia)
    const filas = cs.map((c, i) => {
      const r = resumirCuestionario(c)
      return `| ${i + 1} | ${r.n} de ${c.pedidas} | ${r.usan} (tope ${tope(c.pedidas)}) ${r.cumple ? 'sí cumple' : 'NO cumple'} | ${r.usanPalabras} | ${r.discrepan} | ${r.contextos} | ${r.sinContexto} | ${r.verificadas} de ${r.n} | ${c.rehechas} | ${c.descartadas} |`
    })
    const rs = cs.map(resumirCuestionario)
    const suma = (f: (r: ReturnType<typeof resumirCuestionario>) => number) => rs.reduce((s, r) => s + f(r), 0)
    const total = suma((r) => r.n)
    const todos = cs.flatMap((c) => c.preguntas.map((p) => p.contexto))
    return `### ${materia} · ${cs[0]?.pedido ?? ''}

| Cuestionario | Llegaron | Usan la orientación (juez) | Usan (palabras clave) | Discrepan | Contextos distintos | Sin contexto | Claves verificadas | Rehechas | Descartadas |
|---|---|---|---|---|---|---|---|---|---|
${filas.join('\n')}

Resumen: **${suma((r) => r.usan)} de ${total}** preguntas usan la orientación según el juez (${suma((r) => r.usanPalabras)} por palabras clave); ${rs.filter((r) => r.cumple).length} de ${cs.length} cuestionarios cumplen el tope de un tercio. Contextos distintos en las ${total}: ${contextosDistintos(todos)}. Claves verificadas: ${suma((r) => r.verificadas)} de ${total}.`
  })
  const todasLasPreguntas = cuestionarios.flatMap((c) => c.preguntas)
  const detalle = cuestionarios
    .map((c, i) => {
      const usan = c.preguntas.filter((p) => p.usaJuez)
      if (usan.length === 0) return ''
      return `- ${c.materia} #${(i % 3) + 1} (usan la orientación): ${usan.map((p) => `«${p.enunciado.slice(0, 110)}»`).join(' · ')}`
    })
    .filter(Boolean)
    .join('\n')
  return `# BD14 · Contexto variado en las preguntas (${datos.fecha})

${datos.simulado ? '**EN SECO**: IA simulada, sólo prueba el script; no sirve para decidir.' : 'Medición real contra staging, con modelos de Anthropic.'}

Regla probada: la orientación de la carrera entra en como máximo un tercio de las preguntas (con 10, hasta ${datos.topes}); el resto usa contextos cotidianos distintos entre sí y de la edad. Generación por el mismo camino que la app (\`generateQuiz\` en vivo + verificador de claves).

Modelos: generación ${datos.modelos.generador} (esfuerzo bajo, sin respaldo) · verificador ${datos.modelos.verificador} · juez de contexto ${datos.modelos.juez}.

${secciones.join('\n\n')}

## Total

- Preguntas medidas: ${todasLasPreguntas.length}. Usan la orientación (juez): ${todasLasPreguntas.filter((p) => p.usaJuez).length}. Palabras clave: ${todasLasPreguntas.filter((p) => p.usaPalabras).length}.
- Costo estimado por tokens (generación, verificador y juez): US$${datos.gastoUsd.toFixed(4)}. No se leyó de \`ai_usage_log\`: el script no escribe ahí.
${detalle ? `\n## Preguntas que usan la orientación\n\n${detalle}\n` : ''}
## Cómo leerlo

- «Usan la orientación (juez)» es la cifra que manda; las palabras clave son un contrapeso y «Discrepan» marca dónde difieren (revisar a mano).
- «Contextos distintos» es una cota por etiquetas del juez: dos escenarios casi iguales pueden contar como distintos.
- «Sin contexto» son preguntas abstractas (una cuenta sin escenario): no cuentan como contexto ni como orientación.
`
}

// ─── Lo que corre sólo como script ───────────────────────────────────────────

const arg = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)
const usd = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`

interface JuezDeContexto {
  juzgar: (p: PedidoDeContexto, enunciados: { id: string; enunciado: string }[]) => Promise<{ id: string; usa_orientacion: boolean; contexto: string }[]>
}

async function iaSimulada() {
  const { MockLanguageModelV3 } = await import('ai/test')
  let serie = 0
  const modelo = new MockLanguageModelV3({
    modelId: 'simulado',
    doGenerate: async (opciones) => {
      const texto = JSON.stringify(opciones.prompt)
      const n = Number(texto.match(/Genera (\d+) preguntas/)?.[1] ?? 3)
      const tipos = (texto.match(/EXACTAMENTE uno de estos valores: ([a-z_, ]+)\)/)?.[1] ?? 'multiple_choice').split(', ')
      await new Promise((r) => setTimeout(r, 30))
      const escenarios = ['en un circuito con una resistencia', 'en una panadería', 'en un partido de fútbol', 'en un viaje en colectivo', 'en una cinta transportadora', 'en una huerta', 'en un recital']
      const questions = Array.from({ length: n }, (_, i) => {
        serie++
        const a = serie + 10
        const b = serie * 3 + 7
        const suma = a + b
        const type = tipos[i % tipos.length]
        const base = { id: `q${i + 1}`, topic: 't1', topicName: 'Tema', explanation: `Se suma ${a} y ${b}: da ${suma}.` }
        const esc = escenarios[serie % escenarios.length]
        if (type === 'true_false') return { ...base, type, question: `Verdadero o falso: ${esc}, la suma ${a} + ${b} es ${suma}.`, correctAnswer: true }
        if (type === 'numeric') return { ...base, type, question: `Calculá ${a} + ${b} ${esc}.`, correctAnswer: suma }
        return { ...base, type: 'multiple_choice', question: `Calculá ${a} + ${b} ${esc}.`, options: [`${suma}`, `${suma + 1}`, `${suma - 1}`, `${suma + 2}`], correctAnswer: 0 }
      })
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ questions }) }],
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: { inputTokens: { total: 3000, noCache: 3000, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 90 * n, text: 90 * n, reasoning: 0 } },
        warnings: [],
      }
    },
  })
  const llamar = async ({ tarea, prompt }: { tarea: string; prompt: string }) => {
    await new Promise((r) => setTimeout(r, 10))
    const usage = { inputTokens: 500, outputTokens: 60 }
    const m = prompt.match(/(\d+) \+ (\d+)/)
    const suma = m ? Number(m[1]) + Number(m[2]) : NaN
    if (tarea === 'resolver') {
      const tf = prompt.includes('«verdadero» o «falso»')
      const num = prompt.includes('sólo con el número')
      const opciones = [...prompt.matchAll(/^([A-J])\) (-?\d+)$/gm)].map((x) => ({ letra: x[1], valor: Number(x[2]) }))
      const respuesta = tf ? 'verdadero' : num ? String(suma) : (opciones.find((o) => o.valor === suma)?.letra ?? 'ninguna')
      return { objeto: { respuesta, justificacion: 'simulado' }, usage }
    }
    return { objeto: { sostiene: true, motivo: 'simulado' }, usage }
  }
  const juez: JuezDeContexto = {
    juzgar: async (p, enunciados) =>
      enunciados.map((e) => ({
        id: e.id,
        usa_orientacion: usaOrientacionPorPalabras(e.enunciado, p.palabrasClave),
        contexto: (e.enunciado.match(/en (?:un|una) ([a-záéíóúñ ]+?)(?:[.,]|$)/i)?.[1] ?? 'sin contexto').trim(),
      })),
  }
  return { modelo, llamar, juez }
}

async function main() {
  const real = process.argv.includes('--real')
  const maxUsdArg = arg('max-usd')
  const maxUsd = maxUsdArg === undefined ? 1.5 : Number(maxUsdArg)
  if (!Number.isFinite(maxUsd) || maxUsd < 0) throw new Error(`--max-usd=${maxUsdArg} no es un número válido.`)
  const porMateria = Math.max(1, Number(arg('cuestionarios')) || 3)
  const salida = resolve(arg('salida') ?? 'docs/calidad/contexto-2026-12-08.md')
  const N = 10

  if (real) {
    if (!process.argv.includes('--env=staging')) throw new Error('Lo real sólo corre contra staging: agregá --env=staging.')
    // Los modelos se fijan primero y la guardia mira antes de la primera llamada: nunca Gemini.
    fijarModelosDeProduccion(process.env, VARIANTES.sonnet)
    process.env.MAESTRIA_MODELO_AYUDA = HAIKU
    process.env.MAESTRIA_ESFUERZO_AYUDA = 'ninguno'
    exigirModelosAnthropic(process.env, { verificador: true })
    if (process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA !== SONNET) throw new Error('El verificador tiene que ser Sonnet 5.5.')
    const { resolveDbTarget } = await import('./lib/db-target')
    const destino = await resolveDbTarget({ action: 'medición de contexto variado (no escribe)', destructive: true })
    if (destino.environment !== 'staging') throw new Error(`La base es ${destino.environment}, no staging: no se mide.`)
    const { cargarClavesDeIA } = await import('./qa/lib/entorno')
    cargarClavesDeIA()
    if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) {
      console.log('No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY (ni en el entorno ni en .env.staging.local): la medición real se saltea.')
      return
    }
  }

  const { generateQuiz } = await import('../lib/quiz-generation')
  const { estimateCostUsd } = await import('../lib/ai-usage')
  const { PLAZO_DE_VERIFICACION_MS } = await import('../lib/verificar-pregunta')
  const ia = real ? null : await iaSimulada()
  const ids = real
    ? await (async () => {
        const { idModeloPara } = await import('../lib/modelos-ia')
        return { generador: idModeloPara('generar_cuestionario'), verificador: idModeloPara('verificar_pregunta'), juez: idModeloPara('ayuda') }
      })()
    : { generador: 'simulado', verificador: 'simulado', juez: 'simulado' }

  console.log(real ? `REAL · tope ${usd(maxUsd)} · ${porMateria} cuestionarios de ${N} por materia` : `EN SECO (IA simulada) · ${porMateria} cuestionarios de ${N} por materia`)

  let gastado = 0
  const cortar = new AbortController()
  const gastar = (c: number) => {
    gastado += c
    if (gastado >= maxUsd && !cortar.signal.aborted) {
      console.log(`Tope de gasto alcanzado (${usd(gastado)} de ${usd(maxUsd)}): se corta.`)
      cortar.abort()
    }
  }

  const juezReal: JuezDeContexto = {
    juzgar: async (p, enunciados) => {
      const { z } = await import('zod')
      const { generateObject } = await import('ai')
      const { modeloPara } = await import('../lib/modelos-ia')
      const r = await generateObject({
        model: modeloPara('ayuda', {}, process.env).modelo,
        schema: z.object({ items: z.array(z.object({ id: z.string(), usa_orientacion: z.boolean(), contexto: z.string() })) }),
        maxOutputTokens: 4000,
        maxRetries: 1,
        system:
          `Clasificás enunciados de preguntas de un cuestionario. La orientación de la carrera es «${p.carrera}» (${p.aplicacion}). Para cada enunciado devolvés:\n` +
          '- usa_orientacion: true SÓLO si el problema está situado en el dominio de esa orientación (su vocabulario, sus objetos, sus decisiones); false si es un escenario cotidiano o una cuenta sin escenario.\n' +
          '- contexto: el escenario del enunciado en 2 a 4 palabras, en minúscula y siempre con el mismo nombre para el mismo escenario (por ejemplo «compra en el kiosco», «partido de fútbol», «circuito con resistencias»). Si no hay escenario, «sin contexto».\n' +
          'Devolvés un item por enunciado, con el mismo id.',
        prompt: `ENUNCIADOS (JSON):\n${JSON.stringify(enunciados, null, 1)}`,
      } as never)
      const out = r as unknown as { object: { items: { id: string; usa_orientacion: boolean; contexto: string }[] }; usage?: { inputTokens?: number; outputTokens?: number } }
      gastar(estimateCostUsd(ids.juez.replace(/^anthropic\//, ''), out.usage?.inputTokens ?? 0, out.usage?.outputTokens ?? 0))
      return out.object.items
    },
  }
  const juez = ia ? ia.juez : juezReal

  const medidos: CuestionarioMedido[] = []
  for (const pedido of PEDIDOS_DE_CONTEXTO) {
    for (let k = 1; k <= porMateria; k++) {
      if (cortar.signal.aborted) break
      if (real && !alcanzaParaOtro(gastado, maxUsd, medidos.length, gastado)) {
        console.log(`Se frena antes de ${pedido.id} #${k}: ${usd(gastado)} gastados y otro cuestionario costaría ~${usd(COSTO_ESTIMADO_POR_CUESTIONARIO_USD)} (tope ${usd(maxUsd)}).`)
        cortar.abort()
        break
      }
      let costo = 0
      let rehechas = 0
      let descartadas = 0
      const llegadas: { pregunta: Record<string, unknown>; sinVerificar: boolean }[] = []
      const costoDe = (modelo: string, e: number, s: number) => {
        const c = estimateCostUsd(modelo.replace(/^anthropic\//, ''), e, s)
        costo += c
        gastar(c)
      }
      const topics = pedido.temas.map((name, i) => ({ id: `t${i + 1}`, name }))
      try {
        const r = await generateQuiz(
          {
            subject: pedido.materia,
            subjectUnits: [{ name: 'Unidad 1', topics }],
            topics,
            mode: 'practico',
            previousQuestions: [],
            questionCount: N,
            nivel: pedido.nivel,
            grado: pedido.grado,
            carrera: pedido.carrera,
            difficulty: 'intermedio',
            explicitQuestionTypes: ['multiple_choice', 'numeric', 'true_false'],
          } as never,
          (u) => costoDe(ids.generador, u?.inputTokens ?? 0, u?.outputTokens ?? 0),
          { descarte: (_, motivo) => { if (motivo === 'clave_dudosa') descartadas++ } },
          {
            contextoProfesional: { carrera: pedido.carrera, unidades: [{ eje: 'Unidad 1', aplicacion: pedido.aplicacion, herramientas: pedido.herramientas }] },
            ...(ia ? { modelo: ia.modelo as never } : {}),
            signal: cortar.signal,
            enVivo: {
              alPregunta: ({ pregunta, sinVerificar }) => {
                llegadas.push({ pregunta: pregunta as unknown as Record<string, unknown>, sinVerificar: !!sinVerificar })
              },
            },
            verificador: {
              ...(ia ? { llamar: ia.llamar as never } : {}),
              timeoutMs: PLAZO_DE_VERIFICACION_MS,
              alUso: ({ usage }) => costoDe(ids.verificador, usage?.inputTokens ?? 0, usage?.outputTokens ?? 0),
              alVeredicto: ({ estado, rehecha }) => { if (!rehecha && estado === 'mal') rehechas++ },
            },
          },
        )
        if (!r.ok) console.log(`${pedido.id} #${k}: sin preguntas`)
      } catch (e) {
        console.log(`${pedido.id} #${k}: ERROR ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`)
      }
      const enunciados = llegadas.map((l, i) => ({ id: String(i + 1), enunciado: String(l.pregunta.question ?? '') }))
      let etiquetas = new Map<string, { usa_orientacion: boolean; contexto: string }>()
      if (enunciados.length > 0) {
        try {
          etiquetas = new Map((await juez.juzgar(pedido, enunciados)).map((x) => [x.id, x]))
        } catch (e) {
          console.log(`${pedido.id} #${k}: el juez falló (${(e instanceof Error ? e.message : String(e)).slice(0, 100)})`)
        }
      }
      medidos.push({
        pedido: pedido.id,
        materia: pedido.materia,
        pedidas: N,
        rehechas,
        descartadas,
        costoUsd: costo,
        preguntas: enunciados.map((e, i) => {
          const et = etiquetas.get(e.id)
          return {
            enunciado: e.enunciado,
            usaJuez: et?.usa_orientacion ?? false,
            usaPalabras: usaOrientacionPorPalabras(e.enunciado, pedido.palabrasClave),
            contexto: et?.contexto ?? 'sin contexto',
            sinVerificar: llegadas[i].sinVerificar,
          }
        }),
      })
      const r = resumirCuestionario(medidos[medidos.length - 1])
      console.log(`${pedido.id} #${k}: ${r.n}/${N} · usan la orientación ${r.usan} (palabras ${r.usanPalabras}) · contextos ${r.contextos} · verificadas ${r.verificadas} · ${usd(gastado)} acumulado`)
    }
  }

  const texto = armarInforme(medidos, { simulado: !real, modelos: ids, gastoUsd: gastado, fecha: '2026-12-08', topes: tope(N) })
  const destino = real ? salida : salida.replace(/\.md$/, '.simulado.md')
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, texto, 'utf8')
  console.log(`\n${texto}\nEscrito en ${destino}`)
}

// Sólo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-contexto\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
