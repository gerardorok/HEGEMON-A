/* Árbol tecnológico: ocho ramas. En cada una hay un avance de base y dos especializaciones que se excluyen.
   area = área de inversión que exige (nivel 1 para la base, 2 para especializarse). El dinero se escala al tamaño del país. */
export const BRANCHES = {
  eco: { name: 'Economía', area: 'eco' }, ind: { name: 'Industria', area: 'inf' }, tie: { name: 'Ejército terrestre', area: 'mil' }, air: { name: 'Fuerza aérea', area: 'mil' },
  mar: { name: 'Armada', area: 'mil' }, int: { name: 'Inteligencia', area: 'int' }, inf: { name: 'Infraestructura', area: 'inf' }, dip: { name: 'Diplomacia', area: 'dip' }
};
const T = (id, branch, name, mods, joke) => ({ id, branch, name, mods, joke, base: branch + '0', level: id.endsWith('0') ? 1 : 2, cost: id.endsWith('0') ? 13 : 22, time: id.endsWith('0') ? 3 : 4 });
export const TECH_LIST = [
  T('eco0', 'eco', 'Banca digital', { income: 0.06 }, 'La fila ahora es virtual, pero sigue siendo fila.'),
  T('ecoA', 'eco', 'Zona franca', { trade: 0.35, slots: 1 }, 'Un país dentro del país, sin impuestos y con aire acondicionado.'),
  T('ecoB', 'eco', 'Marca país', { income: 0.1 }, 'Un logotipo, un eslogan y tres consultoras.'),
  T('ind0', 'ind', 'Cadena de montaje', { capacity: 0.15 }, 'Funciona hasta que alguien pregunta dónde va este tornillo.'),
  T('indA', 'ind', 'Refinerías', { resources: 0.3, sell: 0.2 }, 'Por fin se exporta algo que no viene en saco.'),
  T('indB', 'ind', 'Producción en serie', { recruit: -0.2, hardware: -0.25 }, 'Uniformes en talla única: casi le queda a alguien.'),
  T('tie0', 'tie', 'Mando conjunto', { combat: 0.05 }, 'Los generales estrenan un grupo de chat.'),
  T('tieA', 'tie', 'Blindados', { attack: 0.15 }, 'No caben en el túnel, pero impresionan en el desfile.'),
  T('tieB', 'tie', 'Defensa en profundidad', { defense: 0.15 }, 'Detrás de la trinchera hay otra, y detrás, una cafetería.'),
  T('air0', 'air', 'Escuela de pilotos', { air: 0.3 }, 'Aprueban quienes devuelven el avión.'),
  T('airA', 'air', 'Cazas interceptores', { air: 0.45 }, 'Rompen la barrera del sonido y tres ventanas.'),
  T('airB', 'air', 'Bombarderos', { bomb: 1, air: 0.1 }, 'Vuelan bajo y sin pedir disculpas.'),
  T('mar0', 'mar', 'Astilleros', { navy: 0.3 }, 'El primer barco flota. El segundo, casi siempre.'),
  T('marA', 'mar', 'Infantería de marina', { landing: 0.2 }, 'Desembarcan peinados.'),
  T('marB', 'mar', 'Flota de alta mar', { navy: 0.45, coast: 0.15 }, 'Donde termina el horizonte empieza la aduana.'),
  T('int0', 'int', 'Escuela de agentes', { spy: 1 }, 'El examen final consiste en no aparecer en la lista.'),
  T('intA', 'int', 'Operaciones encubiertas', { spy: 1, opcost: -0.3 }, 'Nadie estuvo aquí, y además era martes.'),
  T('intB', 'int', 'Contraespionaje', { counter: 2 }, 'El florero también escucha, pero trabaja para nosotros.'),
  T('inf0', 'inf', 'Red vial', { range: 1, upkeep: -0.06 }, 'Ya hay más asfalto que baches. Por poco.'),
  T('infA', 'inf', 'Corredor logístico', { flank: 0.06, attack: 0.05 }, 'Todo llega a tiempo, incluso las malas noticias.'),
  T('infB', 'inf', 'Fortalezas', { fort: 0.6 }, 'Muros nuevos con los planos de los virreyes.'),
  T('dip0', 'dip', 'Academia diplomática', { trust: 0.3 }, 'Dos años para aprender a decir «lo estudiaremos».'),
  T('dipA', 'dip', 'Poder blando', { influence: 0.35 }, 'Telenovelas subtituladas en cuarenta idiomas.'),
  T('dipB', 'dip', 'Tratados blindados', { alliance: 1, support: 0.4 }, 'La letra pequeña mide lo mismo que la grande.')
];
export const TECHS = Object.fromEntries(TECH_LIST.map(t => [t.id, t]));
