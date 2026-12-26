/**
 * LS338 · El foco que se pide «para después» (`requestAnimationFrame(() => x.focus())`, `setTimeout(() => x.focus())`) se pierde si el
 * elemento está `disabled` (o todavía no está montado) hasta el próximo render. Es lo que pasó en /preparar (LS333b): tras un error del
 * servidor, `setEnviando(false)` se encolaba y el cuadro de animación corría antes, sobre un campo todavía deshabilitado.
 *
 * Dentro de un manejador de evento (un clic, una tecla) React vacía las actualizaciones antes de que corra el cuadro: ahí no hay carrera.
 * Después de un `await` sí. La forma segura para lo asíncrono es un contador de «pedir foco» y un `useEffect` que enfoca cuando el
 * elemento ya está habilitado. Esta guardia lista cada foco diferido: uno nuevo se agrega a la lista con el motivo por el que es seguro.
 * SOLO SE ACHICA: si uno de la lista ya no existe, se saca.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')

/** Foco diferido que ya se revisó: cuántos hay por archivo y por qué es seguro. */
export const FOCO_DIFERIDO_REVISADO: Record<string, { cantidad: number; motivo: string }> = {
  'components/sistema/aviso-de-borrador.tsx': { cantidad: 2, motivo: 'se pide desde el clic de «Recuperarlos» o «Descartar» (React ya renderizó antes del cuadro); el destino es un campo habilitado o la propia región con tabIndex -1' },
  'components/admin/editor-de-programa.tsx': { cantidad: 1, motivo: 'se pide desde manejadores de clic (mover o borrar): React ya renderizó antes del cuadro; los botones destino no están deshabilitados por una carga' },
  'components/docente/agregar-alumno.tsx': { cantidad: 1, motivo: 'tras validar en el envío, antes de `enviando`; los campos no se deshabilitan mientras se envía' },
  'components/docente/calendario-de-examenes.tsx': { cantidad: 1, motivo: 'tras una tecla en la grilla (manejador de evento); la celda destino siempre está habilitada' },
  'components/entrada/ingreso-con-email.tsx': { cantidad: 1, motivo: 'el campo del código no tiene `disabled` (solo el botón se deshabilita con `ocupado`)' },
}

/** Los archivos donde LS333b ya reemplazó el foco diferido por un efecto (en otra rama): se aceptan con o sin él hasta que esa rama entre. */
const ARREGLADOS_EN_LS333B = new Set<string>()

function sinComentarios(fuente: string): string {
  return fuente.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|[^:])\/\/.*$/gm, '$1')
}

/** Líneas (1-based) con un `requestAnimationFrame(` o `setTimeout(` o `queueMicrotask(` cuya función llama a `.focus(` en las 3 líneas siguientes. */
export function focoDiferido(fuente: string): number[] {
  const lineas = sinComentarios(fuente).split('\n')
  const salida: number[] = []
  lineas.forEach((l, i) => {
    if (!/\b(requestAnimationFrame|setTimeout|queueMicrotask)\s*\(/.test(l)) return
    const ventana = lineas.slice(i, i + 4).join('\n')
    if (/\.focus\s*\(/.test(ventana)) salida.push(i + 1)
  })
  return salida
}

function archivos(dir: string, salida: string[] = []): string[] {
  for (const e of readdirSync(path.join(RAIZ, dir), { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.next') continue
    const rel = `${dir}/${e.name}`
    if (e.isDirectory()) archivos(rel, salida)
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) salida.push(rel)
  }
  return salida
}

describe('LS338 · foco diferido', () => {
  it('cada foco diferido de app/ y components/ está revisado, y la lista solo se achica', () => {
    const hallados: Record<string, number> = {}
    for (const f of [...archivos('app'), ...archivos('components')]) {
      const n = focoDiferido(readFileSync(path.join(RAIZ, f), 'utf8')).length
      if (n > 0) hallados[f] = n
    }
    const sinRevisar = Object.entries(hallados).filter(([f, n]) => !ARREGLADOS_EN_LS333B.has(f) && n > (FOCO_DIFERIDO_REVISADO[f]?.cantidad ?? 0)).map(([f, n]) => `${f}: ${n}`)
    expect(sinRevisar, `Foco diferido sin revisar (usá un efecto que enfoque cuando el elemento esté habilitado):\n${sinRevisar.join('\n')}`).toEqual([])
    const sobrantes = Object.entries(FOCO_DIFERIDO_REVISADO).filter(([f, v]) => (hallados[f] ?? 0) < v.cantidad).map(([f]) => f)
    expect(sobrantes, `Ya no tienen foco diferido: sacalos de la lista:\n${sobrantes.join('\n')}`).toEqual([])
  })

  describe('autotest del detector', () => {
    it('encuentra el patrón de /preparar y sus variantes', () => {
      expect(focoDiferido('a()\nrequestAnimationFrame(() => campo.current?.focus())\n')).toEqual([2])
      expect(focoDiferido("setTimeout(() => document.getElementById('x')?.focus(), 0)")).toEqual([1])
      expect(focoDiferido('requestAnimationFrame(() => {\n  const c = el()\n  c?.focus()\n})')).toEqual([1])
      expect(focoDiferido('queueMicrotask(() => ref.current?.focus())')).toEqual([1])
    })
    it('no marca un foco directo, un efecto ni una animación sin foco', () => {
      expect(focoDiferido('useEffect(() => { ref.current?.focus() }, [x])')).toEqual([])
      expect(focoDiferido('requestAnimationFrame(frame)\n\n\n\nx.focus()')).toEqual([])
      expect(focoDiferido('setTimeout(() => setAviso(null), 300)')).toEqual([])
    })
    it('no se deja engañar por comentarios', () => {
      expect(focoDiferido('// requestAnimationFrame(() => x.focus())\n/* setTimeout(() => y.focus()) */')).toEqual([])
    })
  })
})
