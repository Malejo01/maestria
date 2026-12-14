import { Fragment } from 'react'
import { LaTeXRenderer } from './latex-renderer'
import { Desplazable } from '@/components/sistema/desplazable'
import { REGIONES } from '@/lib/textos'
import { comaDecimal } from '@/lib/numeros'
import {
  parsearMarkdown,
  type Bloque,
  type BloqueLista,
  type NodoEnLinea,
} from '@/lib/markdown-explicacion'

interface ExplicacionMarkdownProps {
  content: string
  /**
   * `compacto` es para las tarjetas chicas (resultados, Mi progreso), donde la
   * explicación es una nota al pie de la pregunta y no el centro de la pantalla.
   */
  tamano?: 'normal' | 'compacto'
  /**
   * Nivel del encabezado más alto que sale de acá: 3 por defecto (vive bajo el título de una pantalla que ya tiene su h2). En una
   * página donde el texto cuelga directo del h1 (la guía, las novedades) va 2, para no saltear un nivel.
   */
  nivelBase?: 2 | 3
  className?: string
}

/**
 * Las explicaciones que escribe la IA llegan en Markdown con fórmulas. Esto
 * las muestra formateadas; antes se imprimían con `whitespace-pre-wrap` y el
 * alumno leía los `##` y los `**` tal cual. El parseo está en
 * `lib/markdown-explicacion.ts`; las fórmulas las sigue dibujando
 * `LaTeXRenderer`, con sus mismas reglas.
 *
 * LS500 · Sin `'use client'`: es puro (sin estado ni efectos), así que en las páginas de servidor (la ayuda, las novedades) se dibuja
 * en el servidor y su código no viaja al navegador; dentro de un componente de cliente (el cuestionario) se comporta igual que antes.
 *
 * Tipografía: los encabezados van en la familia de Títulos (`--font-display`)
 * y el resto en la de Texto. El encabezado más alto que sale de acá es un
 * `<h3>`: estas explicaciones siempre viven debajo de un título de la pantalla.
 */
export function ExplicacionMarkdown({ content, tamano = 'normal', nivelBase = 3, className = '' }: ExplicacionMarkdownProps) {
  const bloques = parsearMarkdown(content)
  const compacto = tamano === 'compacto'

  return (
    <div
      className={`min-w-0 break-words font-[family-name:var(--font-texto)] text-texto ${
        compacto ? 'space-y-2 nota' : 'space-y-3 cuerpo-s leading-[1.5]'
      } ${className}`}
    >
      {bloques.map((bloque, i) => (
        <BloqueMarkdown key={i} bloque={bloque} compacto={compacto} primero={i === 0} nivelBase={nivelBase} />
      ))}
    </div>
  )
}

function EnLinea({ nodos }: { nodos: NodoEnLinea[] }) {
  return (
    <>
      {nodos.map((nodo, i) => {
        switch (nodo.tipo) {
          case 'texto':
            return <Fragment key={i}>{comaDecimal(nodo.texto)}</Fragment>
          case 'formula':
            return <LaTeXRenderer key={i} content={nodo.crudo} />
          case 'codigo':
            return (
              <code
                key={i}
                className="rounded-[var(--radio-sm)] border border-borde bg-superficie-base px-1 py-0.5 font-mono text-[0.92em]"
              >
                {nodo.texto}
              </code>
            )
          case 'negrita':
            return (
              <strong key={i} className="font-bold">
                <EnLinea nodos={nodo.hijos} />
              </strong>
            )
          case 'cursiva':
            return (
              <em key={i}>
                <EnLinea nodos={nodo.hijos} />
              </em>
            )
        }
      })}
    </>
  )
}

function Lista({ lista }: { lista: BloqueLista }) {
  const items = lista.items.map((item, i) => (
    <li key={i} className="pl-1">
      <span className="whitespace-pre-line">
        <EnLinea nodos={item.contenido} />
      </span>
      {item.sublistas.map((sublista, j) => (
        <div key={j} className="mt-1.5">
          <Lista lista={sublista} />
        </div>
      ))}
    </li>
  ))
  return lista.ordenada ? (
    <ol start={lista.inicio} className="list-decimal space-y-1.5 pl-5 marker:font-bold marker:text-texto-suave">
      {items}
    </ol>
  ) : (
    <ul className="list-disc space-y-1.5 pl-5 marker:text-texto-suave">{items}</ul>
  )
}

function BloqueMarkdown({ bloque, compacto, primero, nivelBase }: { bloque: Bloque; compacto: boolean; primero: boolean; nivelBase: 2 | 3 }) {
  switch (bloque.tipo) {
    case 'encabezado': {
      const titulo = 'font-[family-name:var(--font-display)] font-extrabold tracking-[-0.02em] text-texto'
      // Aire arriba para separar secciones, salvo en lo primero del texto.
      const aire = primero ? '' : compacto ? 'pt-1' : 'pt-2'
      if (bloque.nivel <= 2) {
        const clases = `${titulo} ${aire} ${compacto ? 'cuerpo-s leading-[1.357]' : 'cuerpo leading-[1.4]'}`
        return nivelBase === 2 ? (
          <h2 className={clases}>
            <EnLinea nodos={bloque.contenido} />
          </h2>
        ) : (
          <h3 className={clases}>
            <EnLinea nodos={bloque.contenido} />
          </h3>
        )
      }
      const clases = `${titulo} ${aire} ${compacto ? 'nota' : 'cuerpo-s leading-[1.357]'}`
      return nivelBase === 2 ? (
        <h3 className={clases}>
          <EnLinea nodos={bloque.contenido} />
        </h3>
      ) : (
        <h4 className={clases}>
          <EnLinea nodos={bloque.contenido} />
        </h4>
      )
    }
    case 'parrafo':
      return (
        <p className="whitespace-pre-line">
          <EnLinea nodos={bloque.contenido} />
        </p>
      )
    case 'lista':
      return <Lista lista={bloque} />
    case 'codigo':
      return (
        <Desplazable etiqueta={REGIONES.codigoDeLaExplicacion}>
          <pre className="rounded-[var(--radio-md)] border border-borde bg-superficie-base p-3 font-mono text-[0.92em] leading-[1.5]">
            <code>{bloque.texto}</code>
          </pre>
        </Desplazable>
      )
    case 'formula':
      return (
        <Desplazable etiqueta={REGIONES.formulaDeLaExplicacion} className="text-center">
          <LaTeXRenderer content={bloque.crudo} />
        </Desplazable>
      )
    case 'cita':
      return (
        <blockquote className="whitespace-pre-line border-l-2 border-borde pl-3 text-texto-suave">
          <EnLinea nodos={bloque.contenido} />
        </blockquote>
      )
    case 'separador':
      return <hr className="border-borde" />
  }
}
