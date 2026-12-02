// Listas fixas do site. Para acrescentar uma cidade, categoria ou serviço,
// basta editar este arquivo (nenhuma mudança no banco é necessária).
export const CITIES = ['Monte Belo', 'Muzambinho', 'Cabo Verde', 'Areado', 'Nova Resende', 'Guaxupé'];

export const CATEGORIES = [
  { id: 'construcao', name: 'Construção', services: ['Pedreiro', 'Ajudante de pedreiro', 'Pintor', 'Servente', 'Eletricista', 'Encanador', 'Assentador de pisos'] },
  { id: 'limpeza', name: 'Limpeza', services: ['Faxina residencial', 'Limpeza pesada', 'Limpeza de escritórios', 'Diarista', 'Passar roupas'] },
  { id: 'jardinagem', name: 'Jardinagem', services: ['Cortar grama', 'Limpar quintais', 'Roçar terrenos', 'Podar plantas'] },
  { id: 'cuidados', name: 'Cuidados', services: ['Cuidador de idosos', 'Babá', 'Acompanhante'] },
  { id: 'transporte', name: 'Transporte', services: ['Pequenos fretes', 'Mudanças', 'Motorista', 'Entregas'] },
  { id: 'cozinha', name: 'Cozinha', services: ['Cozinheiro', 'Salgadeiro', 'Confeiteiro', 'Churrasqueiro', 'Ajudante de cozinha'] },
  { id: 'beleza', name: 'Beleza', services: ['Manicure', 'Cabeleireiro', 'Barbeiro', 'Maquiador'] },
  { id: 'tecnologia', name: 'Tecnologia', services: ['Programador', 'Designer', 'Conserto de celular e computador'] },
  { id: 'gerais', name: 'Serviços gerais', services: ['Montagem de móveis', 'Reparos em casa', 'Auxiliar de serviços gerais'] },
  { id: 'rural', name: 'Trabalho rural', services: ['Colheita', 'Trabalho na lavoura', 'Cuidar de animais', 'Tratorista'] },
  { id: 'outros', name: 'Outros', services: [] },
];
export const catByName = (n) => CATEGORIES.find((c) => c.name === n) || null;
export const catById = (i) => CATEGORIES.find((c) => c.id === i) || null;
export const ALL_SERVICES = CATEGORIES.filter((c) => c.services.length);

// Valores iguais aos tipos (enum) do banco de dados.
export const AVAILABILITY = [['disponivel', 'Estou disponível'], ['alguns_dias', 'Alguns dias'], ['data_especifica', 'Somente em determinada data']];
export const AVAIL_LABEL = Object.fromEntries(AVAILABILITY);
export const OPP_TYPES = [
  { value: 'diaria', label: 'Diária', desc: 'Para quem quer trabalhar por um dia ou poucos dias.', ex: 'Ex.: ajudante de pedreiro para amanhã', ill: 't0' },
  { value: 'temporario', label: 'Temporário', desc: 'Para trabalhos com duração determinada.', ex: 'Ex.: auxiliar de loja no fim de ano', ill: 't1' },
  { value: 'freelancer', label: 'Freelancer', desc: 'Para trabalhos específicos ou por serviço.', ex: 'Ex.: pintar uma casa', ill: 't2' },
  { value: 'fixo', label: 'Fixo', desc: 'Para quem procura uma oportunidade de trabalho permanente.', ex: 'Ex.: auxiliar de serviços gerais', ill: 't3' },
];
export const TYPE_LABEL = Object.fromEntries(OPP_TYPES.map((t) => [t.value, t.label]));
export const PAY_TYPES = [['hora', 'Por hora'], ['dia', 'Por dia'], ['servico', 'Por serviço'], ['mes', 'Por mês'], ['a_combinar', 'A combinar']];
export const PAY_LABEL = Object.fromEntries(PAY_TYPES);
export const REPORT_REASONS = ['Golpe ou fraude', 'Conteúdo ofensivo', 'Informação falsa', 'Dados pessoais expostos', 'Outro motivo'];
export const STATUS_LABEL = {
  disponivel: 'Disponível', indisponivel: 'Indisponível', pausado: 'Pausado', bloqueado: 'Bloqueado',
  aberta: 'Aberta', pausada: 'Pausada', preenchida: 'Preenchida', encerrada: 'Encerrada', bloqueada: 'Bloqueada',
  ativo: 'Ativo', suspenso: 'Suspenso', removida: 'Removida',
   pendente: 'Pendente', em_analise: 'Em análise', resolvida: 'Resolvida', descartada: 'Descartada',
  enviado: 'Enviado', visto: 'Visto', contatado: 'Contatado',
};
export const TERMS_VERSION = '2026-12-01';
