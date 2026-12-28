import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { leerFuente } from './lib/fuente'
import { manejadoresSinGuardia } from './lib/envio-sin-guardia'

describe('manejadoresSinGuardia', () => {
  const sin = (f: string) => manejadoresSinGuardia('x.tsx', f).map((h) => h.funcion)
  const POST = "await fetch('/x', { method: 'POST' })"

  it('marca el manejador que manda sin trabar antes del await', () => {
    expect(sin(`async function guardar() { setError(null); ${POST} }`)).toEqual(['guardar'])
    expect(sin(`const crear = async () => { ${POST} }`)).toEqual(['crear'])
  })
  it('un setX(true), setX(id), setX(\'texto\') o ref.current = … antes del await traba', () => {
    expect(sin(`async function a() { setGuardando(true); ${POST} }`)).toEqual([])
    expect(sin(`async function a(id) { setOcupado(id); ${POST} }`)).toEqual([])
    expect(sin(`async function a() { setEstado('guardando'); ${POST} }`)).toEqual([])
    expect(sin(`async function a() { enCurso.current = true; ${POST} }`)).toEqual([])
    expect(sin(`async function a() { return enviar(async () => { ${POST} }) }`)).toEqual([])
  })
  it('setX(null), setX(false) y los setters de aviso no cuentan', () => {
    expect(sin(`async function a() { setOcupado(null); ${POST} }`)).toEqual(['a'])
    expect(sin(`async function a() { setGuardando(false); ${POST} }`)).toEqual(['a'])
    expect(sin(`async function a() { setMensaje('listo'); ${POST} }`)).toEqual(['a'])
  })
  it('soltar no es trabar: ref.current = false (o null, undefined, 0) y setX(\'\') no cuentan', () => {
    expect(sin(`async function a() { enCurso.current = false; ${POST} }`)).toEqual(['a'])
    expect(sin(`async function a() { enCurso.current = null; ${POST} }`)).toEqual(['a'])
    expect(sin(`async function a() { enCurso.current = undefined; ${POST} }`)).toEqual(['a'])
    expect(sin(`async function a() { setEstado(''); ${POST} }`)).toEqual(['a'])
    expect(sin('async function a() { setEstado(""); ' + POST + ' }')).toEqual(['a'])
    expect(sin(`async function a() { enCurso.current = true; ${POST} }`)).toEqual([])
  })
  it('lo que se traba DESPUÉS del primer await no cuenta (otro clic ya pasó)', () => {
    expect(sin(`async function a() { await algo(); setGuardando(true); ${POST} }`)).toEqual(['a'])
  })
  it('un GET o un manejador que no es async no se mira', () => {
    expect(sin("async function a() { await fetch('/x') }")).toEqual([])
    expect(sin(`function a() { fetch('/x', { method: 'POST' }) }`)).toEqual([])
  })
})

const RAIZ = join(__dirname, '..')

/** Los que mandan sin trabar antes del await a propósito. Esta lista sólo se achica. */
const EXCEPCIONES: Record<string, string> = {
  'components/docente/armar-diagnostico.tsx generarUno': 'Un paso interno de `correr`, que sólo sale de `generar` (con traba) o de «Reintentar», que no se dibuja mientras `ocupado`.',
  'components/docente/corregir-tipos-dialog.tsx (anónima)': 'Un efecto, no un clic: el pedido se reusa por clave en `pedidoEnCurso` (LS29), un solo POST aunque el efecto corra dos veces.',
  'components/docente/reparto/mandar-practica.tsx armar': 'Sólo se llama desde `confirmar`, que se traba con `confirmando` desde el primer clic.',
  'components/docente/revision-en-vivo.tsx ejecutar': 'Guardado del borrador: una cadena (`cadenaRef`) los corre de a uno, en orden, y cada PATCH deja el mismo borrador.',
  'components/docente/revision-en-vivo.tsx (argumento de useCallback)': 'El mismo guardado en cadena del borrador; no es un botón.',
  'components/share-quiz-dialog.tsx crearElGrupo': 'Solo lo llama `mandar`, que pone `setMandando(true)` antes del await; el POST es idempotente (devuelve el grupo que ya está).',
  'components/subject-content.tsx resolveTeacherProgramId': 'Lo llama `handleStartQuiz`, que se traba con una ref; el POST es idempotente (devuelve la materia ya creada).',
  'components/subject-content.tsx generateQuestionsByMode': 'Lo llama `handleStartQuiz`, que se traba con una ref desde el primer clic.',
  'components/teacher-quiz-review.tsx (argumento de useCallback)': 'Valorar una pregunta (PUT) o sacar la valoración (DELETE): idempotentes por (tarea, pregunta); repetirlos deja el mismo resultado.',
  'app/(app)/autodidacta/[id]/page.tsx pedirGeneracion': 'Un helper de red: lo llama `empezar`, que pone `setEspera` antes del await y apaga los botones con `generando`.',
  'app/(app)/history/historial-cliente.tsx fetchHistory': 'Una carga al montar, no un clic; la migración de «A reforzar» comparte una sola promesa (LS29).',
  'app/(app)/history/historial-cliente.tsx (anónima)': 'La migración única de «A reforzar» (`migracionDeDebiles.current ??=`): un solo POST.',
  'app/(app)/practicar/practicar-cliente.tsx generateQuiz': 'Lo llama `handleStartQuiz`, que se traba con una ref desde el primer clic.',
}

function tsx(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (n === 'node_modules' || n.startsWith('.')) return []
    if (statSync(p).isDirectory()) return tsx(p)
    return /\.tsx$/.test(n) && !/\.test\./.test(n) ? [p] : []
  })
}

describe('LS454 · cada manejador que manda algo al servidor se traba antes de su primer await', () => {
  const hallazgos: string[] = []
  for (const dir of ['components', 'app']) {
    for (const abs of tsx(join(RAIZ, dir))) {
      const rel = abs.slice(RAIZ.length + 1).replace(/\\/g, '/')
      if (rel.startsWith('components/ui/')) continue
      for (const h of manejadoresSinGuardia(rel, leerFuente(abs))) hallazgos.push(`${rel} ${h.funcion}`)
    }
  }
  it('ninguno queda sin trabar fuera de la lista', () => {
    expect(hallazgos.filter((h) => !(h in EXCEPCIONES))).toEqual([])
  })
  it('las excepciones siguen siendo hallazgos (si se arreglan, se sacan de la lista)', () => {
    expect(Object.keys(EXCEPCIONES).filter((k) => !hallazgos.includes(k))).toEqual([])
  })
})
