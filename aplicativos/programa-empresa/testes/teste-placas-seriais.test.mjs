import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarLeitorPlacas, criarControlePassagens } from '../comunicacao/ler-placas-seriais.mjs';
test('interpreta marcador e placa mesmo com pacotes fragmentados', () => {
  const ler = criarLeitorPlacas();
  assert.deepEqual(ler('HTTP Status: 200\r\nPLACA IDENTI'), []);
  assert.deepEqual(ler('FICADA:\r\nABC1'), []);
  assert.deepEqual(ler('D23\r\n'), [{ tipo: 'placa', placa: 'ABC1D23' }]);
});
test('ignora JSON e mensagens de erro; rejeita placa inválida', () => {
  const ler = criarLeitorPlacas();
  assert.deepEqual(ler('{"number_plate":"ABC1D23"}\nERRO: Falha na captura\n'), []);
  assert.deepEqual(ler('PLACA IDENTIFICADA:\nBRA2E119\n'), [{ tipo: 'invalida', placa: 'BRA2E119' }]);
  assert.deepEqual(ler('Nenhuma placa identificada.\n'), [{ tipo: 'ausencia' }]);
  assert.deepEqual(ler('Limite de testes desta versao atingido.\n'), [{ tipo: 'limite' }]);
});
test('bloqueia repetição até ausência, inclusive placas intercaladas', () => {
  const c = criarControlePassagens();
  assert.equal(c.aceitar('ABC1D23'), true);
  assert.equal(c.aceitar('ABC1234'), true);
  assert.equal(c.aceitar('ABC1D23'), false);
  c.liberar(); assert.equal(c.aceitar('ABC1D23'), true);
});
