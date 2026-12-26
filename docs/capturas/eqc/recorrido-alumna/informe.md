# EQC1.0-A · Recorrido de una alumna con cuenta (390x844 y 1280x800)

Staging en http://localhost:3400, 26/12. Datos ficticios `eqc-a-`. IA simulada.

## Hallazgos (en curso; se completa al avanzar)

### Entrada (bloque 7)

- (en curso) Recargar en la pantalla 2 de 3 vuelve a «¿Cómo entrás?» (captura 04-tras-recargar-paso2-390). `components/entrada/bienvenida.tsx` solo anota en la URL el paso del docente.
- (en curso) Código bien formado pero inexistente: se guarda el rol y se termina la bienvenida antes de validar (captura 06). `bienvenida.tsx` `entrarConCodigo`.
- (en curso) Con código real, «Entrar al grupo» no la suma: pide confirmar otra vez en /aula/<código> (capturas 09 y 10).
- (en curso) Atrás del navegador desde /aula muestra otra vez «¿Cómo entrás?» con la cuenta ya dada de alta (07, 08).
