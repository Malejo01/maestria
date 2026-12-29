# Tanda L50 · El portal del instituto · 29/12

Sale del recorrido de ux-ui por `/i/<slug>`, sin IA real y con los datos `eqa-ux50-` ya borrados. No hay ningún P1. Las capturas están en el scratchpad de A, en `ux50/`. Cada programador escribe sus tests en su propio archivo.

| # | Qué pasa | P | Qué se hace | Dueño |
|---|---|---|---|---|
| C604 | «¿No sos vos? Empezar de nuevo» borra con un toque la sesión del invitado, sin pedir confirmación, y se pierde lo practicado | P2 | Si tiene materias empezadas, primero un diálogo: «¿Empezar de nuevo?» / «Lo que practicó {nombre} está guardado solo en este navegador y no vas a poder volver a verlo.» El botón principal es «Seguir como {nombre}» y el secundario, «Empezar de nuevo» (`components/portal/portada.tsx:144-193`) | prog-l40b |
| C605 | La coordinación no tiene cómo llegar a su portal | P2 | Una tarjeta «Portal de tu instituto» en `/teacher/institucion`, con la dirección, «Copiar el link» (`compartir-el-portal.tsx`) y «Ver como lo ve un alumno». Si el portal está apagado: «Tu portal todavía no está publicado. Escribinos para activarlo.» | prog-l40c |
| C606 | Una docente o la coordinación que entra al portal no tiene aviso ni forma de volver, y si toca una materia se le crea una de práctica | P3 | Para el rol DOCENTE: «Así lo ven tus alumnos.» con «Volver a mi panel», y tocar una materia no crea una propia | prog-l40b |
| C607 | Portal sin materias: dos textos que se contradicen, y no hay forma de pedir una | P3 | «Este instituto todavía no cargó materias. Mandanos el programa de la tuya y la subimos.» con el botón «Pedí tu materia». En ese estado se oculta la línea de arriba | prog-l40b |
| C608 | Link de un curso sin cuenta: la única salida es «Entrar con Google» | P3 | Un link secundario, «Ver las materias sin sumarte», a `/i/{slug}`, solo con el portal activo | prog-l40b |
| C609 | La portada no dice qué se hace | P3 | «Elegí tu materia y respondé preguntas de su programa, con la explicación de cada una. No hace falta cuenta.» Si va «gratis» y si se nombra el examen queda para Mauro | prog-l40b |
| C610 | `/i/Instituto-Demo`, con mayúsculas, da 404 | P3 | Redirigir a la dirección en minúsculas | prog-l40b |
| C611 | En los 404, la consola avisa de un `<script>` y axe marca «region» en «Saltar al contenido» | P3 | Pasa a B (accesibilidad y deuda técnica), en `para-equipo-b.md` §35 | B |

**Dato de staging:** el Instituto Demo muestra una «Carrera ficticia» con «Programa Prueba CR2 mxx99nsz», que quedó de un e2e. Hay que limpiarla con un script de staging antes de cualquier demo. Lo hace el lead, sin tocar datos `eqb-` ni `eqc-`.
