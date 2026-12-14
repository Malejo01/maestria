# BM1 · Recorrido docente con IA real — Mónica (390 px) y Laura (1280 px) · 10/12

Dev server de staging en local, todos los usos en Claude Haiku. Los tiempos son de **dev**: una pantalla tarda 5–18 s la primera vez, porque Turbopack compila al entrar.

- **Mónica:** una docente nueva, sin rol, que pasó por el alta real con BJ1.
- **Laura:** la docente demo, con un grupo de 8 alumnos.
- **Alumnos:** dos alumnos respondieron desde otra sesión.
- **Capturas y videos:** en `docs/capturas/bm/`. Los videos no van al repo.

**Gasto:** menos de USD 0,15 (Haiku):
- 4 generaciones;
- 1 diagnóstico de una unidad;
- 1 sugerencia de nota;
- las correcciones de respuesta corta.

**Mails:** ninguno. «Mandar» solo arma el link y el mensaje de WhatsApp.

## Mónica (390, particular)

| Tarea | Clics | Resultado |
|---|---|---|
| Alta: «Soy docente» y «Doy clases particulares» | 2 | Clara |
| Crear la materia | 13 | Hecha, con tres tropiezos (6) |
| Agregar un alumno | 2 | La mejor pantalla del recorrido |
| Generar 5 preguntas y mandar | 9 (38 s de generación) | Hecho |
| Imprimir tarea y diagnóstico | 2 cada uno | Hoja limpia, con la clave aparte |
| Banco: buscar, filtrar y sumar | 1 / 2 / 4 | Sumar solo desde Armar (2) |
| Ficha: «Contarle cómo le fue» y «Compartir informe» | 1 / 2 | El texto es genérico (8); el link se pierde (7) |

## Laura (1280, curso)

| Tarea | Clics | Resultado |
|---|---|---|
| «Hoy» | 0 | Bien, pero no avisa de la respuesta larga por corregir (1) |
| Generar con respuesta corta y con ensayo | 9 / 10 | El ensayo sale mezclado (4) |
| Guardar y mandar al grupo | 4 | Hecho |
| Corregir una respuesta larga | 4 (17 s para sugerir) | Bien armado |
| Revisar una respuesta corta corregida por la IA | — | No la encontró (3) |
| Ficha | 1 (18 s en dev) | Un muro de 7.688 px (10) |

## Importantes (cada uno es un ítem de BM2)

1. **«Hoy» no avisa de respuestas largas por corregir** → BM2a.
2. **El banco promete sumar y editar desde la tarjeta, pero no se puede** → BM2c.
3. **No hay dónde revisar lo que la IA corrigió en respuesta corta** → BM2d (investigar; si no existe, la decisión es de Mauro).
4. **«Respuesta larga» escondida en «Más tipos», con tres nombres, y la generación sale mezclada** → BM2d.
5. **Vocabulario de grupo para una docente particular** («Mandar a mi grupo» con un solo alumno) → BM2b.
6. **El asistente «Crear materia» a 390** (año bajo el pliegue, «Todo el eje», no se ve que sumó) → BM2f.
7. **El link del informe «se ve una sola vez» y se pierde al cerrar** → BM2b.
8. **«Contarle cómo le fue» con texto genérico y sin vista previa** → BM2b.
9. **Todas las tareas se llaman igual** → BM2f.
10. **La ficha del alumno es un muro** → BM2e.

## Menores

- **Banco:**
  - Filtro «Tema» sin acotar y con duplicados (→ BM2c).
  - El título ocupa media pantalla a 390.
- **«Hoy»:**
  - La guía repite su título.
  - «¿Algo no anduvo?» tapa el paso 3 a 390.
- **Armar y generar:**
  - La tarjeta de la tarea tiene una lista de temas de 400 caracteres y 8 botones.
  - En «Armar» hay un borde blanco en el banner a 1280.
  - La lista de formatos queda bajo el pliegue.
- **Esperas y avisos:**
  - El diagnóstico tarda hasta 90 s sin tiempo estimado.
  - «Materia creada» sale fuera de la vista.

## Lo que está bien

- «¿Cómo das clases?» (BJ1).
- Agregar un alumno con un solo campo.
- «Armar diagnóstico» en un clic.
- La impresión.
- La corrección de respuesta larga con criterios editables y nada visible para el alumno hasta confirmar.
- Las cuentas generadas, correctas.

## Datos que quedaron en staging

- La docente `aa4-docente-mxh0rpgw`, con su materia, una alumna, una tarea y un diagnóstico.
- En la docente demo, dos tareas mandadas al grupo, una corrección confirmada y un link de informe.
