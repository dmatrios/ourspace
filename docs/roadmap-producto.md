# Roadmap de producto de Our Space

Esta lista recoge las funciones solicitadas para la app de pareja y el estado actual de cada entrega.

## Fase 1: bienvenida y navegación

- [x] Mostrar el onboarding personal en pasos: nombre preferido, preguntas personales, gustos e ideas de metas.
- [x] Hacer más intuitivo el panel principal: Inicio resume el día y enlaza a pantallas dedicadas.
- [x] Mantener navegación clara en móvil y escritorio: menú hamburguesa con secciones dedicadas. Falta prueba de uso con las dos personas.

## Fase 2: tareas, metas y calendario

- [x] Backlog con prioridad, fecha, requisitos y recursos necesarios para completar cada tarea.
- [x] Vistas de tareas para hoy, mañana y una fecha seleccionada, ordenadas por prioridad.
- [ ] Integración con Google Calendar y recordatorios, con autorización OAuth individual y revocable. Código listo; falta configurar el cliente OAuth en Google Cloud y Vercel.
- [x] Metas compartidas con porcentaje de avance, barra de progreso y reflejo del progreso en la casa. Falta recorrer el flujo con dos cuentas reales.
- [x] Recordatorios personales configurables por día y hora, incluido acceso rápido a Duolingo. Funcionan con la app abierta; falta push en segundo plano.

## Fase 3: presencia y comunicación

- [x] Presencia simultánea de ambos avatares y movimiento en vivo en el mismo espacio.
- [ ] Notificaciones entre integrantes, incluyendo “Te extraño”. El aviso dentro de la app funciona; falta push con la app cerrada.
- [x] Chat en tiempo real dentro de Our Space, con historial y consulta periódica de respaldo. Falta recorrerlo con las dos cuentas reales.
- [x] Gestos temporales en vivo de abrazo, beso y tomarse de la mano. Falta prueba visual con dos dispositivos reales.
- [x] Interacción humorística del chipotle chillón, con animación de encogerse. Falta prueba visual con dos dispositivos reales.

## Fase 4: avatares, casa y recompensas

- [x] Personalizar cabello, forma/estilo del avatar y ropa.
- [x] Desbloquear skins y decoración por tareas, metas compartidas y tiempo de uso. El catálogo aún puede ampliarse.
- [x] Mover y colocar muebles y objetos en la casa compartida.

## Fase 5: herramientas para la vida en pareja

- [x] Calendario interno para seguimiento del ciclo menstrual, privado por persona y opcional.
- [x] Registro de gastos personales y gastos compartidos, con quién pagó cada gasto.
- [x] Lista compartida de antojos de postres y comidas.
- [x] Wishlist con enlaces y fotos en almacenamiento privado.

## Auditoría de Rinde

- [x] Revisar el repositorio Rinde y preparar una matriz de funciones presentes, faltantes y adaptables antes de afirmar que Our Space tiene paridad completa. Ver `docs/rinde-paridad.md`.
- [x] Implementar en código las funciones reutilizables de la iteración 6 de Rinde. Falta una prueba completa con cuentas reales y dispositivos.

## Dependencias de diseño

- Los recordatorios, “Te extraño” y las notificaciones de chat deben usar una base común de preferencias y entrega.
- Google Calendar requiere consentimiento OAuth por cuenta y una opción clara para revocar el acceso.
- Los datos del ciclo menstrual y los gastos personales necesitan permisos separados de los datos compartidos del hogar.
- La casa, los avatares y las recompensas deben consumir el mismo progreso de metas para evitar sistemas de puntos duplicados.
