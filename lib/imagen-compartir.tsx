import { ImageResponse } from 'next/og'
import { tokensDelSistema } from '@/lib/tokens-del-sistema'
import { COMPARTIR } from '@/lib/textos'

/**
 * BF1 · La imagen para compartir (Open Graph y Twitter) de cada ruta pública:
 * 1200 × 630, con los colores de app/tokens.css leídos del archivo (la imagen
 * se dibuja en el servidor y no ve las variables de CSS). Sólo texto: ninguna
 * captura ni dato real.
 */
export const TAMANO_DE_LA_IMAGEN = { width: 1200, height: 630 } as const

export async function imagenParaCompartir({ titular, bajada }: { titular: string; bajada?: string }) {
  const t = await tokensDelSistema('claro')
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 80,
          background: t['superficie-base'],
          color: t.texto,
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', fontSize: 44, fontWeight: 800 }}>
          <span>Maestr</span>
          {/* Satori no ajusta el par «rI» entre dos spans y la marca se leía «Maestr IA». */}
          <span style={{ color: t.accion, marginLeft: -4 }}>IA</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'flex', fontSize: 72, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1 }}>{titular}</div>
          {bajada ? <div style={{ display: 'flex', fontSize: 34, lineHeight: 1.3, color: t['texto-suave'] }}>{bajada}</div> : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 30, color: t['texto-suave'] }}>
          <div style={{ display: 'flex', width: 56, height: 8, borderRadius: 4, background: t.accion }} />
          <span>{COMPARTIR.lema}</span>
        </div>
      </div>
    ),
    TAMANO_DE_LA_IMAGEN,
  )
}
