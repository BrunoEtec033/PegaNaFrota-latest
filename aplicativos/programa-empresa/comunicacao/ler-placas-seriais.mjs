export function criarLeitorPlacas() {
  let resto = '', aguardando = false;
  return (trecho) => {
    const eventos = [];
    const linhas = (resto + trecho).split(/\r?\n/);
    resto = linhas.pop();
    if (resto.length > 65536) { resto = ''; aguardando = false; }
    for (const bruto of linhas) {
      const linha = bruto.trim();
      if (linha === 'PLACA IDENTIFICADA:') { aguardando = true; continue; }
      if (aguardando && linha) {
        aguardando = false;
        const placa = linha.toUpperCase().replace(/[- ]/g, '');
        if (placa === 'NULL') eventos.push({ tipo: 'ausencia' });
        else if (/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa)) eventos.push({ tipo: 'placa', placa });
        else eventos.push({ tipo: 'invalida', placa });
      } else if (linha === 'Nenhuma placa identificada.') eventos.push({ tipo: 'ausencia' });
      else if (linha === 'Limite de testes desta versao atingido.') eventos.push({ tipo: 'limite' });
    }
    return eventos;
  };
}
export function criarControlePassagens() {
  const bloqueadas = new Set();
  return {
    aceitar(placa) { if (bloqueadas.has(placa)) return false; bloqueadas.add(placa); return true; },
    liberar() { bloqueadas.clear(); },
  };
}
