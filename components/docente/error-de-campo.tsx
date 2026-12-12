/** LS335 · El error de un campo de formulario, anunciado a lectores de pantalla. Estaba copiado en agregar-alumno y editor-preparacion. */
export function ErrorDeCampo({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null
  return (
    <p id={id} className="nota mt-2 text-flojo" role="alert">
      {texto}
    </p>
  )
}
