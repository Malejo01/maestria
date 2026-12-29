import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AUTODIDACTA, PREPARAR, TITULOS } from '@/lib/textos'

/**
 * BI4 · Lo que ve el alumno en «Me preparo solo para un examen» no usa la jerga
 * de la app: ni «autodidacta» ni «materia personal». Y la primera vez que
 * aparece «pase», se explica.
 */
const JERGA = /autodidact|materia(s)? personal/i

/** Todos los textos de un bloque, llamando a las funciones con argumentos de muestra. */
function textosDe(valor: unknown): string[] {
  if (typeof valor === 'string') return [valor]
  if (typeof valor === 'function') return textosDe((valor as (...a: unknown[]) => unknown)(2, 3, 'Ejemplo'))
  if (Array.isArray(valor)) return valor.flatMap(textosDe)
  if (valor && typeof valor === 'object') return Object.values(valor).flatMap(textosDe)
  return []
}

describe('BI4 · textos sin jerga', () => {
  it('ni los textos de /autodidacta ni los de /preparar la usan', () => {
    for (const texto of [...textosDe(AUTODIDACTA), ...textosDe(PREPARAR), TITULOS.autodidacta]) expect(texto).not.toMatch(JERGA)
  })

  it('el modo se llama «Me preparo solo para un examen»', () => {
    expect(AUTODIDACTA.entrada).toBe('Me preparo solo para un examen')
    expect(AUTODIDACTA.titulo).toBe('Me preparo solo para un examen')
    expect(TITULOS.autodidacta).toBe('Me preparo solo para un examen')
  })

  it('«pase» se explica corto', () => {
    expect(AUTODIDACTA.paseExplicado.conFecha).toBe('Con el pase tenés simulacros y seguís practicando hasta 7 días después de tu examen.')
    expect(AUTODIDACTA.paseExplicado.elDiaDelExamen).toBe('Con el pase tenés simulacros y seguís practicando por 7 días.')
  })

  it('las pantallas no escriben la jerga en un texto visible', () => {
    const archivos = [
      'app/(app)/autodidacta/autodidacta-cliente.tsx',
      'app/(app)/autodidacta/[id]/page.tsx',
      'app/(publica)/preparar/page.tsx',
      'components/alumno/pase-con-codigo.tsx',
      'components/alumno/cambiar-fecha-del-examen.tsx',
    ]
    for (const archivo of archivos) {
      const lineas = readFileSync(archivo, 'utf8').split('\n')
      for (const linea of lineas) {
        // Sólo lo que llega a la pantalla: texto entre etiquetas o en comillas de JSX, no rutas ni nombres de código.
        const visibles = [...linea.matchAll(/>([^<>{}]+)</g)].map((m) => m[1]).concat([...linea.matchAll(/\b(?:aria-label|title|placeholder)="([^"]+)"/g)].map((m) => m[1]))
        for (const v of visibles) expect(v, `${archivo}: ${linea.trim()}`).not.toMatch(JERGA)
      }
    }
  })
})
