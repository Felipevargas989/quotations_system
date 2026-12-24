import {
  ordenarCliente,
  ordenarFicha,
  ordenarGrupo,
  ordenarPersona,
  ordenarTelefono,
} from '../nombre-ordenado';

const CLUB = 'Club Adulto Mayor';

it.each([
  ['Andrea perez', 'Andrea Perez'],
  ['makarena becerra', 'Makarena Becerra'],
  ['JEOVANA RODRÍGUEZ ', 'Jeovana Rodríguez'],
  ['maría  de la  paz SOTO', 'María de la Paz Soto'],
  ['Colomba Del Campo', 'Colomba Del Campo'],
  ['Ian McKay', 'Ian McKay'],
])('persona: %s → %s', (de, a) => expect(ordenarPersona(de)).toBe(a));

it.each([
  ['Club Adulto Mayor Genesis', 'Club de Adulto Mayor Genesis'],
  ['Club del Adulto Mayor Las Américas', 'Club de Adulto Mayor Las Américas'],
  ['CLUB DE ADULTOS MAYORES EL ROBLE', 'Club de Adulto Mayor El Roble'],
  ['Club San Francisco de Asís', 'Club de Adulto Mayor San Francisco de Asís'],
  ['Club de Adulto Mayor Juan Pablo II', 'Club de Adulto Mayor Juan Pablo II'],
  ['CLUB ADULTO MAYOR JUAN PABLO II', 'Club de Adulto Mayor Juan Pablo II'],
  ['Club Adulto Mayor', 'Club de Adulto Mayor'],
  // No se sabe que sea un club: queda como vino.
  ['Gladis Carrasco', 'Gladis Carrasco'],
  ['Taller Los Girasoles', 'Taller Los Girasoles'],
  ['Club de cueca', 'Club de cueca'],
  ['Club Deportivo Alfa', 'Club Deportivo Alfa'],
  ['C.A.M Los Halcones', 'Club de Adulto Mayor Los Halcones'],
  [
    'Club de adulto mayor cada día mejor',
    'Club de Adulto Mayor Cada Día Mejor',
  ],
  [
    'Club de Personas Mayores Flor de Vida',
    'Club de Adulto Mayor Flor de Vida',
  ],
])('club: %s → %s', (de, a) => expect(ordenarCliente(de, CLUB)).toBe(a));

it.each([
  ['Grupo "El Despertar"', 'Club de Adulto Mayor El Despertar'],
  ['los aromos', 'Club de Adulto Mayor Los Aromos'],
  ['club de adulto mayor Los Aromos', 'Club de Adulto Mayor Los Aromos'],
  ['Comité Alborada', 'Comité Alborada'],
])('el grupo que dijo BelIA: %s → %s', (de, a) =>
  expect(ordenarGrupo(de, CLUB)).toBe(a),
);

it.each([
  ['CONSTRUCTORA ANDALIEN LTDA', 'Constructora Andalien Ltda.'],
  ['JOKER SERVICIOS SPA ', 'Joker Servicios SpA'],
  ['MUNICIPALIDAD DE COIHUECO', 'Municipalidad de Coihueco'],
  ['CFT LOTA ARAUCO', 'CFT Lota Arauco'],
  ['JUNJI', 'JUNJI'],
  ['Facultad de Cs. Químicas - UdeC', 'Facultad de Cs. Químicas - UdeC'],
])('empresa: %s → %s', (de, a) =>
  expect(ordenarCliente(de, 'Empresas')).toBe(a),
);

it('la ficha entera, sin inventar lo que no viene', () => {
  expect(
    ordenarFicha({
      name: 'ruth vivanco',
      client_type: CLUB,
      contact_person: 'Ruth Vivanco',
      email: ' Ruth@Gmail.com ',
      phone: '9 1234 5678',
    }),
  ).toEqual({
    name: 'Ruth Vivanco',
    client_type: CLUB,
    contact_person: 'Ruth Vivanco',
    email: 'ruth@gmail.com',
    phone: '+56912345678',
  });
  expect(ordenarFicha({ name: '""', phone: '' })).toEqual({
    name: '""',
    phone: '',
  });
  expect(ordenarTelefono('+54 9 11 5555 4444')).toBe('+54 9 11 5555 4444');
});
