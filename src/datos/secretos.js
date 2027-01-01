/* Objetivos secretos: el texto. Las condiciones se comprueban en motor/secretos.js. t = país objetivo, p = provincia objetivo, n = meta */
export const SECRETS = {
  rival: { name: 'Bajarle los humos', does: x => `Que ${x.t} haya perdido ${x.n === 1 ? 'una provincia' : `${x.n} provincias`} de las suyas, te las quedes tú o no` },
  llave: { name: 'Un recuerdo del viaje', does: x => `Que ${x.p} sea tuya, o de un aliado en hermandad` },
  puertos: { name: 'Almirante de agua dulce', does: x => `Controla ${x.n} provincias con puerto` },
  aliados: { name: 'El grupo de la familia', does: x => `Mantén ${x.n} alianzas durante 6 turnos` },
  cuartel: { name: 'Perro que ladra', does: x => `Ten más ejército que cada uno de tus vecinos y pasa ${x.n} turnos seguidos en paz` },
  barrio: { name: 'La envidia del barrio', does: () => 'Gana más dinero por turno que cualquiera de tus vecinos' },
  aislar: { name: 'La ley del hielo', does: x => `Que ${x.t} tenga como mucho dos alianzas después del turno 8` },
  sombras: { name: 'Yo no fui', does: x => `Completa ${x.n} operaciones secretas sin que te descubran` },
  sabio: { name: 'Doctor honoris causa', does: x => `Termina ${x.n} investigaciones` },
  negocios: { name: 'Negocio redondo', does: x => `Cierra ${x.n} negocios` },
  feria: { name: 'Feria libre', does: x => `Ten ${x.n} tratados comerciales a la vez` },
  siesta: { name: 'Siesta estratégica', does: x => `Pasa ${x.n} turnos seguidos sin ninguna guerra` },
  padrino: { name: 'Padrino de bautizo', does: x => `Ayuda ${x.n} veces a otros países con dinero, recursos, tropas o guerras` },
  colchon: { name: 'Debajo del colchón', does: x => `Junta ${x.n} de dinero en la caja` },
  cielo: { name: 'Dueño del cielo', does: () => 'Ten tres escuadrones más que cualquiera de tus vecinos' },
  muralla: { name: 'Favor de no molestar', does: x => `Ten ${x.n} provincias con la fortificación al máximo` }
};
