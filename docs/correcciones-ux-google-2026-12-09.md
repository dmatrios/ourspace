# Correcciones UX y preparación para Google — 09/12/2026

## Implementado

- Cargas compartidas con skeletons y errores persistentes con Reintentar en Inicio, Movimientos, Reparto, listas, calendario privado, recordatorios, chat y metas.
- Un fallo de refresco conserva la navegación y los últimos datos válidos. No se muestra una lista vacía confirmada tras una carga inicial fallida.
- Lectura paginada con orden estable y conteo exacto; balances de movimientos filtrados por período y ámbito. Las consultas del resumen ignoran respuestas anteriores.
- Menos refrescos completos y reutilización de URLs privadas de wishlist hasta cerca de su vencimiento.
- Edición de movimientos en pantalla separada del historial, con retorno y foco al título.
- Borradores personales y compartidos por cuenta, espacio y tipo, conservados en esta sesión del navegador; caducan a los siete días y se eliminan al guardar.
- Confirmaciones comunes con trampa de foco, Escape y retorno al botón de origen. Errores/advertencias no desaparecen automáticamente. El componente de avisos admite tono explícito; mantiene clasificación de respaldo para llamadas existentes.
- Etiquetas asociadas al control real y botones táctiles de Inicio ampliados.
- Tema guardado aplicado mediante un script propio antes del contenido; contraste del texto sobre acento y avisos de legibilidad para paletas libres.
- Las reglas globales para inputs nativos ya no deforman los segmentos de hora de Mantine. Selector y desplegable usan estilos con tokens a través de la API instalada; altura medida 44px y radio 13px.
- Tablas con acciones ajustables y tarjetas en móvil; se retiró el overflow hidden que recortaba acciones.
- Calendario privado con ancho y altura de días acotados, separado de la nueva agenda de tareas.
- Tareas: Agenda por día con contador por fecha, listado completo ordenado por hora, estado, ámbito y acceso al detalle o a agendar otra tarea. Incluye las tareas terminadas.
- Validaciones de título, fecha, hora y disponibilidad del espacio compartido al crear tarea.
- Google: sincronización de tareas exige datos completos y activación explícita; acceso aislado al cambiar de usuario; reintento de carga de Google y aviso si la ventana de conexión falla. El usuario puede sincronizar de nuevo con el botón y conserva la selección de cuenta de Google.

## Migraciones remotas aplicadas y verificadas

Proyecto vinculado comprobado: OurSpace (xeyhltizynpezuksodrl). No se utilizó el proyecto Rinde que apareció en la ventana de Chrome.

1. 20261209184958_expense_category_management.sql: antes de aplicar, la tabla remota no existía. Aplicada por CLI Management API en transacción.
2. 20261209230553_task_insert_status_permission.sql: concede únicamente INSERT(status) a authenticated sobre tasks. La prueba del payload real falló con 42501 antes del cambio y pasó después. No cambia RLS.

Verificación remota: can_insert_status=true, tasks_rls=true, categories_rls=true, tres políticas de categorías y anonymous_categories_access=false. Advisers de seguridad con nivel error: No issues found. No se han comprobado todas las advertencias del proyecto ni se afirma una auditoría completa de seguridad.

Se aplicaron como SQL mediante db query, sin insertar entradas en supabase_migrations.schema_migrations. Antes de usar db push hay que reconciliar ese historial; no volver a ejecutar CREATE TABLE.

## Evidencias

- Suite completa: 33 pruebas correctas, 0 fallos, con identidades aisladas en PGlite. Incluye las 31 migraciones, ambas cuentas de prueba, creación de tareas con estado y hora, múltiples tareas para un día, categorías compartidas, aislamiento personal, cierre, duplicados, paginación y tema.
- ESLint final correcto sin advertencias.
- Compilación final y TypeScript correctos: rutas /, /_not-found, /manifest.webmanifest, /preview y /preview/ui.
- Preview local /preview/ui: no consulta datos privados ni guarda registros; usa los mismos controles reutilizables y permite comprobar validación, fecha/hora, tablas, confirmaciones, agenda y apariencia.
- A 360, 768 y 1440px, documento y tablas quedaron dentro de sus contenedores en esa vista. Selección de hora 18:25 y formulario válido comprobados.
- Cancelar la confirmación devolvió el foco a Quitar. Seleccionar un día cambió el encabezado del detalle.
- No se detectaron errores de consola en el recorrido local registrado. Las recargas de desarrollo tuvieron esperas de hidratación; no se atribuyen a rendimiento de producción.

## Pendiente real antes de cerrar Google

El usuario autorizó usar sus cuentas actuales. Chrome no expone una conexión de navegador controlable; el control nativo tampoco consiguió activar la ventana. No se afirma que se haya guardado una tarea o categoría con esas sesiones reales.

Falta recorrer ambas cuentas con una sesión disponible, probar reconexión real, OCR con capturas reales y avisos en teléfonos. Después: confirmar el ID público OAuth, habilitar Calendar en Google Cloud, autorizar ambas cuentas y probar crear/editar/cancelar un evento vinculado y su aviso. No se conectó Google en este pase ni se publicaron tareas ficticias en las cuentas reales.
