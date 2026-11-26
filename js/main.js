import { MapaCorridas } from './mapa.js';
import {
  renderizarLista,
  renderizarDetalhe,
  atualizarDestaqueCp,
  mostrarTooltip
} from './ui.js';

const corridas = Array.isArray(window.CORRIDAS) ? window.CORRIDAS : [];
const cpCounts = corridas.map((c) => c.checkpoints?.length || 0);
const minGlobal = cpCounts.length ? Math.min(...cpCounts) : 0;
const maxGlobal = cpCounts.length ? Math.max(...cpCounts) : 150;

const estado = {
  busca: '',
  tipo: '',
  maxCps: maxGlobal,
  ativa: null
};

const normalizar = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Referências DOM
const carregandoEl = document.getElementById('carregando');
const buscaInput = document.getElementById('busca');
const limparBuscaBtn = document.getElementById('limpar-busca');
const cpRange = document.getElementById('cp-range');
const cpMinEl = document.getElementById('cp-min');
const cpMaxEl = document.getElementById('cp-max');
const cpAtualEl = document.getElementById('cp-atual');

// Configura limites iniciais do slider
cpRange.min = minGlobal;
cpRange.max = maxGlobal;
cpRange.value = maxGlobal;
cpMinEl.textContent = minGlobal;
cpMaxEl.textContent = maxGlobal;
cpAtualEl.textContent = maxGlobal;

const mapa = new MapaCorridas(document.getElementById('mapa'), {
  imageSrc: './mapa.webp',
  onLoad: () => {
    carregandoEl.classList.add('saiu');
  },
  onError: (src) => {
    carregandoEl.classList.add('erro');
    carregandoEl.textContent = `ERRO AO CARREGAR ${src.toUpperCase()} — VERIFIQUE O ARQUIVO NA PASTA`;
  },
  onSelectRace: (corrida) => escolherCorrida(corrida),
  onHoverRace: (corrida, mx, my) => mostrarTooltip(corrida, mx, my),
  onHoverCheckpoint: (index) => atualizarDestaqueCp(index)
});

function filtrarCorridas() {
  const termo = normalizar(estado.busca.trim());
  return corridas
    .filter((c) => {
      const bateTipo = !estado.tipo || c.type === estado.tipo;
      const bateNome = normalizar(c.name).includes(termo);
      const bateCps = (c.checkpoints?.length || 0) <= estado.maxCps;
      return bateTipo && bateNome && bateCps;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function atualizarListaEMapa() {
  const filtradas = filtrarCorridas();
  mapa.setVisiveis(filtradas);

  renderizarLista({
    corridas: filtradas,
    totalGeral: corridas.length,
    ativa: estado.ativa,
    onEscolher: (c) => escolherCorrida(c),
    onHover: (c) => mapa.setSobre(c)
  });
}

function escolherCorrida(corrida) {
  estado.ativa = corrida;
  mostrarTooltip(null);
  mapa.setAtiva(corrida);

  renderizarDetalhe(corrida, {
    onHoverCp: (i) => mapa.setCpSobre(i),
    onClicarCp: (ponto) => mapa.focarCheckpoint(ponto)
  });
}

// Eventos de Busca e Filtros
buscaInput.addEventListener('input', () => {
  estado.busca = buscaInput.value;
  limparBuscaBtn.hidden = !estado.busca;
  atualizarListaEMapa();
});

limparBuscaBtn.addEventListener('click', () => {
  buscaInput.value = '';
  estado.busca = '';
  limparBuscaBtn.hidden = true;
  atualizarListaEMapa();
  buscaInput.focus();
});

document.querySelectorAll('.segmento button').forEach((btn) => {
  btn.addEventListener('click', () => {
    estado.tipo = btn.dataset.tipo;
    document.querySelectorAll('.segmento button').forEach((b) => {
      b.setAttribute('aria-pressed', b === btn);
    });
    atualizarListaEMapa();
  });
});

cpRange.addEventListener('input', () => {
  estado.maxCps = Number(cpRange.value);
  cpAtualEl.textContent = estado.maxCps;
  atualizarListaEMapa();
});

// Controles de Zoom e Fechar Detalhe
document.getElementById('mais').addEventListener('click', () => mapa.zoomIn());
document.getElementById('menos').addEventListener('click', () => mapa.zoomOut());
document.getElementById('geral').addEventListener('click', () => mapa.visaoGeral());
document.getElementById('fechar').addEventListener('click', () => escolherCorrida(null));

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && estado.ativa) escolherCorrida(null);
});

// Inicialização
atualizarListaEMapa();