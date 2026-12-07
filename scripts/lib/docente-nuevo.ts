/**
 * LS6 · Las opciones de `seed-staging-docente-nuevo.ts`, leídas de los argumentos.
 * Por defecto el docente nace con rol DOCENTE y onboarding hecho; `--sin-rol`
 * lo deja como un registro recién hecho (para recorrer la elección de rol).
 */
export interface OpcionesDocenteNuevo {
  sinRol: boolean
  role: 'DOCENTE' | null
  isOnboarded: boolean
  modalidad: 'particular' | 'curso' | null
  planPago: boolean
  fundador: boolean
}

export function opcionesDelDocenteNuevo(argv: readonly string[]): OpcionesDocenteNuevo {
  const sinRol = argv.includes('--sin-rol')
  const dada = argv.find((a) => a.startsWith('--modalidad='))?.slice('--modalidad='.length)
  if (dada !== undefined && dada !== 'particular' && dada !== 'curso') throw new Error('--modalidad= admite «particular» o «curso».')
  return {
    sinRol,
    role: sinRol ? null : 'DOCENTE',
    isOnboarded: !sinRol,
    modalidad: sinRol ? null : ((dada as 'particular' | 'curso' | undefined) ?? null),
    planPago: argv.includes('--plan-pago'),
    fundador: argv.includes('--fundador'),
  }
}
