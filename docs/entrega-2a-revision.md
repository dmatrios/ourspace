# OurSpace · entrega 2A para revisión

Esta pasada cubre el primer grupo de la entrega 2: Movimientos y Más. Las vistas hijas y la nueva casa quedan para entregas posteriores.

## Flujo móvil

1. Inicio → Movimientos → Personal o Pareja: elegir mes, filtrar categoría, ver el balance de ese ámbito y abrir un registro para editarlo. El importe y la persona que pagó o recibió aparecen cuando corresponde.
2. Movimientos → Reparto → Ver jornadas y reportes: abre el módulo de trabajo existente, con sus períodos independientes del mes personal.
3. Más → Apariencia: elegir Lavanda, Océano o Rosa. La selección se guarda en este navegador y afecta la interfaz, no la decoración de Nuestra casa.

El historial personal y el compartido conservan las mismas consultas y políticas de Supabase. Los balances mensuales usan `occurred_on` y no mezclan ámbitos. No se añadieron migraciones ni datos de muestra a cuentas reales. `/preview` sigue siendo visual y usa importes inventados, identificados como ejemplos.

## Verificación

- `npm run typecheck -- --incremental false`: correcto.
- `npm run lint`: correcto.
- `npm test`: 22 pruebas correctas, incluidas las de aislamiento de gastos y trabajo.
- `npm run build`: correcto.
- `/preview?tab=movements`: Personal, Pareja y Reparto cambian de contenido; a 360×640 y 390×844 no hay desbordamiento horizontal.
- Más → Apariencia: el tema se aplica y persiste tras recargar.

## Pendiente

- Revisar visualmente en el teléfono con el despliegue Preview.
- La personalización más amplia, incluida la persistencia entre dispositivos y los controles de otras vistas hijas, se hará en un paso aparte. La preferencia de esta entrega se guarda solo en el navegador.
- No se hizo una prueba manual con una cuenta real; las rutas privadas conservan la autenticación y las políticas existentes.
