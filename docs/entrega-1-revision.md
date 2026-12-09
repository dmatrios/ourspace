# OurSpace · entrega 1 para revisión

Esta entrega añade las pestañas Inicio, Movimientos, Pareja y Más. Inicio usa el diseño Lavanda con balance personal por mes, dos movimientos personales recientes, neto operativo de Reparto por semana y tareas pendientes de hoy. Pareja muestra una vista previa ligera de la casa actual y accesos directos a los módulos compartidos. La escena 3D sigue intacta.

## Mapa de las 17 vistas existentes

| Vista antigua (`?view=`) | Acceso desde la navegación nueva |
| --- | --- |
| `overview` | Inicio |
| `expenses` | Movimientos → Personal o Pareja; el enlace antiguo conserva el gestor completo |
| `courier` | Inicio → Reparto; Movimientos → Reparto |
| `home` | Pareja → Entrar a la casa |
| `avatar` | Pareja → Entrar a la casa → Mi avatar |
| `decor` | Pareja → Entrar a la casa → Decoración |
| `story` | Pareja → Su historia |
| `goals` | Pareja → Metas |
| `lists` | Pareja → Listas → Antojos |
| `wishes` | Pareja → Listas → Wishlist |
| `chat` | Pareja → Chat |
| `tasks` | Más → Mis tareas; Pareja → Tareas filtra compartidas; enlace antiguo muestra todas |
| `taskNew` | Más → Agendar; también desde Tareas |
| `calendar` | Más → Google Calendar |
| `reminders` | Más → Recordatorios |
| `cycle` | Más → Mi calendario privado |
| `account` | Más → Mi cuenta |

Los enlaces con `?view=` siguen funcionando y el navegador conserva Atrás y recarga. Personal y Pareja se filtran por `space_id`; Reparto mantiene sus tablas, permisos y reportes. No se modificaron migraciones, políticas ni autenticación.

## Preview móvil

- [Inicio a 390 px](preview-inicio-390.png)
- [Inicio a 360 px y 640 px de alto](preview-inicio-360.png)
- [Pareja a 390 px](preview-pareja-390.png)
- [Pareja, parte inferior](preview-pareja-inferior-390.png)

`/preview` contiene importes y tareas de ejemplo claramente marcados; nunca consulta una cuenta real. Los módulos detrás de los accesos funcionan al iniciar sesión. El arte de la casita del hub es una vista previa del recurso existente; la nueva casa pixel art corresponde a otra entrega.

## Comprobaciones

- `npm run typecheck -- --incremental false`: correcto.
- `npm run lint`: correcto.
- `npm test`: 22 pruebas correctas, incluidas políticas de tareas, gastos, Reparto y pareja.
- `npm run build`: correcto.
- Emulación móvil real a 360×640 y 390×844: `scrollWidth` igual al ancho de pantalla; las cuatro pestañas abren su destino.

Pendiente de revisar contigo: aspecto visual y flujo en tu teléfono; la ampliación del estilo Lavanda al resto de los módulos, la casa nueva y el calendario vendrán en entregas posteriores.
