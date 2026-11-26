export function distancia(c) {
  const cp = c.checkpoints;
  let d = 0;
  for (let i = 1; i < cp.length; i++) {
    d += Math.hypot(cp[i].x - cp[i - 1].x, cp[i].y - cp[i - 1].y);
  }
  if (c.type === 'laps' && cp.length > 1) {
    d += Math.hypot(cp[0].x - cp.at(-1).x, cp[0].y - cp.at(-1).y);
  }
  return d;
}

export const formatarKm = (m) =>
  m < 1000
    ? `${Math.round(m)} m`
    : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;

function criarChip(texto, classe = '') {
  const s = document.createElement('span');
  s.className = `chip ${classe}`;
  s.textContent = texto;
  return s;
}

export function renderizarLista({ corridas, totalGeral, ativa, onEscolher, onHover }) {
  const listaEl = document.getElementById('lista');
  const contagemEl = document.getElementById('contagem');

  contagemEl.textContent = `${totalGeral} corridas · ${corridas.length} exibidas`;

  const itens = corridas.map((c, index) => {
    const li = document.createElement('li');
    li.corrida = c;
    li.tabIndex = 0;
    li.setAttribute('aria-current', c === ativa);

    const indice = document.createElement('span');
    indice.className = 'indice mono';
    indice.textContent = `#${String(index + 1).padStart(2, '0')}`;

    const nome = document.createElement('span');
    nome.className = 'nome';
    nome.textContent = c.name;
    nome.title = c.name;

    li.append(
      indice,
      nome,
      c.type === 'laps' ? criarChip(`×${c.laps}`, 'chip-acento') : criarChip('Sprint', 'chip-warn'),
      criarChip(`${c.checkpoints.length} cp`)
    );

    li.onclick = () => onEscolher(c);
    li.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onEscolher(c);
      }
    };
    li.onmouseenter = () => onHover(c);
    li.onmouseleave = () => onHover(null);

    return li;
  });

  if (!itens.length) {
    const li = document.createElement('li');
    li.className = 'vazio';
    li.textContent = 'Nenhuma corrida encontrada.';
    itens.push(li);
  }

  listaEl.replaceChildren(...itens);
}

export function renderizarDetalhe(corrida, { onHoverCp, onClicarCp }) {
  const detalheEl = document.getElementById('detalhe');
  document.body.classList.toggle('com-detalhe', !!corrida);

  document.querySelectorAll('#lista li').forEach((li) => {
    li.setAttribute('aria-current', li.corrida === corrida);
  });

  detalheEl.hidden = !corrida;
  if (!corrida) return;

  document.getElementById('det-nome').textContent = corrida.name;

  const volta = distancia(corrida);
  document.getElementById('det-chips').replaceChildren(
    corrida.type === 'laps' ? criarChip(`Voltas ×${corrida.laps}`, 'chip-acento') : criarChip('Sprint', 'chip-warn'),
    criarChip(`${corrida.checkpoints.length} checkpoints`),
    criarChip(corrida.type === 'laps' ? `${formatarKm(volta)} / volta · ${formatarKm(volta * corrida.laps)}` : formatarKm(volta))
  );

  const cpsEl = document.getElementById('cps');
  cpsEl.replaceChildren(
    ...corrida.checkpoints.map((p, i) => {
      const li = document.createElement('li');
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = `#${String(i + 1).padStart(2, '0')}`;

      const xy = document.createElement('span');
      xy.textContent = `X: ${p.x.toFixed(2)} · Y: ${p.y.toFixed(2)}`;

      li.append(num, xy);
      li.onmouseenter = () => onHoverCp(i);
      li.onmouseleave = () => onHoverCp(-1);
      li.onclick = () => onClicarCp(p);

      return li;
    })
  );
  cpsEl.scrollTop = 0;
}

export function atualizarDestaqueCp(cpSobre) {
  const cpsEl = document.getElementById('cps');
  document.querySelectorAll('#cps li').forEach((li, i) => {
    li.classList.toggle('realce', i === cpSobre);
  });
  if (cpSobre >= 0 && cpsEl.children[cpSobre]) {
    cpsEl.children[cpSobre].scrollIntoView({ block: 'nearest' });
  }
}

export function mostrarTooltip(corrida, mx, my) {
  const t = document.getElementById('tooltip');
  if (!corrida) {
    t.hidden = true;
    return;
  }

  const nome = document.createElement('strong');
  nome.textContent = corrida.name;

  const info = document.createElement('small');
  info.textContent = `${corrida.type === 'laps' ? `Voltas ×${corrida.laps}` : 'Sprint'} · ${corrida.checkpoints.length} checkpoints`;

  t.replaceChildren(nome, info);
  t.hidden = false;
  t.style.left = `${Math.min(mx + 16, innerWidth - t.offsetWidth - 8)}px`;
  t.style.top = `${my + 16}px`;
}