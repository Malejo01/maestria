import { INGRESO } from '@/lib/textos'

/**
 * AQ4 · Auth.js vuelve a `/sign-in?error=<código>` cuando algo falla. Esto
 * traduce el código a un texto claro, o `undefined` si no hay error.
 * No distingue casos que no hay que distinguir de cara a la persona.
 */
export function textoDeErrorDeIngreso(codigo: string | null | undefined, conEmail = true): string | undefined {
  if (!codigo) return undefined
  switch (codigo) {
    case 'OAuthAccountNotLinked':
      return INGRESO.errores.cuentaDistinta
    case 'AccessDenied':
      return conEmail ? INGRESO.errores.sinPermiso : INGRESO.errores.sinPermisoSinEmail
    case 'Configuration':
      return INGRESO.errores.configuracion
    case 'Verification':
      return INGRESO.errores.enlaceVencido
    default:
      return INGRESO.errores.generico
  }
}
