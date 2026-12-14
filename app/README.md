# PsicoAvance · Licenciatura en Psicología (UBA, plan 1985)

App para celular y escritorio que ayuda a llevar el avance de la carrera, consultar correlatividades, ver horarios y comisiones, simular escenarios y planear la ruta hasta recibirse. Es una PWA: se instala desde el navegador (Android, iPhone, Windows, macOS, Linux), funciona sin conexión y guarda todo en el dispositivo (IndexedDB), con exportar/importar JSON.

## Probar

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # 17 tests: motor de correlatividades, ruta, simulador, horarios, adaptador HTML
npm run build          # PWA lista para subir a cualquier hosting estático (dist/)
npm run build:single   # un solo archivo HTML autocontenido (dist-single/index.html)
```

En la app: **Mis datos → Cargar alumno de ejemplo** carga un estudiante a mitad de carrera y muestra el aviso de actualización de horarios en la solapa Horarios.

## Estructura

```
src/
  data/
    plan-1985.json         materias, ciclos, correlativas (cursar / final), excepciones, prácticas por área, fuentes
    reglas.json            parámetros del régimen: regular vs final, vencimiento, tope de inscripción, aplazos, electivas, idioma, tesis
    horarios-ejemplo*.json horarios de EJEMPLO (no reales), versión 1 y 2, para mostrar el aviso de cambios
  domain/                  lógica pura, sin UI (testeada)
    types.ts               modelo de datos
    motor.ts               correlatividades, disponibilidad, avance, promedio, tope de inscripción
    recomendaciones.ts     qué conviene hacer ahora, priorizado
    simulador.ts           escenarios sobre copias del progreso
    ruta.ts                ruta óptima cuatrimestre a cuatrimestre y cuellos de botella
    cuatrimestres.ts
  horarios/
    tipos.ts               formato de horarios (el mismo que genera scraper.py)
    adaptadores.ts         JSON, CSV y HTML de academica.psi.uba.ar → mismo formato
    conector.ts            descarga desde la URL configurada, charset windows-1252, errores de CORS/red
    cambios.ts             puerto de cambios.py: diferencias entre versiones
    comisiones.ts          vínculo cátedra ↔ materia del plan, clases de una comisión, choques
  storage/db.ts            IndexedDB con respaldo en localStorage/memoria
  state.ts                 estado global, export/import, horarios instalados/pendientes
  ui/                      componentes y las 6 solapas
scraper/                   scraper.py, cambios.py, publicar.py (+ tests en Python)
tests/                     tests de la app (vitest)
```

## Reglas de correlatividad (cómo se interpretan)

Fuentes: imagen del plan 1985, Código UBA Libro XIV Título 3 (tabla de correlativas), guía estudiantil del EDI y preguntas frecuentes de la Facultad. Están citadas en `plan-1985.json`, `reglas.json` y en la app (Mis datos → Fuentes).

- **Cursar**: correlativas con cursada regular vigente. **Rendir final**: finales de las correlativas aprobados. (Confirmado por Tomás.) Se cambia en `reglas.json → correlatividad`.
- **Ciclo General**: todo exige el CBC completo.
- **Ciclo Profesional**: además de sus correlativas, rigen los finales de Procesos Psicológicos Básicos y Psicoanálisis: Freud. El idioma no traba el ciclo.
- **TyT de Exploración y Diagnóstico I y II**: se pueden cursar en simultáneo con Psicopatología; su final exige el final de Psicopatología.
- **Clínica y Psicoterapias I y II** no son correlativas entre sí.
- **Práctica Profesional**: las correlativas dependen del área elegida.
- **Electivas**: 2 del Ciclo General + 3 del Profesional (ingresantes desde 2001; antes, 6). Una de las 3 profesionales puede ser otra Práctica.
- **Idioma**: módulo I pide los finales de PPB y Freud; módulo II pide el I. Aplica a ingresantes desde 1997.
- **Tesis**: ingresantes al CBC desde 2011; requiere todo aprobado.
- **Alertas**: regularidad que vence a los 2 años, tope de 4 materias por cuatrimestre contando finales adeudados (5 con 23 o más aprobadas), 3 inscripciones por materia, aplazos por debajo del 33% (11), 10 años de plazo.
- **Promedio**: sin aplazos = notas finales de materias aprobadas; con aplazos = además cada final desaprobado. El CBC se puede incluir o no.

## Horarios

La URL del servidor se cambia en **Horarios → Fuente**. La app acepta:

- **JSON** del scraper: `{ version, periodo, catedras: [{ id, materia, catedra, clases: [...] }], cambios? }`.
- **CSV** con una fila por clase: `materia, catedra, catedra_id, bloque, grupo, dia, inicio, fin, tipo, profesor, vacantes, obligatorios, aula, observaciones` (coma, punto y coma o tab).
- **HTML** de `Ver154_.php?catedra=N` o `Ope154_.php`.

El navegador no puede leer academica.psi.uba.ar directamente (no permite CORS y su robots.txt pide no rastrear `/Psi/`). Lo recomendado:

1. Correr `scraper/scraper.py` con baja frecuencia en una máquina con acceso al sitio.
2. `python scraper/publicar.py horarios_AAAA-C.json publicado/horarios.json` (sube la versión solo si cambió algo que importa).
3. Subir `publicado/horarios.json` a un hosting con CORS (GitHub Pages, Netlify, etc.) y poner esa URL en la app.

La app guarda localmente la versión instalada y la muestra siempre, aunque no haya conexión. Si encuentra una versión nueva que cambia algo de lo que sigue el estudiante (materias que cursa o le interesan, cátedras que sigue o en las que eligió comisión), muestra el aviso **Hay una actualización de horarios** con **Instalar / Ahora no**. Si no le afecta, instala en silencio.

## Pendiente / siguientes pasos

- Cargar la carga horaria por materia (no figura en las fuentes revisadas; el campo existe).
- Hosting de `horarios.json` y la tarea programada del scraper.
- Si se quiere publicar en tiendas: empaquetar con Capacitor (Android/iOS) o Tauri (escritorio).
- App no oficial: conviene validar las reglas con la Facultad (sistemaacademico@psi.uba.ar).

## Calendario (solapa Agenda)

- `src/agenda/agenda.ts`: eventos (parcial, final, entrega de TP, otro), semáforo de días que faltan (rojo ≤ 3, amarillo ≤ 7, verde > 7), fusión por id + `actualizado`, y código para compartir.
- Agenda propia y agendas compartidas (grupos). Hoy se comparten sin servidor: el botón Compartir arma un mensaje con link `#unirse=…` y un código `PSICOAGENDA:…`; al abrirlo o pegarlo se suman o actualizan los eventos del grupo. Los borrados en grupos viajan como marca `borrado`.
- Avisos: punto rojo en la solapa con los eventos a 3 días o menos, bloque “Se viene esta semana” en Mi Avance y, si el alumno lo activa, una notificación del sistema por día al abrir la app.
- Pendiente opcional: sincronización en vivo (por ejemplo Supabase) reutilizando los mismos ids de grupo y eventos.
- Sincronización en vivo: `supabase/agenda.sql` (tabla sin acceso directo + funciones `agenda_guardar` / `agenda_traer`; el id del grupo es la llave). URL y clave pública en `src/agenda/servidor.ts`. La app sube lo pendiente y trae novedades al abrir, al volver a la app y cada minuto; sin conexión queda pendiente. Probado con un Supabase falso (`tests/sync.test.ts`) y el SQL contra Postgres 16.
