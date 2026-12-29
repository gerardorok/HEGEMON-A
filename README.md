# HEGEMONÍA

Estrategia geopolítica por turnos simultáneos sobre el mapa de América Latina: 25 países, 138 provincias y ningún dado. Fases 1 y 2 completas contra la IA. No hay límite de turnos: la partida acaba cuando alguien gana.

**Para jugar**, descarga [`jugar.html`](jugar.html) y ábrelo con doble clic. Es un solo archivo, sin instalación ni conexión, y funciona en ordenador y móvil.

## Cómo se juega

1. Elige país en el mapa o en la lista y pulsa «Gobernar».
2. En cada turno todos planifican a la vez. Reparte dinero, recursos y capacidad industrial entre inversión, ciencia, tropas y diplomacia.
3. Cada país tiene una virtud, un defecto y una habilidad propia. La virtud crece y el defecto se corrige con cada avance tecnológico; sin capital, se pierden la virtud y sus mejoras.
4. En **Gobierno › Dinero** hay tres negocios distintos cada turno y puedes firmar uno. El mercado de recursos sube con las guerras y el comercio rinde más cuanto mayor es la confianza.
5. En **País** ves el nivel de confianza con cada uno, por qué sube o baja y qué aceptaría. A un aliado puedes pedirle dinero, recursos, tropas o que entre en tu guerra. Cada ayuda es un favor que luego te reclamará.
6. La **clasificación** está siempre a la vista. Quien va primero despierta recelo en todos los que no son sus aliados, y atacarlo cuesta menos reputación.
7. Toca una provincia extranjera vecina para preparar un ataque: verás tu porcentaje de éxito y qué tendría que hacer el rival para arruinarlo. No hay dados: el porcentaje mide si llegan sus refuerzos a tiempo.
8. Antes de atacar verás también si podrás **conservar** lo que tomes. Una provincia recién ocupada es frágil: cuando algo tuyo corre peligro, el mapa, los titulares y una franja junto a «Terminar turno» te lo dicen. Toca «Defender» y elige: traer refuerzos, pedir tropas a un aliado, cubrirte con aviación o flota, movilizar reservistas, resistir a toda costa, replegarte o negociar. Cada opción muestra en cuánto deja la provincia, y todo llega antes del combate.
9. Lo conquistado queda **ocupado**: rinde poco y exige guarnición. Tras dos turnos sin combates puedes **anexionarlo**.
10. Gana quien llegue a 70 puntos de hegemonía y los sostenga dos turnos, o quien controle el 40 % de la riqueza del mapa. Tu **objetivo secreto** vale 15 puntos. A partir del turno 31 la meta baja un punto por turno, así que siempre gana alguien. Cuando alguien llega a 70, una alerta detiene el reloj y explica cómo frenarlo.

Cada turno dura 1 minuto y 30 segundos (se puede cambiar o quitar el límite en las opciones) y termina antes si pulsas «Terminar turno».

Atajos: `1`–`5` pestañas, `T` terminar turno, `espacio` pausa, `R` mapa de relaciones, `+`/`−` zoom, `Esc` quitar selección.

## Desarrollo

| Orden | Qué hace |
|---|---|
| `npm install` | Instala las herramientas de construcción (el juego no usa dependencias) |
| `npm run construir` | Genera `jugar.html` a partir de `index.html` y `src/` |
| `npm test` | Pruebas del motor y de partidas completas |
| `npm run navegador` | Los 8 pasos del control territorial, la defensa de provincias, la alerta de hegemonía, los aliados, los espías y la aviación, y partidas enteras en un navegador real (necesita Playwright) |
| `npm run simular` | Equilibrio entre países y personalidades |
| `npm run dificultad` | Comprueba la escala de dificultad |
| `npm run calibrar` | Comprueba que los porcentajes anunciados, al atacar y al defender, se cumplen |
| `npm run mapa` | Regenera la geometría desde Natural Earth |

Las reglas y las decisiones de diseño están en [`docs/DISENO.md`](docs/DISENO.md). Todas las cifras de balance viven en [`src/datos/balance.js`](src/datos/balance.js).

## Qué falta

- **Fase 3**: sanciones, coaliciones con nombre, mediación, cumbres.
- **Fase 4**: editor de partidas.
- **Fase 5**: multijugador en línea. El motor ya admite varios humanos por partida; falta el servidor.

## Créditos

Geometría: [Natural Earth](https://www.naturalearthdata.com/) (dominio público), agrupada en provincias de juego. División interior de la Guayana Francesa: IGN Admin Express 2018 ([Licence Ouverte](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)), a través de [france-geojson](https://github.com/gregoiredavid/france-geojson). Tipografía: Archivo, de Omnibus-Type (SIL Open Font License 1.1, ver [`src/ui/ARCHIVO-OFL.txt`](src/ui/ARCHIVO-OFL.txt)).
