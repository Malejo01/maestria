'use client'

import { Fragment } from 'react'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { partirFormulas } from '@/lib/partir-formulas'

/** EQD5.2 · Lo que escribió una persona: solo las fórmulas se dibujan; el resto queda tal cual (texto de React, sin HTML). */
export function TextoConFormulas({ texto }: { texto: string }) {
  return (
    <>
      {partirFormulas(texto).map((p, i) => (p.formula ? <LaTeXRenderer key={i} content={p.texto} /> : <Fragment key={i}>{p.texto}</Fragment>))}
    </>
  )
}
