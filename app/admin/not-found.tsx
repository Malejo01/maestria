import type { Metadata } from 'next'
import { NoEncontradaPorRol } from '@/components/layout/no-encontrada-por-rol'
import { NO_ENCONTRADA } from '@/lib/textos'

/** LS458 · La 404 de esta sección, adentro de su marco: la barra se conserva (la raíz la dibuja sin ella). */
export const metadata: Metadata = { title: NO_ENCONTRADA.tituloPestana }

export default NoEncontradaPorRol
