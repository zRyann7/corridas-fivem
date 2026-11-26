// Calibração: coordenada do jogo -> pixel do mapa.webp
const ESCALA = 0.6594061;
const OX = -5697.79;
const OY = 8377.30;
const ZOOM_MAX = 4;

export const paraPixel = (p) => ({
  x: (p.x - OX) * ESCALA,
  y: (OY - p.y) * ESCALA
});

function corRota(t) {
  const a = [0x2E, 0x6B, 0xFF];
  const b = [0x00, 0xD8, 0xFF];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}

export class MapaCorridas {
  constructor(canvas, { imageSrc, onLoad, onError, onSelectRace, onHoverRace, onHoverCheckpoint }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.semMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.callbacks = { onLoad, onError, onSelectRace, onHoverRace, onHoverCheckpoint };

    this.vista = { x: 0, y: 0, zoom: 0.2 };
    this.corOceano = '#12a4d2';
    this.visiveis = [];
    this.ativa = null;
    this.sobre = null;
    this.cpSobre = -1;
    this.anim = 1;
    this.arrasto = null;

    this.img = new Image();
    this.img.onload = () => {
      this.#detectarCorOceano();
      this.visaoGeral();
      this.callbacks.onLoad?.();
    };
    this.img.onerror = () => {
      this.callbacks.onError?.(imageSrc);
    };
    this.img.src = imageSrc;

    this.#bindEvents();
  }

  setVisiveis(lista) {
    this.visiveis = lista;
    if (!this.ativa) this.desenhar();
  }

  setAtiva(corrida) {
    this.ativa = corrida;
    this.cpSobre = -1;
    this.sobre = null;

    if (!corrida) {
      this.visaoGeral();
      return;
    }

    const px = corrida.checkpoints.map(paraPixel);
    this.enquadrar(
      Math.min(...px.map((p) => p.x)),
      Math.min(...px.map((p) => p.y)),
      Math.max(...px.map((p) => p.x)),
      Math.max(...px.map((p) => p.y))
    );
    this.#animarRota();
  }

  setSobre(corrida) {
    if (!this.ativa && this.sobre !== corrida) {
      this.sobre = corrida;
      this.desenhar();
    }
  }

  setCpSobre(index) {
    if (this.cpSobre !== index) {
      this.cpSobre = index;
      this.desenhar();
    }
  }

  focarCheckpoint(ponto) {
    const px = paraPixel(ponto);
    const a = this.#areaLivre();
    this.vista.x = px.x - (a.x + a.w / 2) / this.vista.zoom;
    this.vista.y = px.y - (a.y + a.h / 2) / this.vista.zoom;
    this.#limitarVista();
    this.desenhar();
  }

  visaoGeral() {
    if (!this.img.complete || !this.img.naturalWidth) return;
    this.vista.zoom = this.#zoomMinimo();
    this.#limitarVista();
    this.desenhar();
  }

  zoomIn() {
    this.#zoomEm(1.4, ...this.#centro());
  }

  zoomOut() {
    this.#zoomEm(1 / 1.4, ...this.#centro());
  }

  enquadrar(x0, y0, x1, y1, margem = 0.08) {
    const a = this.#areaLivre();
    const w = Math.max(x1 - x0, 1);
    const h = Math.max(y1 - y0, 1);
    const zoomAlvo = Math.min((a.w * (1 - margem * 2)) / w, (a.h * (1 - margem * 2)) / h, 2);

    this.vista.zoom = Math.min(ZOOM_MAX, Math.max(this.#zoomMinimo(), zoomAlvo));
    this.vista.x = (x0 + x1) / 2 - (a.x + a.w / 2) / this.vista.zoom;
    this.vista.y = (y0 + y1) / 2 - (a.y + a.h / 2) / this.vista.zoom;
    this.#limitarVista();
  }

  desenhar() {
    const r = this.#tamanho();
    const ctx = this.ctx;

    // 1. Base sólida com a cor do oceano (nunca mostra o fundo escuro)
    ctx.fillStyle = this.corOceano;
    ctx.fillRect(0, 0, r.width, r.height);

    if (this.img.complete && this.img.naturalWidth) {
      ctx.imageSmoothingQuality = 'high';
      ctx.imageSmoothingEnabled = this.vista.zoom < 3;

      const drawX = -this.vista.x * this.vista.zoom;
      const drawY = -this.vista.y * this.vista.zoom;
      const drawW = this.img.width * this.vista.zoom;
      const drawH = this.img.height * this.vista.zoom;

      // 2. Estende as bordas esquerda e direita do oceano até o fim da tela sem emendas
      if (drawX > 0) {
        ctx.drawImage(this.img, 4, 0, 1, this.img.height, 0, drawY, drawX + 1, drawH);
      }
      if (drawX + drawW < r.width) {
        ctx.drawImage(
          this.img,
          this.img.width - 5,
          0,
          1,
          this.img.height,
          drawX + drawW - 1,
          drawY,
          r.width - (drawX + drawW) + 2,
          drawH
        );
      }

      // 3. Desenha o mapa principal
      ctx.drawImage(this.img, drawX, drawY, drawW, drawH);
    }

    if (this.ativa) this.#desenharRota(this.ativa);

    const fontePinos = this.ativa ? [this.ativa] : this.visiveis;
    const pinos = fontePinos
      .filter((c) => c.checkpoints?.length)
      .map((c) => ({ c, ...this.#naTela(paraPixel(c.checkpoints[0])) }))
      .filter((p) => p.x > -40 && p.x < r.width + 40 && p.y > -40 && p.y < r.height + 40)
      .sort((a, b) => a.y - b.y);

    for (const p of pinos) {
      if (p.c !== this.sobre && p.c !== this.ativa) this.#bandeira(p.x, p.y, {});
    }
    for (const p of pinos) {
      if (p.c === this.sobre || p.c === this.ativa) {
        this.#bandeira(p.x, p.y, { sobre: p.c === this.sobre, selecionado: p.c === this.ativa });
      }
    }
  }

  // Zoom mínimo trava exatamente em 100% da altura da janela (sem borda em cima ou embaixo)
  #zoomMinimo() {
    if (!this.img.complete || !this.img.naturalWidth) return 0.2;
    const r = this.canvas.getBoundingClientRect();
    return r.height / this.img.height;
  }

  // Centraliza o mapa na área livre e impede arrastar além dos limites
  #limitarVista() {
    if (!this.img.complete || !this.img.naturalWidth) return;
    const r = this.canvas.getBoundingClientRect();
    const a = this.#areaLivre();
    const mapW = this.img.width * this.vista.zoom;
    const mapH = this.img.height * this.vista.zoom;

    if (mapW <= a.w) {
      this.vista.x = (this.img.width - (a.x * 2 + a.w) / this.vista.zoom) / 2;
    } else {
      const minX = -a.x / this.vista.zoom;
      const maxX = this.img.width - (a.x + a.w) / this.vista.zoom;
      this.vista.x = Math.min(maxX, Math.max(minX, this.vista.x));
    }

    if (mapH <= r.height) {
      this.vista.y = 0;
    } else {
      const maxY = this.img.height - r.height / this.vista.zoom;
      this.vista.y = Math.min(maxY, Math.max(0, this.vista.y));
    }
  }

  #detectarCorOceano() {
    try {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      const ctx = c.getContext('2d');
      ctx.drawImage(this.img, 4, 4, 1, 1, 0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      if (a > 200) this.corOceano = `rgb(${r}, ${g}, ${b})`;
    } catch {
      // Mantém '#12a4d2' como fallback
    }
  }

  #areaLivre() {
    const r = this.canvas.getBoundingClientRect();
    if (innerWidth < 900) return { x: 0, y: 0, w: r.width, h: r.height * 0.45 };
    const esq = 16 + 320 + 16;
    const dir = this.ativa ? 16 + 360 + 16 : 0;
    return { x: esq, y: 0, w: r.width - esq - dir, h: r.height };
  }

  #centro() {
    const a = this.#areaLivre();
    return [a.x + a.w / 2, a.y + a.h / 2];
  }

  #tamanho() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(r.width * dpr) || this.canvas.height !== Math.round(r.height * dpr)) {
      this.canvas.width = Math.round(r.width * dpr);
      this.canvas.height = Math.round(r.height * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return r;
  }

  #naTela(p) {
    return {
      x: (p.x - this.vista.x) * this.vista.zoom,
      y: (p.y - this.vista.y) * this.vista.zoom
    };
  }

  #zoomEm(fator, mx, my) {
    const antes = {
      x: this.vista.x + mx / this.vista.zoom,
      y: this.vista.y + my / this.vista.zoom
    };
    const zoomMin = this.#zoomMinimo();
    this.vista.zoom = Math.min(ZOOM_MAX, Math.max(zoomMin, this.vista.zoom * fator));
    this.vista.x = antes.x - mx / this.vista.zoom;
    this.vista.y = antes.y - my / this.vista.zoom;
    this.#limitarVista();
    this.desenhar();
  }

  #desenharRota(c) {
    const ctx = this.ctx;
    const pts = c.checkpoints.map((p) => this.#naTela(paraPixel(p)));
    if (c.type === 'laps') pts.push(pts[0]);

    const n = pts.length;
    const segmentos = Math.max(1, Math.floor((n - 1) * this.anim));

    ctx.lineWidth = 3;
    ctx.lineCap = 'butt';
    ctx.setLineDash([8, 7]);
    let percorrido = 0;

    for (let i = 0; i < segmentos; i++) {
      ctx.strokeStyle = corRota(n > 2 ? i / (n - 2) : 0);
      ctx.lineDashOffset = -percorrido;
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
      ctx.stroke();
      percorrido += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    }
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    const total = c.checkpoints.length;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const r = this.canvas.getBoundingClientRect();

    for (let i = 0; i < total; i++) {
      const p = pts[i];
      if (p.x < -20 || p.x > r.width + 20 || p.y < -20 || p.y > r.height + 20) continue;

      const realce = i === this.cpSobre;
      const raio = realce ? 13 : 10;

      ctx.beginPath();
      ctx.arc(p.x, p.y, raio, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? '#2BD9A0' : i === total - 1 ? '#FF4D5E' : '#0D1526';
      ctx.fill();
      ctx.lineWidth = realce ? 2.5 : 1.4;
      ctx.strokeStyle = realce ? '#FFFFFF' : '#00D8FF';
      ctx.stroke();

      ctx.font = `600 ${realce ? 13 : 11}px Rajdhani, "Segoe UI", sans-serif`;
      ctx.fillStyle = i === 0 || i === total - 1 ? '#04060C' : '#E8EFFA';
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
    }
    ctx.lineWidth = 1;
  }

  #bandeira(x, y, { sobre = false, selecionado = false }) {
    const ctx = this.ctx;
    const s = sobre || selecionado ? 1.25 : 1;
    const topo = y - 18 * s;
    const fw = 13 * s;
    const fh = 9 * s;
    const onda = 2.2 * s;
    const cor = selecionado ? '#5813d6' : '#2d05df';

    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(4,6,12,.85)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, topo);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, topo);
    ctx.bezierCurveTo(x + fw * 0.4, topo - onda, x + fw * 0.6, topo + onda, x + fw, topo);
    ctx.lineTo(x + fw, topo + fh);
    ctx.bezierCurveTo(x + fw * 0.6, topo + fh + onda, x + fw * 0.4, topo + fh - onda, x, topo + fh);
    ctx.closePath();

    if (sobre || selecionado) {
      ctx.shadowColor = 'rgba(0,216,255,.9)';
      ctx.shadowBlur = 12;
    }
    ctx.strokeStyle = 'rgba(4,6,12,.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = cor;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = sobre || selecionado ? '#FFFFFF' : 'rgba(232,239,250,.55)';
    ctx.stroke();

    ctx.strokeStyle = selecionado ? '#FFFFFF' : '#CFE0FF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, topo);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, selecionado ? 3 : 2.2, 0, Math.PI * 2);
    ctx.fillStyle = cor;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(4,6,12,.9)';
    ctx.stroke();
  }

  #animarRota() {
    if (this.semMovimento) {
      this.anim = 1;
      this.desenhar();
      return;
    }
    const inicio = performance.now();
    this.anim = 0;
    const passo = (t) => {
      this.anim = Math.min(1, (t - inicio) / 600);
      this.desenhar();
      if (this.anim < 1 && this.ativa) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  #alvoEm(e) {
    const r = this.canvas.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;

    if (this.ativa) {
      const i = this.ativa.checkpoints.findIndex((p) => {
        const s = this.#naTela(paraPixel(p));
        return Math.hypot(s.x - mx, s.y - my) < 11;
      });
      return { cp: i };
    }

    const corrida = this.visiveis.find((c) => {
      if (!c.checkpoints?.length) return false;
      const s = this.#naTela(paraPixel(c.checkpoints[0]));
      return mx > s.x - 6 && mx < s.x + 18 && my > s.y - 24 && my < s.y + 6;
    });
    return { corrida: corrida || null, mx, my };
  }

  #bindEvents() {
    this.canvas.onpointerdown = (e) => {
      this.arrasto = { x: e.clientX, y: e.clientY, moveu: false };
      this.canvas.setPointerCapture(e.pointerId);
    };

    this.canvas.onpointermove = (e) => {
      if (!this.arrasto) {
        const a = this.#alvoEm(e);
        if (this.ativa) {
          this.canvas.style.cursor = a.cp >= 0 ? 'pointer' : '';
          if (a.cp !== this.cpSobre) {
            this.cpSobre = a.cp;
            this.desenhar();
            this.callbacks.onHoverCheckpoint?.(this.cpSobre);
          }
        } else {
          this.canvas.style.cursor = a.corrida ? 'pointer' : '';
          if (a.corrida !== this.sobre) {
            this.sobre = a.corrida;
            this.desenhar();
          }
          this.callbacks.onHoverRace?.(this.sobre, a.mx, a.my);
        }
        return;
      }

      const dx = e.clientX - this.arrasto.x;
      const dy = e.clientY - this.arrasto.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        this.arrasto.moveu = true;
        this.canvas.classList.add('arrastando');
        this.callbacks.onHoverRace?.(null);
      }

      this.vista.x -= dx / this.vista.zoom;
      this.vista.y -= dy / this.vista.zoom;
      this.arrasto.x = e.clientX;
      this.arrasto.y = e.clientY;
      this.#limitarVista();
      this.desenhar();
    };

    this.canvas.onpointerup = (e) => {
      if (this.arrasto && !this.arrasto.moveu) {
        const a = this.#alvoEm(e);
        if (this.ativa) {
          if (a.cp < 0) this.callbacks.onSelectRace?.(null);
        } else if (a.corrida) {
          this.callbacks.onSelectRace?.(a.corrida);
        }
      }
      this.arrasto = null;
      this.canvas.classList.remove('arrastando');
    };

    this.canvas.onpointerleave = () => {
      this.callbacks.onHoverRace?.(null);
      if (this.sobre && !this.ativa) {
        this.sobre = null;
        this.desenhar();
      }
    };

    this.canvas.onwheel = (e) => {
      e.preventDefault();
      const r = this.canvas.getBoundingClientRect();
      this.#zoomEm(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
    };

    addEventListener('resize', () => {
      const min = this.#zoomMinimo();
      if (this.vista.zoom < min) this.vista.zoom = min;
      this.#limitarVista();
      this.desenhar();
    });

    document.fonts?.ready.then(() => this.desenhar());
  }
}