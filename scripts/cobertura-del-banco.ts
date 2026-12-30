/**
 * L65-4 · Cobertura del banco: por programa, unidad y tema, cuántas preguntas se le pueden servir hoy a un alumno sin pase y
 * en qué temas una práctica de 5 o de 10 todavía iría a la IA.
 *
 *   npx tsx scripts/cobertura-del-banco.ts                    (staging)
 *   npx tsx scripts/cobertura-del-banco.ts --env=production   (producción: la corre Claude)
 *
 * SOLO LEE, en cualquier entorno (`soloLectura`). Sin --env va a staging. Imprime cantidades por programa, unidad y tema;
 * nunca enunciados ni datos de usuarios. Solo programas publicados: sus nombres son del catálogo (el de un borrador pedido
 * desde la app lo escribe la persona). La cuenta es la de la práctica (`elegirConRepaso`), con un solo tema y para
 * alguien que todavía no vio nada: sin pase, sin respuesta corta y sin repetidas.
 */
import { TIPOS_SIN_PASE, tiposPorDefectoDeLaMateria } from '../lib/autodidacta'
import { temasDelPrograma } from '../lib/programas-compartidos-banco'
import { elegirConRepaso } from '../lib/programas-compartidos-banco-elegir'
import { MINIMO_DE_PRACTICA_SIN_IA } from '../lib/programas-compartidos-banco-practica'
import type { QuestionType } from '../lib/types'
import type { Sql } from './lib/db-target'
import { argumentosConEntorno, soloLectura } from './medir-banco-del-programa'

export interface FilaDePrograma { id: number; nombre: string; estado: string; institucion_id: number | null; temario: unknown; area: string | null }
export interface FilaDeBanco { id: number; programa_id: number; tema_clave: string; tipo: string; pregunta: Record<string, unknown> }

/** `corta`: se sirve del banco sin IA, con menos preguntas que las pedidas. */
export type Destino = 'banco' | 'corta' | 'ia'

export interface CoberturaDelPrograma {
  id: number
  nombre: string
  estado: string
  conInstituto: boolean
  unidades: { unidad: string; sirven: number; temas: { tema: string; sirven: number; de5: Destino; de10: Destino }[] }[]
}

function destino(sirven: number, pedidas: number): Destino {
  if (sirven >= pedidas) return 'banco'
  return sirven >= Math.min(pedidas, MINIMO_DE_PRACTICA_SIN_IA) ? 'corta' : 'ia'
}

export function cobertura(programas: readonly FilaDePrograma[], banco: readonly FilaDeBanco[]): CoberturaDelPrograma[] {
  return programas.map((p) => {
    const deLaMezcla = tiposPorDefectoDeLaMateria(p.area).filter((t) => TIPOS_SIN_PASE.includes(t))
    const mezcla: QuestionType[] = deLaMezcla.length > 0 ? deLaMezcla : ['multiple_choice']
    const conInstituto = p.institucion_id != null
    const propio = banco.filter((f) => Number(f.programa_id) === Number(p.id))
    const unidades = new Map<string, CoberturaDelPrograma['unidades'][number]>()

    for (const t of temasDelPrograma(p.temario)) {
      const stock = propio
        .filter((f) => f.tema_clave === t.temaClave)
        .map((f) => ({ id: Number(f.id), temaClave: f.tema_clave, tipo: f.tipo, pregunta: f.pregunta }))
      const sirven = elegirConRepaso({
        stock, servidas: [], repasables: [], previas: [], temas: [{ id: t.temaClave, name: t.temaNombre }],
        cantidad: stock.length, tipos: mezcla, mezcla, azar: () => 0.5,
      }).ids.length
      const unidad = unidades.get(t.unidadClave) ?? { unidad: t.unidadNombre, sirven: 0, temas: [] }
      unidad.sirven += sirven
      // Sin instituto el programa no usa el banco (`fuenteDeLaPractica`), tenga lo que tenga.
      unidad.temas.push({ tema: t.temaNombre, sirven, de5: conInstituto ? destino(sirven, 5) : 'ia', de10: conInstituto ? destino(sirven, 10) : 'ia' })
      unidades.set(t.unidadClave, unidad)
    }
    return { id: Number(p.id), nombre: p.nombre, estado: p.estado, conInstituto, unidades: [...unidades.values()] }
  })
}

export function informe(programas: readonly CoberturaDelPrograma[]): string {
  const lineas: string[] = []
  const contar = (p: CoberturaDelPrograma) => {
    const temas = p.unidades.flatMap((u) => u.temas)
    return {
      temas: temas.length,
      sirven: temas.reduce((n, t) => n + t.sirven, 0),
      ia5: temas.filter((t) => t.de5 === 'ia').length,
      cortas: temas.filter((t) => t.de10 === 'corta').length,
    }
  }
  for (const p of programas) {
    const n = contar(p)
    lineas.push('', `${p.nombre} (programa ${p.id}, ${p.estado}${p.conInstituto ? '' : ', sin instituto: no usa el banco'})`)
    lineas.push(`  ${n.temas} temas, ${n.sirven} preguntas que sirven. Van a la IA: ${n.ia5} temas. Práctica de 10 con menos de 10: ${n.cortas} temas.`)
    for (const u of p.unidades) {
      lineas.push(`  ${u.unidad}: ${u.sirven}`)
      for (const t of u.temas) lineas.push(`    ${String(t.sirven).padStart(3)}  de 5: ${t.de5.padEnd(5)}  de 10: ${t.de10.padEnd(5)}  ${t.tema}`)
    }
  }
  const total = programas.map(contar).reduce((a, b) => ({ temas: a.temas + b.temas, sirven: a.sirven + b.sirven, ia5: a.ia5 + b.ia5, cortas: a.cortas + b.cortas }), { temas: 0, sirven: 0, ia5: 0, cortas: 0 })
  lineas.push('', `TOTAL: ${programas.length} programas, ${total.temas} temas, ${total.sirven} preguntas que sirven. Temas que van a la IA: ${total.ia5}. Temas con práctica de 10 corta: ${total.cortas}.`)
  return lineas.join('\n')
}

export async function leer(sql: Sql): Promise<{ programas: FilaDePrograma[]; banco: FilaDeBanco[] }> {
  const programas = (await sql`
    SELECT id, nombre, estado, institucion_id, temario, perfil ->> 'area' AS area
    FROM programas_compartidos
    WHERE estado = 'publicado'
    ORDER BY nombre, id
  `) as FilaDePrograma[]
  const banco = (await sql`SELECT id, programa_id, tema_clave, tipo, pregunta FROM banco_programa_preguntas WHERE estado = 'activa' ORDER BY id`) as FilaDeBanco[]
  return { programas, banco }
}

async function main() {
  const { pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)
  const { resolveDbTarget } = await import('./lib/db-target')
  const d = await resolveDbTarget({ action: 'cobertura del banco (solo lectura)', destructive: false })
  const { programas, banco } = await leer(soloLectura(d.sql))
  console.log(informe(cobertura(programas, banco)))
}

// Solo corre como script: el test importa lo de arriba sin disparar nada.
if (/cobertura-del-banco\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
