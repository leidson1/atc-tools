// Navigation labels only. The working area always displays the unabridged
// instruction from the protocol. Do not infer completion or contacts from titles.
const common = {
  '1': 'Aviso à tripulação', '2': 'Limites de orientação',
};
const ground = {
  ...common, '3': 'ACC e gestão aeroportuária', '4': 'Chefia e CGNA',
  '5': 'Administração aeroportuária', '6': 'Retransmissão de mensagens',
  '7': 'Frequência', '8': 'Outras mensagens', '9': 'Chamadas da aeronave',
  '10': 'Permanência no solo', '11': 'Ponto remoto', '12': 'Posição alternativa',
  '13': 'Trajeto de estacionamento', '14': 'Desembarque', '15': 'Veículos e pessoas',
};
const flight = {
  ...common, '3': 'Separação', '4': 'Comunicação interna',
  '4.TWR/AFIS': 'TWR ou AFIS', '4.APP': 'APP', '4.ACC': 'ACC',
  '5': 'Comunicação via CGNA', '6': 'Atualizações',
  '7': 'Administração aeroportuária', '8': 'Retransmissão de mensagens',
  '9': 'Frequência', '10': 'Outras mensagens', '11': 'Chamadas da aeronave',
  '12': 'Pedidos da tripulação', '13': 'Transferência do tráfego',
  '14': 'Órgãos ATS envolvidos', '15': 'Intenção de pouso', '16': 'Novo destino',
};
const titles = {
  'avsec-anexo-2': {
    '1': 'Indícios de interferência', '2': 'ACC e gestão aeroportuária', '3': 'CGNA e chefia',
    '4': ground[5], '5': ground[6], '6': ground[7], '7': ground[8], '8': ground[9],
    '9': ground[10], '10': ground[11], '11': ground[12], '12': ground[13],
    '13': ground[14], '14': ground[15],
  },
  'avsec-anexo-3': {
    '1': 'Indícios de interferência', '2': flight[3], '3': flight[4],
    '3.TWR/AFIS': 'TWR ou AFIS', '3.APP': 'APP', '3.ACC': 'ACC',
    '4': flight[5], '5': flight[6], '6': flight[7], '7': flight[8], '8': flight[9],
    '9': flight[10], '10': flight[11], '11': flight[12], '12': flight[13],
    '13': flight[14], '14': flight[15], '15': flight[16],
  },
  'avsec-anexo-5': { ...ground, '1': 'Confirmação com o piloto' },
  'avsec-anexo-6': { ...flight, '1': 'Confirmação com o piloto' },
  'avsec-anexo-7': ground,
  'avsec-anexo-8': flight,
  'app-emerg-medica': {
    a: 'Dados do passageiro', b: 'Repasse à TWR-PJ', 'b.i': 'APOC durante o AFIS',
    c: 'Pedidos da aeronave', d: 'Prioridade à aeronave', e: 'Registro no LRO',
  },
  'app-emerg-combustivel': { '1': 'Assistência · 7.1.1' },
  'app-emerg-descida': {
    a: 'Mensagem de emergência', b: 'Tráfego e instruções ATC',
    c: 'Altitude e altímetro', d: 'Aviso à TWR-PJ',
  },
  'app-eal': {
    '1': 'Tráfego afetado', '2': 'Frequência utilizada', '3': 'TWR-PJ e órgãos ATS',
    '4': 'Reserva de pista', '5': 'Transmissão da aeronave', '6': 'Retransmissão periódica',
  },
  'app-emerg-bomba': {
    '1': 'Referências da ficha', '1.a': 'COE e APOC', '1.b': 'Comandante da aeronave',
    '1.b.i': 'Identificação da aeronave', '1.b.ii': 'Pessoas a bordo',
    '1.b.iii': 'Pouso estimado', '1.b.iv': 'Carga perigosa', '1.b.v': 'Outros dados',
    '1.c': 'Comunicações', '1.d': 'DNPJ-1 e DNPJ', '2': 'Condições do aeroporto',
  },
  'app-emerg-assistencia': {
    a: 'Identificação', 'a.i': 'Aeronave', 'a.ii': 'Emergência', 'a.iii': 'Intenções da tripulação',
    'a.iv': 'Posição e nível', 'a.v': 'Autonomia, pessoas e carga',
    b: 'TWR-PJ, SCI e APOC', 'b.i': 'Tipo de aeronave', 'b.ii': 'Tipo de emergência',
    'b.iii': 'Cabeceira e pouso',
    b2: 'SCI durante o AFIS', 'b2.i': 'Posicionamento', 'b2.ii': 'Intervenção imediata',
    'b2.iii': 'Contato com o APOC', 'b2.2': 'Comunicação com os CCI',
    'b2.2.i': 'Tipo de aeronave', 'b2.2.ii': 'Tipo de emergência', 'b2.2.iii': 'Cabeceira e pouso',
    'b2.2.iv': 'Autorização',
    c: 'Notificações', 'c.i': 'ACC-BS', 'c.ii': 'ACC-AZ', 'c.iii': 'CGNA',
    'c.iv': 'DNPJ e DNPJ-1', 'c.v': 'SERIPA-6',
    '7.1.1.4': 'Reserva de pista', '7.1.1.4.a': 'Urgência',
    '7.1.1.4.b': 'Avaliação do pouso', '7.1.1.4.c': 'Socorro',
  },
  'app-acidente': {
    'pré-1': 'Até 8 km · TWR e sirene', 'pré-2': 'Além de 8 km · 193 e 190', '1': 'SCI durante o AFIS',
    '2': 'Fluxo na TMA-PJ', '3': 'Avisos imediatos', '3.a': 'TWR-PJ', '3.b': 'ACC-BS',
    '3.c': 'ACC-AZ', '3.d': 'CGNA', '4': 'Aviso por telefone', '4.a': 'EMS-PJ',
    '5': 'Demais comunicações', '5.a': 'GEIV', '5.a.i': 'Não alterar auxílios à navegação',
    '5.b': 'RCC-BS', '5.c': 'SIPACEA-1', '5.d': 'CINDACTA 1', '5.e': 'SERIPA ou CENIPA',
    '5.f': 'DNPJ e demais contatos', '6': 'Dados da ocorrência', '6.a': 'Tipo e matrícula',
    '6.b': 'Data e hora', '6.c': 'Fase do voo', '6.d': 'Meteorologia', '6.e': 'Regras de voo',
    '6.f': 'Auxílios visuais', '6.g': 'Procedimento de tráfego', '6.h': 'Equipamentos de bordo',
    '7': 'FNCO', '8': 'Registro no LRO', '9': 'Preservação de registros',
  },
};

export function itemTitle(step) {
  return titles[step.protocolId]?.[step.key] || step.text.replaceAll('**', '');
}
