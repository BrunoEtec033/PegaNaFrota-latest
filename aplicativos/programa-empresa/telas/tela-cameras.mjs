import { el, botao, navegar } from '../componentes/componentes-do-programa.mjs';
import { contexto } from '../acesso/empresa-e-permissoes-do-usuario.mjs';
import { dados } from '../dados/dados-do-programa.mjs';
import { criarLeitorPlacas, criarControlePassagens } from '../comunicacao/ler-placas-seriais.mjs';
import { abrirFormularioMovimentacao } from '../formularios/formulario-movimentacao.mjs';

export function telaCameras({ outlet, setTitle }) {
  setTitle('Câmeras e leituras');
  if (!contexto.can('cameras.read')) { outlet.textContent = 'Sem permissão para consultar câmeras.'; return; }
  const empresa = contexto.companyId, usuario = contexto.userId;
  const autorizado = () => !encerrada && contexto.companyId === empresa && contexto.userId === usuario && contexto.canAll('cameras.read', 'movements.write');
  let encerrada = false, porta, tarefa, conectando = false, parar = false;
  const controle = criarControlePassagens();
  const status = el('p', { role: 'status', text: 'Desconectada' });
  const ultima = el('p', { class: 'mono', text: '—' });
  const historico = el('ul');
  const base = el('select', { class: 'select', 'aria-label': 'Base / local' }, [el('option', { value: '', text: 'Selecione a base' })]);
  const registrar = (texto) => { if (!encerrada) { historico.prepend(el('li', { text: `${new Date().toLocaleTimeString('pt-BR')} — ${texto}` })); if (historico.children.length > 50) historico.lastChild.remove(); } };
  async function processar(evento) {
    if (!autorizado() || parar) return;
    if (evento.tipo === 'limite') { status.textContent = 'Limite de 10 capturas atingido. Confira a cota e reinicie a ESP32.'; return; }
    if (evento.tipo === 'ausencia') { controle.liberar(); registrar('Sem placa reconhecida; próxima passagem liberada.'); return; }
    ultima.textContent = evento.placa;
    if (evento.tipo === 'invalida') { registrar('Placa inválida: ' + evento.placa); return; }
    if (!controle.aceitar(evento.placa)) { registrar(evento.placa + ': leitura repetida ignorada.'); return; }
    try {
      const veiculos = await dados.vehicles.list();
      const encontrados = veiculos.filter(v => !v.archived_at && !['inactive','archived'].includes(v.status) && v.plate.toUpperCase().replace(/[- ]/g, '') === evento.placa);
      if (encontrados.length !== 1) throw new Error('Veículo não cadastrado, inativo ou ambíguo.');
      const veiculo = encontrados[0];
      const presenca = await dados.movements.presence(veiculo.id);
      if (!['inside','outside'].includes(presenca?.presence)) throw new Error('Confira a presença inicial antes de registrar.');
      if (!autorizado() || parar) return;
      const direction = presenca.presence === 'inside' ? 'exit' : 'entry';
      await dados.movements.register({ vehicleId: veiculo.id, locationId: base.value, direction, occurredAt: new Date().toISOString(), notes: 'Reconhecimento automático ESP32-CAM USB / CircuitDigest', commandId: crypto.randomUUID() });
      registrar(evento.placa + ': ' + (direction === 'entry' ? 'Entrada registrada' : 'Saída registrada'));
    } catch (erro) { registrar(evento.placa + ': ' + erro.message + ' Confira o histórico antes de liberar nova leitura.'); }
  }
  function atualizarBotoes() {
    conectar.disabled = !autorizado() || !base.value || conectando || !!porta;
    desconectar.disabled = !porta && !conectando;
    base.disabled = !!porta || conectando;
    inicial.disabled = !autorizado() || !!porta || conectando;
  }
  async function desligar() {
    parar = true;
    await window.pnf?.serialCamera?.fechar();
    await tarefa;
  }
  async function conectarPorta() {
    if (!autorizado() || !base.value || conectando || porta) return;
    const serial = window.pnf?.serialCamera;
    if (!serial) { status.textContent = 'Comunicação serial nativa indisponível.'; return; }
    conectando = true; parar = false; atualizarBotoes();
    try {
      await serial.abrir(); porta = true;
      if (!autorizado() || parar) return;
      status.textContent = 'Conectada — COM6 — aguardando placa';
      const interpretar = criarLeitorPlacas();
      tarefa = (async () => {
        while (!parar && autorizado()) {
          const { texto, aberta, erro } = await serial.ler();
          if (erro) throw new Error(erro);
          if (!aberta) break;
          for (const evento of interpretar(texto)) await processar(evento);
          await new Promise(resolve => setTimeout(resolve, 150));
        }
      })();
      await tarefa;
      status.textContent = 'Desconectada';
    } catch (erro) { status.textContent = 'Serial: ' + erro.message; }
    finally {
      try { await serial.fechar(); } catch { /* porta removida */ }
      porta = null; tarefa = null; conectando = false; atualizarBotoes();
    }
  }
  const conectar = botao({ label: 'Conectar câmera USB', variant: 'primary', onClick: conectarPorta, disabled: true });
  const desconectar = botao({ label: 'Desconectar', onClick: () => desligar().catch(() => {}), disabled: true });
  const inicial = botao({ label: 'Conferir presença inicial', onClick: async () => {
    try { const [vehicles, locations] = await Promise.all([dados.vehicles.list(), dados.locations.list()]); if (autorizado() && !porta && !conectando) abrirFormularioMovimentacao({ vehicles, locations, locationId: base.value, initial: true }); }
    catch (erro) { registrar(erro.message); }
  } });
  base.addEventListener('change', atualizarBotoes);
  outlet.replaceChildren(el('h1', { text: 'Câmeras e leituras' }), el('article', { class: 'card' }, [
    el('h2', { text: 'ESP32-CAM · USB / 115200 baud' }),
    el('p', { text: 'Use o firmware original. Feche o Monitor Serial do Arduino. Selecione a base, confira a presença inicial e mantenha esta tela aberta. A placa reconhecida alterna a presença física; não inicia nem encerra viagens.' }),
    base, el('div', { class: 'form-row' }, [conectar, desconectar, inicial]), status,
    el('h3', { text: 'Última placa reconhecida' }), ultima,
    el('p', { text: 'Uma leitura sem placa libera a próxima passagem. Se necessário, retire a placa do campo de visão e aguarde uma captura sem reconhecimento.' }),
    botao({ label: 'Consultar entradas e saídas', onClick: () => navegar('/movimentacoes') }),
    el('h3', { text: 'Leituras desta sessão' }), historico,
  ]));
  dados.locations.list().then(locais => { if (!encerrada) { for (const local of locais.filter(l => l.active && !l.archived_at)) base.append(el('option', { value: local.id, text: local.name })); if (base.options.length === 2) base.selectedIndex = 1; atualizarBotoes(); } }).catch(erro => registrar(erro.message));
  atualizarBotoes();
  const cancelar = contexto.subscribe(() => { if (!autorizado()) desligar().catch(() => {}); });
  return () => { encerrada = true; cancelar(); desligar().catch(() => {}); };
}
