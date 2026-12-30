Tanda **EQE7**: la decisión K14 de Mauro, con los textos aprobados (O10). Plan: `docs/tandas/tanda-eqe7-2026-12-29.md`.

## Qué cambia

- **«Tu plan» en Mi cuenta** de la docente: el plan, cuántos alumnos usa y cuándo vence. Sale de lo mismo que el menú del avatar.
- **Pago en revisión:** se dice solo si Mercado Pago ya informó un pago. Mientras tanto no se ofrece pagar de nuevo.

## Después del merge

Nada: sin migraciones ni variables.

## Verificación

- 21.160 tests en verde, 1 en rojo y 14 salteados. El rojo (`components/admin/banco-del-programa.test.tsx`) pasa solo, 85 de 85: falló por la carga de la máquina
- En el navegador contra staging (`eqe7-tu-plan`), a 390 y 1280, con axe en claro y oscuro.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
