'use client'
import dynamic from 'next/dynamic'

/**
 * El diálogo de corregir tipos casi nunca se abre: se baja recién cuando se
 * monta, y quien lo use debe montarlo solo con el diálogo abierto. Un solo
 * lugar para la carga (la usan la revisión del cuestionario y Mis tareas).
 */
export const CorregirTiposDialog = dynamic(() => import('./corregir-tipos-dialog').then((m) => m.CorregirTiposDialog), { ssr: false })
