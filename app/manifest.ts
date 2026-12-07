import type { MetadataRoute } from 'next'
import { COLOR_DE_BARRA_DEL_NAVEGADOR } from '@/lib/tema'
import { MARCA, PWA } from '@/lib/textos'

/**
 * Ronda X · X4 — El manifiesto: MaestrIA se puede instalar. Los colores son
 * los de la barra del navegador (lib/tema.ts, el espejo de los tokens); los
 * íconos se dibujan desde los tokens (app/icono-pwa).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: MARCA.nombre,
    short_name: MARCA.nombre,
    description: PWA.descripcion,
    // Un solo id: Chrome identifica la app por él y no por la ruta de arranque.
    id: '/',
    // La raíz manda a cada quien a su inicio (alumno e invitado a /aulas, docente a /teacher) sin perder la sesión.
    start_url: '/',
    scope: '/',
    display: 'standalone',
    lang: 'es-AR',
    background_color: COLOR_DE_BARRA_DEL_NAVEGADOR.claro,
    theme_color: COLOR_DE_BARRA_DEL_NAVEGADOR.claro,
    icons: [
      { src: '/icono-pwa/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icono-pwa/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icono-pwa/maskable-512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
