import { ESCALA_TEXTO, notaSola } from '@/lib/nota'

/**
 * BD3 · Una nota grande con su escala chica al lado: «7,5» y «de 10» más suave.
 * El número no se parte (`whitespace-nowrap`); la escala baja de renglón si no entra.
 * Sin nota, no dibuja nada.
 */
export function NotaConEscala({ nota }: { nota: number | string | null | undefined }) {
  const numero = notaSola(nota)
  if (!numero) return null
  return (
    <>
      <span className="whitespace-nowrap">{numero}</span>
      <span className="nota font-normal text-texto-suave"> {ESCALA_TEXTO}</span>
    </>
  )
}
