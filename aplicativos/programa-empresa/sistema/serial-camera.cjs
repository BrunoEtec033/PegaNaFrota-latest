'use strict';
let porta, abertura, fechamento, texto = '', erro = '';
async function abrir() {
  if (porta || abertura || fechamento) throw new Error('Porta ocupada ou em transição.');
  const { SerialPort } = require('serialport');
  texto = ''; erro = '';
  const p = new SerialPort({path:'COM6', baudRate:115200, autoOpen:false});
  porta = p;
  p.on('data', d => { if (porta !== p) return; texto += d.toString('utf8'); if (texto.length > 262144) { erro = 'Buffer serial excedido.'; texto = ''; } });
  p.on('error', e => { if (porta === p) erro = e.message; });
  p.on('close', () => { if (porta === p && !fechamento) erro ||= 'Porta serial desconectada.'; });
  abertura = (async () => {
    await new Promise((ok, fail) => p.open(e => e ? fail(e) : ok()));
    await new Promise((ok, fail) => p.set({dtr:false,rts:false}, e => e ? fail(e) : ok()));
  })();
  try { await abertura; } catch(e) { if (p.isOpen) await new Promise(ok => p.close(ok)); if (porta === p) porta = null; throw e; } finally { abertura = null; }
}
function ler() { const resultado = {texto, aberta: Boolean(porta?.isOpen), erro}; texto = ''; return resultado; }
async function fechar() {
  if (fechamento) return fechamento;
  const p = porta;
  if (!p) return;
  fechamento = (async () => { try { await abertura; } catch {} if (p.isOpen) await new Promise((ok,fail) => p.close(e => e ? fail(e) : ok())); })();
  try { await fechamento; } finally { if (porta === p && !p.isOpen) { porta = null; texto = ''; erro = ''; } fechamento = null; }
}
module.exports = {abrir, ler, fechar};
