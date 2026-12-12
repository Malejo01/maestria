'use client'

import { useEffect } from 'react'
import { conectarFocoTrasQuitar } from '@/lib/foco-tras-quitar'

/** LS468 · Sin interfaz: cuando se va el control que tenía el foco, el foco no cae en `<body>`. Ver `lib/foco-tras-quitar.ts`. Se monta una vez. */
export function FocoTrasQuitar() {
  useEffect(() => conectarFocoTrasQuitar(document), [])
  return null
}
