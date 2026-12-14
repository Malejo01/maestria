import { act, fireEvent, screen } from '@testing-library/react'

/** LS466 · Un clic en un link de la app y, como el aviso decide en la fase siguiente (setTimeout 0), se espera ese turno. */
export async function salirPorElLink(texto = 'Ir a Hoy'): Promise<boolean> {
  let seguido = true
  await act(async () => {
    seguido = fireEvent.click(screen.getByText(texto))
    await new Promise((resolver) => setTimeout(resolver, 0))
  })
  return seguido
}
