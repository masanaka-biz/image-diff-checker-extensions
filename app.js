class ImageDiffChecker {
  constructor() {
    this.images = { before: null, after: null };
    this.mode = 'diff';
    this.threshold = 30;
    this.opacity = 50;
    this.blendMode = 'normal';
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.isPanning = false;
    this.lastMouse = { x: 0, y: 0 };
    this.sliderPos = 0.5;
    this.isDraggingSlider = false;
    this.focusedSlot = 'before';
    this.offsetX = 0;
    this.offsetY = 0;
    this.isPopup = document.body.classList.contains('popup');

    this.cacheElements();
    this.bindEvents();
    this.restoreImages();
  }

  cacheElements() {
    this.dropZones = {
      before: document.getElementById('dropZoneBefore'),
      after: document.getElementById('dropZoneAfter')
    };
    this.fileInputs = {
      before: document.getElementById('fileInputBefore'),
      after: document.getElementById('fileInputAfter')
    };
    this.modeTabs = document.getElementById('modeTabs');
    this.controls = document.getElementById('controls');
    this.diffControls = document.getElementById('diffControls');
    this.overlayControls = document.getElementById('overlayControls');
    this.resultArea = document.getElementById('resultArea');
    this.resultCanvas = document.getElementById('resultCanvas');
    this.ctx = this.resultCanvas.getContext('2d');
    this.canvasContainer = document.getElementById('canvasContainer');
    this.sliderLine = document.getElementById('sliderLine');
    this.thresholdSlider = document.getElementById('thresholdSlider');
    this.thresholdValue = document.getElementById('thresholdValue');
    this.opacitySlider = document.getElementById('opacitySlider');
    this.opacityValue = document.getElementById('opacityValue');
    this.diffPercent = document.getElementById('diffPercent');
    this.zoomLevel = document.getElementById('zoomLevel');
    this.sizeWarning = document.getElementById('sizeWarning');
    this.downloadBtn = document.getElementById('downloadBtn');
    this.clearBtn = document.getElementById('clearBtn');
    this.zoomReset = document.getElementById('zoomReset');
    this.uploadArea = document.getElementById('uploadArea');
    this.offsetXInput = document.getElementById('offsetX');
    this.offsetYInput = document.getElementById('offsetY');
    this.offsetResetBtn = document.getElementById('offsetReset');
    this.expandBtn = document.getElementById('expandBtn');
  }

  bindEvents() {
    // Drop zones
    ['before', 'after'].forEach(slot => {
      const zone = this.dropZones[slot];
      const input = this.fileInputs[slot];

      zone.addEventListener('click', e => {
        // Don't trigger file input if clicking capture or remove button
        if (e.target.closest('.btn-capture') || e.target.closest('.btn-remove') || e.target.closest('.btn-download')) return;
        if (this.images[slot]) return;
        input.click();
      });
      zone.addEventListener('dragover', e => {
        e.preventDefault();
        zone.classList.add('drag-over');
      });
      zone.addEventListener('dragleave', () => {
        zone.classList.remove('drag-over');
      });
      zone.addEventListener('drop', e => {
        e.preventDefault();
        zone.classList.remove('drag-over');
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
          this.loadImage(file, slot);
        }
      });
      input.addEventListener('change', e => {
        const file = e.target.files[0];
        if (file) {
          this.loadImage(file, slot);
          input.value = '';
        }
      });

      // Focus tracking for paste
      zone.setAttribute('tabindex', '0');
      zone.addEventListener('focus', () => {
        this.focusedSlot = slot;
      });
    });

    // Capture buttons
    document.querySelectorAll('.btn-capture').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const slot = btn.dataset.slot;
        this.captureTab(slot, btn);
      });
    });

    // Download buttons (per slot)
    document.querySelectorAll('.btn-download').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        this.downloadImage(btn.dataset.slot);
      });
    });

    // Remove buttons (per slot)
    document.querySelectorAll('.btn-remove').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        this.removeImage(btn.dataset.slot);
      });
    });

    // Paste
    document.addEventListener('paste', e => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            const slot = this.images.before ? 'after' : this.focusedSlot;
            this.loadImage(file, slot);
          }
          break;
        }
      }
    });

    // Mode tabs
    this.modeTabs.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.setMode(tab.dataset.mode);
      });
    });

    // Threshold slider
    this.thresholdSlider.addEventListener('input', e => {
      this.threshold = parseInt(e.target.value);
      this.thresholdValue.textContent = this.threshold;
      this.render();
    });

    // Opacity slider
    this.opacitySlider.addEventListener('input', e => {
      this.opacity = parseInt(e.target.value);
      this.opacityValue.textContent = this.opacity;
      this.render();
    });

    // Blend mode
    this.controls.querySelectorAll('.blend-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.controls.querySelectorAll('.blend-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.blendMode = btn.dataset.blend;
        this.render();
      });
    });

    // Zoom
    this.canvasContainer.addEventListener('wheel', e => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      this.setZoom(this.zoom + delta, e.offsetX, e.offsetY);
    });

    // Pan / Slider drag
    this.canvasContainer.addEventListener('mousedown', e => {
      if (this.mode === 'slider') {
        this.isDraggingSlider = true;
        const rect = this.canvasContainer.getBoundingClientRect();
        this.sliderPos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        this.render();
        this.updateSliderLine();
        return;
      }
      this.isPanning = true;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.canvasContainer.style.cursor = 'grabbing';
    });

    document.addEventListener('mousemove', e => {
      if (this.isDraggingSlider) {
        const rect = this.canvasContainer.getBoundingClientRect();
        this.sliderPos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        this.render();
        this.updateSliderLine();
        return;
      }
      if (!this.isPanning) return;
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.panX += dx;
      this.panY += dy;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.applyTransform();
    });

    document.addEventListener('mouseup', () => {
      this.isPanning = false;
      this.isDraggingSlider = false;
      this.canvasContainer.style.cursor = 'grab';
    });

    // Slider line direct drag
    this.sliderLine.addEventListener('mousedown', e => {
      e.stopPropagation();
      this.isDraggingSlider = true;
    });

    // Zoom reset
    this.zoomReset.addEventListener('click', () => {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.applyTransform();
      this.zoomLevel.textContent = '100%';
    });

    // Offset inputs
    this.offsetXInput.addEventListener('change', () => {
      this.offsetX = parseInt(this.offsetXInput.value) || 0;
      this.render();
    });
    this.offsetYInput.addEventListener('change', () => {
      this.offsetY = parseInt(this.offsetYInput.value) || 0;
      this.render();
    });

    // Nudge buttons
    document.querySelectorAll('.btn-nudge').forEach(btn => {
      btn.addEventListener('click', () => {
        const axis = btn.dataset.axis;
        const dir = parseInt(btn.dataset.dir);
        if (axis === 'x') {
          this.offsetX += dir;
          this.offsetXInput.value = this.offsetX;
        } else {
          this.offsetY += dir;
          this.offsetYInput.value = this.offsetY;
        }
        this.render();
      });
    });

    // Offset reset
    this.offsetResetBtn.addEventListener('click', () => {
      this.offsetX = 0;
      this.offsetY = 0;
      this.offsetXInput.value = 0;
      this.offsetYInput.value = 0;
      this.render();
    });

    // Expand (popup -> full page)
    if (this.expandBtn) {
      this.expandBtn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ type: 'openFullPage' });
        window.close();
      });
    }

    // Download
    this.downloadBtn.addEventListener('click', () => this.downloadResult());

    // Clear
    this.clearBtn.addEventListener('click', () => this.clearAll());
  }

  async captureTab(slot, btn) {
    btn.classList.add('capturing');
    try {
      const response = await chrome.runtime.sendMessage({ type: 'captureTab' });
      if (response.success) {
        this.loadImageFromDataUrl(response.dataUrl, slot);
      } else {
        alert(response.error || 'キャプチャに失敗しました');
      }
    } catch (e) {
      alert('キャプチャに失敗しました: ' + e.message);
    } finally {
      btn.classList.remove('capturing');
    }
  }

  loadImageFromDataUrl(dataUrl, slot) {
    const img = new Image();
    img.onload = () => {
      this.images[slot] = img;
      this.showPreview(slot, img);
      this.saveImage(slot, dataUrl);
      this.checkReady();
    };
    img.src = dataUrl;
  }

  get storage() {
    return typeof chrome !== 'undefined' && chrome.storage?.local;
  }

  saveImage(slot, dataUrl) {
    this.storage?.set({ [`${slot}Image`]: dataUrl });
  }

  restoreImages() {
    this.storage?.get(['beforeImage', 'afterImage'], result => {
      if (result.beforeImage) {
        this.loadImageFromDataUrl(result.beforeImage, 'before');
      }
      if (result.afterImage) {
        this.loadImageFromDataUrl(result.afterImage, 'after');
      }
    });
  }

  loadImage(file, slot) {
    const reader = new FileReader();
    reader.onload = e => {
      this.loadImageFromDataUrl(e.target.result, slot);
    };
    reader.readAsDataURL(file);
  }

  showPreview(slot, img) {
    const zone = this.dropZones[slot];
    const canvas = zone.querySelector('.preview-canvas');
    const info = zone.querySelector('.image-info');
    const ctx = canvas.getContext('2d');

    const maxW = zone.clientWidth;
    const maxH = zone.clientHeight || 120;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    canvas.width = maxW;
    canvas.height = maxH;
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, (maxW - w) / 2, (maxH - h) / 2, w, h);

    info.textContent = `${img.width} x ${img.height}`;
    zone.classList.add('has-image');
  }

  checkReady() {
    if (!this.images.before || !this.images.after) return;

    // Size warning
    const b = this.images.before;
    const a = this.images.after;
    this.sizeWarning.hidden = (b.width === a.width && b.height === a.height);

    // Show UI
    this.modeTabs.hidden = false;
    this.controls.hidden = false;
    this.resultArea.hidden = false;
    this.downloadBtn.disabled = false;

    // Setup canvas
    this.canvasWidth = Math.min(b.width, a.width);
    this.canvasHeight = Math.min(b.height, a.height);
    this.resultCanvas.width = this.canvasWidth;
    this.resultCanvas.height = this.canvasHeight;

    this.setMode(this.mode);
  }

  setMode(mode) {
    this.mode = mode;

    // Update tabs
    this.modeTabs.querySelectorAll('.tab').forEach(t => {
      t.classList.toggle('active', t.dataset.mode === mode);
    });

    // Show/hide controls
    this.diffControls.hidden = mode !== 'diff';
    this.overlayControls.hidden = mode !== 'overlay';
    this.sliderLine.hidden = mode !== 'slider';

    // Reset pan/zoom when switching
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.applyTransform();
    this.zoomLevel.textContent = '100%';

    this.render();
    if (mode === 'slider') {
      this.updateSliderLine();
    }
  }

  render() {
    if (!this.images.before || !this.images.after) return;

    switch (this.mode) {
      case 'diff': this.renderPixelDiff(); break;
      case 'slider': this.renderSlider(); break;
      case 'overlay': this.renderOverlay(); break;
    }
  }

  renderPixelDiff() {
    const w = this.canvasWidth;
    const h = this.canvasHeight;
    const ctx = this.ctx;

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = w;
    tempCanvas.height = h;
    const tempCtx = tempCanvas.getContext('2d');

    tempCtx.drawImage(this.images.before, 0, 0, w, h);
    const beforeData = tempCtx.getImageData(0, 0, w, h);

    tempCtx.clearRect(0, 0, w, h);
    tempCtx.drawImage(this.images.after, this.offsetX, this.offsetY, w, h);
    const afterData = tempCtx.getImageData(0, 0, w, h);

    const output = ctx.createImageData(w, h);
    const bp = beforeData.data;
    const ap = afterData.data;
    const op = output.data;

    let diffCount = 0;
    const totalPixels = w * h;

    for (let i = 0; i < bp.length; i += 4) {
      const dr = Math.abs(bp[i] - ap[i]);
      const dg = Math.abs(bp[i + 1] - ap[i + 1]);
      const db = Math.abs(bp[i + 2] - ap[i + 2]);
      const diff = (dr + dg + db) / 3;

      if (diff > this.threshold) {
        op[i] = 255;
        op[i + 1] = 50;
        op[i + 2] = 50;
        op[i + 3] = 200;
        diffCount++;
      } else {
        op[i] = bp[i] * 0.3;
        op[i + 1] = bp[i + 1] * 0.3;
        op[i + 2] = bp[i + 2] * 0.3;
        op[i + 3] = 255;
      }
    }

    ctx.putImageData(output, 0, 0);

    const percent = ((diffCount / totalPixels) * 100).toFixed(2);
    this.diffPercent.textContent = `差分: ${percent}%`;
  }

  renderSlider() {
    const w = this.canvasWidth;
    const h = this.canvasHeight;
    const ctx = this.ctx;
    const splitX = Math.round(w * this.sliderPos);

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    ctx.drawImage(this.images.before, 0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, w - splitX, h);
    ctx.clip();
    ctx.drawImage(this.images.after, this.offsetX, this.offsetY, w, h);
    ctx.restore();

    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, h);
    ctx.stroke();
  }

  renderOverlay() {
    const w = this.canvasWidth;
    const h = this.canvasHeight;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, w, h);

    if (this.blendMode === 'difference') {
      ctx.drawImage(this.images.before, 0, 0, w, h);
      ctx.globalCompositeOperation = 'difference';
      ctx.drawImage(this.images.after, this.offsetX, this.offsetY, w, h);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      ctx.drawImage(this.images.before, 0, 0, w, h);
      ctx.globalAlpha = this.opacity / 100;
      ctx.drawImage(this.images.after, this.offsetX, this.offsetY, w, h);
      ctx.globalAlpha = 1;
    }
  }

  updateSliderLine() {
    if (this.mode !== 'slider') return;
    const canvasRect = this.resultCanvas.getBoundingClientRect();
    const containerRect = this.canvasContainer.getBoundingClientRect();
    const canvasLeft = canvasRect.left - containerRect.left;
    const canvasWidth = canvasRect.width;
    const x = canvasLeft + canvasWidth * this.sliderPos;
    this.sliderLine.style.left = `${x}px`;
  }

  isNearSlider(offsetX) {
    if (this.mode !== 'slider') return false;
    const canvasRect = this.resultCanvas.getBoundingClientRect();
    const containerRect = this.canvasContainer.getBoundingClientRect();
    const canvasLeft = canvasRect.left - containerRect.left;
    const canvasWidth = canvasRect.width;
    const sliderX = canvasLeft + canvasWidth * this.sliderPos;
    return Math.abs(offsetX - sliderX) < 15;
  }

  setZoom(newZoom, pivotX, pivotY) {
    const clampedZoom = Math.max(0.1, Math.min(10, newZoom));
    const ratio = clampedZoom / this.zoom;
    this.panX = pivotX - ratio * (pivotX - this.panX);
    this.panY = pivotY - ratio * (pivotY - this.panY);
    this.zoom = clampedZoom;
    this.applyTransform();
    this.zoomLevel.textContent = `${Math.round(this.zoom * 100)}%`;
    if (this.mode === 'slider') {
      this.updateSliderLine();
    }
  }

  applyTransform() {
    this.resultCanvas.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
    this.resultCanvas.style.transformOrigin = '0 0';
  }

  downloadResult() {
    const link = document.createElement('a');
    link.download = `diff-${this.mode}-${Date.now()}.png`;
    link.href = this.resultCanvas.toDataURL('image/png');
    link.click();
  }

  downloadImage(slot) {
    const img = this.images[slot];
    if (!img) return;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    const link = document.createElement('a');
    link.download = `${slot}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  removeImage(slot) {
    this.images[slot] = null;
    const zone = this.dropZones[slot];
    zone.classList.remove('has-image');
    const canvas = zone.querySelector('.preview-canvas');
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    this.storage?.remove(`${slot}Image`);
    this.hideResult();
  }

  hideResult() {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.offsetX = 0;
    this.offsetY = 0;
    this.offsetXInput.value = 0;
    this.offsetYInput.value = 0;
    this.modeTabs.hidden = true;
    this.controls.hidden = true;
    this.resultArea.hidden = true;
    this.sizeWarning.hidden = true;
    this.downloadBtn.disabled = true;
    this.diffPercent.textContent = '';
    this.ctx.clearRect(0, 0, this.resultCanvas.width, this.resultCanvas.height);
  }

  clearAll() {
    // Keep before, clear after and result
    this.images.after = null;
    const zone = this.dropZones.after;
    zone.classList.remove('has-image');
    const canvas = zone.querySelector('.preview-canvas');
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    this.storage?.remove('afterImage');
    this.hideResult();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new ImageDiffChecker();
});
