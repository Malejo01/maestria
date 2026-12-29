import { UnsafeRawSql } from '@neondatabase/serverless'

/**
 * C444 · La única condición SQL de «esta respuesta sale en “Lo que erró”»: la usan la sección y la ficha, que solo ofrece el link si hay
 * alguna. Quedan afuera las cortas y las largas (tienen su lista), los tipos de Moodle (`answer_payload.tipo`, que la sección no sabe
 * mostrar), las que no tienen consigna y las que la docente marcó «No contar» (EQE5.2). `respuesta` es el alias de `quiz_answers`: una constante del código, nunca un dato.
 */
export function erradaALaVista(respuesta: string): UnsafeRawSql {
  return new UnsafeRawSql(
    `(${respuesta}.is_correct = false AND COALESCE(${respuesta}.question_type, 'multiple_choice') NOT IN ('short_answer', 'essay') ` +
      `AND ${respuesta}.answer_payload ->> 'tipo' IS NULL AND ${respuesta}.question_text ~ '\\S' AND ${respuesta}.answer_payload -> 'noCuenta' IS NULL)`,
  )
}
