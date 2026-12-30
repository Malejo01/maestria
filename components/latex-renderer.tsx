'use client'

import 'katex/dist/katex.min.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { comaDecimal } from '@/lib/numeros'
import { OPCIONES_KATEX } from '@/lib/katex-opciones'
import { FORMULA_ANCHA } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * O18: KaTeX (~75 KB gzip de JS) se carga recién cuando hay una fórmula que
 * dibujar, no con la página: /aulas, el panel y casi todo el cuestionario no
 * lo necesitan hasta que aparece un `$…$`. Se carga una sola vez y queda en
 * memoria para el resto de la sesión. (El CSS sí va con la página: es chico y
 * las fuentes de KaTeX se piden sólo cuando se usan.)
 */
type Katex = typeof import('katex').default
let katexCargado: Katex | null = null
let katexCargando: Promise<Katex> | null = null
// LS78b: quien se quedó sin KaTeX se entera si otra instancia lo consigue después.
const alCargarKatex = new Set<(k: Katex) => void>()
// LS78b: con la red caída, N fórmulas no hacen N pedidos fallidos: tras un fallo no se reintenta durante unos segundos.
const ENFRIAMIENTO_MS = 5_000
let falloEn = 0
let ultimoError: unknown = null
function cargarKatex(): Promise<Katex> {
  if (!katexCargando && falloEn && Date.now() - falloEn < ENFRIAMIENTO_MS) return Promise.reject(ultimoError)
  katexCargando ??= import('katex').then(
    (m) => {
      katexCargado = m.default
      falloEn = 0
      alCargarKatex.forEach((avisar) => avisar(m.default))
      return m.default
    },
    (error) => {
      // LS78: un intento fallido no se guarda: pasado el enfriamiento, la próxima fórmula que se monte vuelve a pedir KaTeX.
      katexCargando = null
      falloEn = Date.now()
      ultimoError = error
      throw error
    },
  )
  return katexCargando
}

/** Los anchos vienen redondeados: hasta esta diferencia, la fórmula entra. */
const TOLERANCIA = 2
/** Adentro de un control no se mete otro: ahí la fórmula se desliza con el dedo, sin foco propio. Ni en lo que el lector no ve. */
const CONTROLES = 'button, a, label, summary, [role=button], [role=radio], [role=checkbox], [role=option], [aria-hidden=true]'

/** Los de CONTROLES que pueden recibir el foco (sin lo oculto al lector). */
const ENFOCABLES = 'button, a, summary, [role=button], [role=radio], [role=checkbox], [role=option]'

/**
 * EQD3.2 · Una fórmula. Si entra, es el `<span>` de siempre. Si no entra, se difumina el borde que falta ver, se dice
 * que se puede deslizar y toma foco para deslizarla con las flechas. Se mide antes de pintar (sin parpadeo) y de nuevo
 * cuando cambia de tamaño (la pantalla gira, la tipografía llega después).
 */
function Formula({ html, className }: { html: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [estado, setEstado] = useState<'entra' | 'falta-ver' | 'al-final'>('entra')
  const [enControl, setEnControl] = useState(false)
  // El mismo objeto mientras no cambie la fórmula: volver a escribirla la devolvería al principio.
  const contenido = useMemo(() => ({ __html: html }), [html])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const medir = () => {
      const sobra = el.scrollWidth - el.clientWidth
      setEstado(sobra <= TOLERANCIA ? 'entra' : el.scrollLeft >= sobra - TOLERANCIA ? 'al-final' : 'falta-ver')
    }
    medir()
    setEnControl(el.parentElement?.closest(CONTROLES) != null)
    el.addEventListener('scroll', medir, { passive: true })
    let vigente = true
    void document.fonts?.ready.then(() => {
      if (vigente) medir()
    })
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    observador?.observe(el)
    return () => {
      vigente = false
      el.removeEventListener('scroll', medir)
      observador?.disconnect()
    }
  }, [contenido])
  const desborda = estado !== 'entra'
  const conFoco = desborda && !enControl
  return (
    <>
      <span
        ref={ref}
        className={cn(
          className,
          estado === 'falta-ver' && '[-webkit-mask-image:var(--difuminado-derecha)] [mask-image:var(--difuminado-derecha)] print:[-webkit-mask-image:none] print:[mask-image:none] forced-colors:[-webkit-mask-image:none] forced-colors:[mask-image:none] focus-visible:[-webkit-mask-image:none] focus-visible:[mask-image:none]',
          // Con mouse común no hay otra forma de deslizarla: la barra se ve mientras no entre.
          desborda && 'pointer-fine:[scrollbar-width:thin] pointer-fine:[-ms-overflow-style:auto] pointer-fine:[&::-webkit-scrollbar]:block',
          conFoco && 'focus-visible:outline-2 focus-visible:outline-foco',
        )}
        // L66: siempre explícito. Los trazos de KaTeX se pasan unos píxeles de alto y Chrome suma solo al Tab a lo que tiene
        // desplazamiento, aunque la fórmula «entre»: dentro de una opción, el foco quedaba detrás de la barra de abajo.
        tabIndex={conFoco ? 0 : -1}
        // Con -1 el clic puede dejarle el foco: dentro de un control, el foco es del control (teclado y atajos).
        onFocus={conFoco ? undefined : (e) => e.currentTarget.parentElement?.closest<HTMLElement>(ENFOCABLES)?.focus({ preventScroll: true })}
        role={conFoco ? 'group' : undefined}
        aria-label={conFoco ? FORMULA_ANCHA.etiqueta : undefined}
        data-formula-deslizable={desborda ? '' : undefined}
        dangerouslySetInnerHTML={contenido}
      />
      {/* Es para quien mira: al lector se le lee la fórmula entera, sin repetirle esto en cada una. */}
      {desborda && (
        <span aria-hidden="true" className="nota block font-normal print:hidden">
          {FORMULA_ANCHA.desliza}
        </span>
      )}
    </>
  )
}

interface LaTeXRendererProps {
  content: string
  className?: string
}

function isLikelyTextNotMath(str: string): boolean {
  // If it contains explicit LaTeX commands (\frac, \sqrt, \sum, \mathbb, etc), it's math
  if (/\\[a-zA-Z]+/.test(str)) {
    return false
  }

  // Count words with 3 or more letters
  const textWords = str.match(/[a-zA-ZáéíóúñÁÉÍÓÚÑ]{3,}/g) || []

  // If there are 3 or more regular text words inside $...$, it's text, not inline math!
  if (textWords.length >= 3) {
    return true
  }

  // If it contains sentence punctuation (¿ ? ¡ !) and no math operators
  if (/[¿?¡!]/.test(str) && !/[=+\-*/<>^]/.test(str)) {
    return true
  }

  return false
}

export function LaTeXRenderer({ content: original, className = '' }: LaTeXRendererProps) {
  const [katex, setKatex] = useState<Katex | null>(katexCargado)
  // LS78: KaTeX no llegó (sin conexión, un chunk perdido): se muestra la fuente de la fórmula como texto y nada queda «ocupado».
  const [sinKatex, setSinKatex] = useState(false)
  // Hay fórmula si queda algún `$` (después de descartar los que no son matemática, abajo).
  const tieneFormula = original.includes('$')
  useEffect(() => {
    if (!tieneFormula || katex) return
    let vigente = true
    void cargarKatex().then(
      (k) => {
        if (vigente) setKatex(() => k)
      },
      () => {
        if (vigente) setSinKatex(true)
      },
    )
    // LS78b: si otra instancia consigue KaTeX más tarde, ésta también lo toma (sin esto quedaba en texto hasta remontarse).
    const avisar = (k: Katex) => {
      if (vigente) setKatex(() => k)
    }
    alCargarKatex.add(avisar)
    return () => {
      vigente = false
      alCargarKatex.delete(avisar)
    }
  }, [tieneFormula, katex])

  const renderedContent = useMemo(() => {
    // K1: coma decimal en todo lo que dibuja este componente (enunciados,
    // opciones, respuestas, fórmulas), también en lo ya generado con punto.
    const content = comaDecimal(original)
    const parts: (string | { type: 'latex'; content: string; display: boolean; fuente?: string })[] = []
    let lastIndex = 0

    // Match both $$...$$ (display) and $...$ (inline)
    const regex = /\$\$([\s\S]*?)\$\$|\$((?:\\[$]|[^$])+?)\$/g
    let match

    while ((match = regex.exec(content)) !== null) {
      const latexContent = match[1] || match[2]
      const isDisplay = match[1] !== undefined

      // Check if it's a false inline match (text falsely wrapped in $)
      if (!isDisplay && isLikelyTextNotMath(latexContent)) {
        if (match.index > lastIndex) {
          parts.push(content.slice(lastIndex, match.index))
        }
        parts.push(match[0].replace(/^\$|\$$/g, '').replace(/\{,\}/g, ','))
        lastIndex = match.index + match[0].length
        continue
      }

      // Add text before the match
      if (match.index > lastIndex) {
        parts.push(content.slice(lastIndex, match.index))
      }

      if (!katex && sinKatex) {
        parts.push(latexContent)
        lastIndex = match.index + match[0].length
        continue
      }

      if (!katex) {
        // Mientras llega KaTeX: el lugar de la fórmula, invisible (sin texto crudo a la vista).
        parts.push({ type: 'latex', content: '', display: isDisplay, fuente: latexContent })
        lastIndex = match.index + match[0].length
        continue
      }

      try {
        // LS304: las opciones salen de un solo lugar (con `trust: false`): esto va a un dangerouslySetInnerHTML.
        const rendered = katex.renderToString(latexContent, { ...OPCIONES_KATEX, displayMode: isDisplay })
        parts.push({ type: 'latex', content: rendered, display: isDisplay })
      } catch {
        parts.push(latexContent)
      }

      lastIndex = match.index + match[0].length
    }

    // Add remaining text
    if (lastIndex < content.length) {
      parts.push(content.slice(lastIndex))
    }

    return parts
  }, [original, katex, sinKatex])

  return (
    <span className={`inline-block max-w-full min-w-0 break-words ${className}`}>
      {renderedContent.map((part, index) => {
        if (typeof part === 'string') {
          return <span key={index} className="break-words">{part}</span>
        }
        // Inline math keeps the horizontal scroll (a long formula can't wrap)
        // but hides the scrollbar chrome: on Windows the classic scrollbar has
        // arrow buttons at both ends, and sub-pixel rounding was enough to make
        // it appear under short fragments like $25$ or $7^2$. Display math is
        // wide on purpose, so there the scrollbar stays visible.
        if (part.fuente !== undefined) {
          return (
            <span key={index} className="inline-block align-middle opacity-0" aria-busy="true">
              {part.fuente}
            </span>
          )
        }
        return (
          <Formula
            key={index}
            className={
              part.display
                ? 'inline-block max-w-full overflow-x-auto align-middle break-words'
                : 'inline-block max-w-full overflow-x-auto align-middle break-words [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
            }
            html={part.content}
          />
        )
      })}
    </span>
  )
}
