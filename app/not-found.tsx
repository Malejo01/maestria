import type { Metadata } from 'next'
import { NoEncontradaPorRol } from '@/components/layout/no-encontrada-por-rol'
import { NO_ENCONTRADA } from '@/lib/textos'

/**
 * BD10 · La 404 de toda la app. El proxy reescribe /admin sin permiso a una ruta inexistente y cae acá.
 * LS458 · Las secciones con marco propio (`(app)`, `admin`) tienen su `not-found.tsx` para conservar la barra.
 */
export const metadata: Metadata = { title: NO_ENCONTRADA.tituloPestana }

export default NoEncontradaPorRol
