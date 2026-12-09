# Auditoría UX y funcional de OurSpace — 09/12/2026

## Alcance y conclusión

Auditoría del checkout `C:/Users/Daniel/Desktop/ourspace`, rama `codex/ourspace-shift-calendar`, y del preview público `https://ourspace-amber.vercel.app/preview`. Se interpreta provisionalmente «ambos» como Personal y Pareja; está pendiente la aclaración del usuario. Rinde no forma parte de esta validación.

La base técnica revisada pasa compilación y controles estáticos. La experiencia todavía no puede considerarse completamente validada: hay problemas identificados por código y flujos que necesitan dos cuentas reales. No se conectó Google, no se ejecutaron migraciones remotas, no se desplegó y no se insertaron movimientos de prueba en producción.

El checkout contiene cambios locales anteriores de categorías (`app/expenses.tsx`, `app/globals.css` y migración `20261209184958_expense_category_management.sql`). La revisión de esos cambios no demuestra que estén publicados ni que su migración esté aplicada remotamente. El pase anterior de categorías en Rinde es otro trabajo y no debe confundirse con OurSpace.

## Evidencia ejecutada

- `node --test`: **22 pruebas pasaron**, 0 fallos; PostgreSQL temporal con identidades de prueba. La suite carga migraciones hasta `20261130000500_task_time_history.sql`, por lo que su cobertura no representa por sí sola el estado reciente completo.
- `tsc --noEmit`: correcto.
- `eslint .`: correcto.
- `next build --webpack`: correcto; rutas `/`, `/_not-found`, `/manifest.webmanifest`, `/preview`.
- Comprobación adicional aislada en PGlite: **10 verificaciones correctas**, incluidas las **30 migraciones** locales aplicadas en orden. No se usaron credenciales remotas.
- Preview público: Inicio, Movimientos, Pareja y Más recorridos a **360×800**, **390×844** y **1440×900**. La medición de ancho se hizo a 360 y 1440; no apareció desborde horizontal de documento. La barra inferior quedó dentro del viewport. No se detectaron errores o advertencias de consola en ese recorrido.
- El recurso `/cabin-pixel.png` terminó de cargar con ancho natural 240; el espacio vacío observado al principio no permite afirmar un recurso roto. Conviene mostrar su placeholder de carga.
- Los formularios del preview abren un aviso para entrar a la cuenta; **no son pruebas de guardado, permisos o edición reales**.

### Verificaciones adicionales recientes

1. Las 30 migraciones se aplican en una base temporal limpia.
2. Agendar un turno no crea una jornada real.
3. La otra cuenta no puede leer los turnos personales.
4. Iniciar dos veces el mismo turno devuelve la misma jornada y conserva una sola fila.
5. La marca de inicio real es distinta de la hora prevista de un turno histórico.
6. Confirmar de nuevo un importe actualiza el cierre y conserva dos entradas de historial, sin crear otro cierre diario.
7. La otra cuenta no puede leer las confirmaciones.
8. La otra cuenta no puede leer categorías personales.
9. Archivar una categoría conserva el movimiento anterior y rechaza movimientos nuevos con esa categoría.
10. La misma huella de importación de balance no se puede guardar dos veces.

Estas comprobaciones son secuenciales: no demuestran resistencia bajo concurrencia real. Tampoco validan OCR visual, notificaciones del teléfono o OAuth.

## Hallazgos priorizados

### Alta — H1. Un error de lectura puede parecer ausencia de movimientos

`app/expenses.tsx`: el catch de la carga inicial marca `loaded=true`, muestra un toast y mantiene `expenses=[]`; después se renderiza «No hay movimientos». `app/courier-finance.tsx` utiliza un patrón similar. El aviso desaparece, mientras queda un vacío que parece legítimo.

Acción: distinguir carga, datos, vacío y error; conservar el último resultado válido, mostrar error persistente y botón «Reintentar». No presentar un balance inicial de cero como confirmado si falló la lectura.

### Alta — H2. Las consultas de finanzas personales no paginan

`app/expenses.tsx` consulta todos los movimientos sin rangos. `app/lavender-home.tsx` consulta el mes completo sin paginación y `app/space-app.tsx` carga todas las tareas. Si la respuesta alcanza el límite configurado del API, el cliente no detecta que falta información: puede calcular balances parciales. El módulo courier ya usa `allRows` en varios sitios.

Acción: consultar por ámbito y período, paginar con orden estable y comprobar totales completos. Probar volúmenes superiores al límite configurado. El riesgo se identifica en código; no se ha reproducido con el historial real.

### Alta — H3. Una parte del trabajo de categorías sigue local

La pantalla nueva existe en los cambios locales de OurSpace y depende de la migración nueva. La revisión del preview no la ejecuta. La implementación anterior realizada en Rinde no resuelve el despliegue de OurSpace.

Acción: validar la migración en el proyecto correcto, probar crear/renombrar/archivar/restaurar en Personal y Pareja y publicar juntos interfaz y soporte de datos. Su aplicación remota no quedó confirmada en esta auditoría.

### Media — H4. Cargas visuales todavía inconsistentes

`app/space-app.tsx:30-36` usa mensajes simples «Cargando…» para módulos dinámicos; chat, calendario privado, listas y recordatorios también tienen cargas de texto. Movimientos sí tiene skeletons. El balance usa puntos y guiones; Reparto dice «no disponible» durante una carga normal.

Acción: skeletons por estructura, altura reservada y texto accesible; separar «Cargando», «Sin registros» y «No disponible». Mantener contenido previo durante refrescos en segundo plano.

### Media — H5. Un fallo global oculta pantallas que ya estaban cargadas

En `app/space-app.tsx`, `readError` sustituye gran parte del contenido y hace desaparecer el dock. Un refresco fallido puede retirar navegación y datos previamente visibles. Hay reintento periódico, pero no un control claro para el usuario.

Acción: conservar navegación y último estado válido; aviso persistente de datos sin actualizar y reintento manual.

### Media — H6. Objetivos táctiles pequeños

En Inicio del preview a 360 px se midieron checks de tareas de **26×26** y accesos «Ver todos/Ver todas» de aproximadamente **32 px de alto**; las flechas del mes rondan 43 px.

Acción: ampliar el área pulsable a 44×44 sin obligar a aumentar el dibujo, y revisar separación y foco visible.

### Media — H7. El formulario de edición queda después del historial

`app/expenses.tsx` renderiza la sección de edición después de la lista completa, sin navegación ni enfoque explícito. Un historial largo puede dejar el formulario lejos del botón pulsado.

Acción: detalle/edición como pantalla propia, o editor inmediatamente junto a la fila; llevar el foco al título o primer campo y conservar retorno/filtros.

### Media — H8. Resumen mensual vulnerable a respuestas fuera de orden

`app/lavender-home.tsx` cambia mes y lanza consultas sin cancelación ni identificador de generación. Cambiar rápidamente entre meses puede permitir que una respuesta anterior actualice el mes que ya no corresponde. El padre sí usa un contador para otra carga.

Acción: invalidar resultados antiguos y manejar rechazos inesperados para no dejar la carga indefinida. Hallazgo de código; no reproducido con red ralentizada.

### Media — H9. Diálogo rápido sin gestión explícita de foco

El selector rápido de ámbito usa `role=dialog` y `aria-modal=true` en `app/space-app.tsx`, pero no se ve trampa de foco, foco inicial, cierre por Escape ni retorno al botón que lo abrió.

Acción: usar una primitiva de modal accesible con esas interacciones; comprobar teclado y lector de pantalla. No basta con añadir los atributos ARIA.

### Media — H10. Avisos dependen del texto para decidir su estado

`app/app-toast.tsx` clasifica errores mediante una expresión regular; validaciones como «Escribe un importe…» quedan como información. Todos los avisos desaparecen a los cinco segundos.

Acción: tono explícito `success/error/info/warning`; validación junto al campo y errores persistentes cuando impiden guardar. El cierre y la zona viva ya existen y son una buena base.

### Media — H11. Refrescos completos y coste creciente

El padre repite consultas de espacio/tareas/perfil compartido cada cinco segundos; los módulos añaden sus propios refrescos. La pantalla de reparto y finanzas carga historiales completos, y wishlist vuelve a pedir URLs firmadas al refrescar.

Acción: medir peticiones y latencias con historiales reales; refrescar por dominio y cambios, reducir cargas cuando la pestaña no se ve, paginar el historial y conservar URLs hasta su vencimiento. No se midió una latencia real ni Core Web Vitals, por lo que no se puede garantizar que «no hay carga mala».

### Media — H12. Personalización puede parpadear y permitir poco contraste

`app/ui-provider.tsx` aplica el tema guardado después del primer render; puede aparecer Lavanda antes de Rosa/Océano. Ajusta texto sobre acento, pero no valida todas las combinaciones entre fondo, texto, bordes y foco de la paleta libre. Hay colores base antiguos y sobrescrituras posteriores en CSS; encontrarlos no prueba que todos se vean actualmente.

Acción: aplicar tema antes de pintar, comprobar contraste de pares reales y auditar estilos calculados de cada control en los tres temas y paleta libre, incluidos hover/focus/disabled/error.

### Media — H13. Continuidad del formulario incompleta

El formulario nuevo personal/pareja conserva sus campos al entrar a administrar categorías porque permanece montado y oculto; navegar a otra pestaña desmonta el módulo. No hay confirmación ni borrador para esos movimientos personales/compartidos.

Acción: proteger salida con cambios sin guardar o borrador por cuenta y ámbito. No confundirlo con los borradores de Reparto.

### Baja — H14. Lenguaje y confirmaciones no uniformes

Algunos errores visibles mencionan «migración» y las eliminaciones usan `window.confirm`, fuera de la estética elegida. Las palabras calendario privado, agendar y calendario de reparto también necesitan explicación clara de su propósito.

Acción: mensajes de producto con acción de recuperación y confirmaciones consistentes. Mantener explícito el carácter privado del calendario personal.

## Cobertura por módulo

| Flujo | Resultado de esta auditoría | Pendiente real |
|---|---|---|
| Navegación cuatro pestañas | Preview móvil/escritorio recorrido; sin desborde horizontal de documento | Navegación autenticada, historial atrás/adelante y foco con lector |
| Inicio | Compila, preview y código revisados | Red lenta, error parcial, cambios rápidos de mes e historial grande |
| Movimientos Personal/Pareja | Reglas básicas de privacidad y pagador pasan en base temporal | Guardado y edición en ambas sesiones, categorías publicadas, scroll y recuperación |
| Tareas y estados | Reglas de estados y aislamiento pasan en suite | Teclado, foco, fechas y feedback en dos dispositivos |
| Metas, casa y muebles | Permisos, revisiones y desbloqueos pasan en suite | Presencia simultánea, movimiento, gestos y reconexión |
| Chat y Te extraño | Permisos, persistencia y límites pasan en suite | Entrega visual a ambas cuentas y comportamiento con app cerrada |
| Listas/wishlist | Permisos básicos pasan en suite | Foto real, carga fallida, límites y reintentos |
| Calendario privado/recordatorios | Privacidad pasa en suite | Entrada de fechas y avisos del teléfono; no sustituir privado por compartido |
| Jornada real/calendario nativo | Inicio, pausa/reanudar/finalizar de suite y plan/idempotencia adicional pasan | Doble toque concurrente, recarga, medianoche y reloj entre dos dispositivos |
| Cobros, gastos, recargas | Reglas financieras, referencias y permisos asistidos pasan en suite | Formularios reales, arqueo y corrección con sus mensajes |
| Cierre semanal/importación | Reemplazo/historial y huella de balance comprobados | OCR con capturas legibles/ilegibles, importación de Actividad, PDF y cierre del domingo |
| Apariencia | Tokens y código revisados | Contraste, estados y persistencia de cada tema en móvil |
| Auth/cuenta | Reglas de dependencias probadas en temporal | Registro/correo/login/logout/recuperación con sesión real, sin borrar cuentas reales |
| Google Calendar de ambas personas | Código inspeccionado, sin conectar | OAuth individual, revocar/caducar, eventos duplicados, reprogramar/cancelar y aviso del teléfono |

## Orden recomendado antes de Calendar

1. Resolver cargas, errores persistentes, paginación y respuestas fuera de orden (H1/H2/H4/H5/H8/H11).
2. Completar consistencia de formularios, áreas táctiles, foco y feedback (H6/H7/H9/H10/H12/H13/H14).
3. Publicar y validar la gestión de categorías de OurSpace después de comprobar su soporte remoto (H3).
4. Recorrer la matriz con dos cuentas de prueba vinculadas y dispositivos reales. Conservar evidencia de creación, edición, recuperación y aislamiento; no usar datos financieros reales como fixtures.
5. Conectar Google para cada persona y validar solo los eventos de prueba vinculados. Las notificaciones del sistema y la app cerrada deben comprobarse en teléfonos.

## Google: expectativas que deben quedar claras

- La conexión es individual y temporal en memoria; recargar o volver en otra sesión exige reconectar. No se ha validado persistencia OAuth.
- Agendar no inicia ni finaliza el cronómetro real.
- Sin conexión o permiso vigente, el turno debe mantenerse y el aviso quedar pendiente.
- La sincronización de tareas corre desde un componente montado aunque su sección esté oculta; hay que validar el estado visible y la intención del usuario antes de sincronizar en ambas cuentas.
- La tarea compartida puede tener un evento en el calendario personal de cada integrante; la UI debe explicar quién está conectado y qué calendario recibe cada aviso.
- No se prometen avisos de OurSpace con la app cerrada; el aviso de Google requiere Calendar y permisos del teléfono.

## Limitaciones y estado de cierre

El conector no pudo adjuntarse a la pestaña autenticada de Chrome. La navegación sobre la pestaña de SQL Editor fue rechazada para proteger su estado; se mantuvo intacta y se usó una pestaña independiente para el preview. Esta sesión de revisión mostró login al abrir la app real y no contiene ambas cuentas autenticadas.

No hay evidencia suficiente para declarar aprobadas todas las funcionalidades reales, accesibilidad completa, contraste de todas las paletas o rendimiento bajo red lenta. Los hallazgos anteriores son el trabajo pendiente antes de esa aprobación; esta entrega es una auditoría con pruebas, no un despliegue ni una afirmación de validación integral.
