// Smooth, mobile-first drawing canvas + CLIP preprocessing

export class SketchCanvas {
  constructor(canvasEl, { onFirstStroke } = {}) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d', { willReadFrequently: true });
    this.onFirstStroke = onFirstStroke;
    this.penSize = 8;
    this.drawing = false;
    this.locked = false;
    this.hasDrawn = false;
    this.points = [];
    this.undoStack = [];
    this.maxUndo = 15;

    this._initResolution();
    this._bindEvents();
  }

  _initResolution() {
    // Fixed high-res internal coordinate space (512x512) for crisp strokes on any screen
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.clear(false);
  }

  setPenSize(size) {
    this.penSize = Number(size) || 8;
  }

  setLocked(locked) {
    this.locked = locked;
    if (locked) {
      this.drawing = false;
      this.points = [];
    }
  }

  clear(pushUndo = true) {
    if (pushUndo && this.hasDrawn) {
      this._pushUndo();
    }
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!pushUndo) {
      this.undoStack = [];
      this.hasDrawn = false;
    }
  }

  _pushUndo() {
    try {
      const snap = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
      this.undoStack.push(snap);
      if (this.undoStack.length > this.maxUndo) this.undoStack.shift();
    } catch {}
  }

  undo() {
    if (this.locked || this.undoStack.length === 0) return;
    const prev = this.undoStack.pop();
    this.ctx.putImageData(prev, 0, 0);
  }

  _getPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  _bindEvents() {
    const onDown = (e) => {
      if (this.locked) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      this.canvas.setPointerCapture?.(e.pointerId);
      this._pushUndo();
      this.drawing = true;
      const pt = this._getPos(e);
      this.points = [pt];

      if (!this.hasDrawn) {
        this.hasDrawn = true;
        this.onFirstStroke?.();
      }

      // Draw initial dot so taps register
      this.ctx.fillStyle = '#111111';
      this.ctx.beginPath();
      this.ctx.arc(pt.x, pt.y, this.penSize / 2, 0, Math.PI * 2);
      this.ctx.fill();
    };

    const onMove = (e) => {
      if (!this.drawing || this.locked) return;
      e.preventDefault();
      const pt = this._getPos(e);
      this.points.push(pt);
      this._drawSmoothSegment();
    };

    const onUp = (e) => {
      if (!this.drawing) return;
      e.preventDefault();
      this.drawing = false;
      this.points = [];
    };

    this.canvas.addEventListener('pointerdown', onDown, { passive: false });
    this.canvas.addEventListener('pointermove', onMove, { passive: false });
    this.canvas.addEventListener('pointerup', onUp, { passive: false });
    this.canvas.addEventListener('pointercancel', onUp, { passive: false });
  }

  _drawSmoothSegment() {
    const pts = this.points;
    if (pts.length < 2) return;
    const ctx = this.ctx;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = this.penSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const len = pts.length;
    if (len === 2) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.stroke();
      return;
    }

    const p0 = pts[len - 3];
    const p1 = pts[len - 2];
    const p2 = pts[len - 1];
    const mid1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const mid2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

    ctx.beginPath();
    ctx.moveTo(mid1.x, mid1.y);
    ctx.quadraticCurveTo(p1.x, p1.y, mid2.x, mid2.y);
    ctx.stroke();
  }

  // Tightly crop ink bounding box + add 16% white padding into a 224x224 white canvas for CLIP
  preprocessForClip() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const imgData = this.ctx.getImageData(0, 0, w, h).data;

    let minX = w, minY = h, maxX = -1, maxY = -1;
    let inkPixels = 0;

    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const idx = (y * w + x) * 4;
        // Dark pixel check
        if (imgData[idx] < 220 || imgData[idx + 1] < 220 || imgData[idx + 2] < 220) {
          inkPixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (inkPixels < 18 || maxX < minX || maxY < minY) {
      return { blank: true, inkPixels, canvas224: null };
    }

    const cropW = Math.max(16, maxX - minX + 12);
    const cropH = Math.max(16, maxY - minY + 12);
    const side = Math.max(cropW, cropH);
    const pad = Math.round(side * 0.16);
    const targetSide = 224;

    const out = document.createElement('canvas');
    out.width = targetSide;
    out.height = targetSide;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#FFFFFF';
    octx.fillRect(0, 0, targetSide, targetSide);

    const drawArea = targetSide - pad * 2 * (targetSide / (side + pad * 2));
    const scale = drawArea / side;
    const dw = cropW * scale;
    const dh = cropH * scale;
    const dx = (targetSide - dw) / 2;
    const dy = (targetSide - dh) / 2;

    octx.drawImage(
      this.canvas,
      Math.max(0, minX - 6),
      Math.max(0, minY - 6),
      Math.min(w, cropW),
      Math.min(h, cropH),
      dx,
      dy,
      dw,
      dh
    );

    return { blank: false, inkPixels, canvas224: out };
  }

  // Clean 360x360 PNG data URL for reveal & share card
  captureThumbnail() {
    const out = document.createElement('canvas');
    out.width = 360;
    out.height = 360;
    const octx = out.getContext('2d');
    octx.fillStyle = '#FFFFFF';
    octx.fillRect(0, 0, 360, 360);
    octx.drawImage(this.canvas, 0, 0, 360, 360);
    return out.toDataURL('image/png');
  }
}
