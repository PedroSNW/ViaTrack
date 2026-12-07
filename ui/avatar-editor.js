
export function setupAvatar(dialog, store) {
  const photoCanvas = dialog.querySelector('canvas');
  const fileInput = dialog.querySelector('[type=file]');
  const controls = dialog.querySelector('.crop-controls');
  const status = dialog.querySelector('[role=status]');
  const zoom = dialog.querySelector('[name=zoom]');
  const axisX = dialog.querySelector('[name=offset-x]');
  const axisY = dialog.querySelector('[name=offset-y]');
  const commit = dialog.querySelector('[data-save-photo]');
  let bitmap;
  let drag;
  let selection = 0;
  function draw() {
    if (!bitmap) return;
    const size = photoCanvas.width;
    const scale = size / Math.min(bitmap.width,bitmap.height) * Number(zoom.value);
    const width = bitmap.width * scale, height = bitmap.height * scale;
    const x = (size-width) * (100 + Number(axisX.value)) / 200;
    const y = (size-height) * (100 + Number(axisY.value)) / 200;
    const context = photoCanvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0,0,size,size);
    context.drawImage(bitmap,x,y,width,height);
  }
  async function load() {
    const revision = ++selection;
    bitmap?.close();
    bitmap = null;
    controls.hidden = true;
    commit.disabled = true;
    const file = fileInput.files[0];
    if (!file) return;
    status.textContent = '';
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error();
      const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer());
      const png = [137,80,78,71,13,10,26,10].every((byte,index) => bytes[index] === byte);
      const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      const webp = String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP';
      if (!png && !jpeg && !webp) throw new Error();
      const image = await createImageBitmap(file);
      if (revision !== selection) { image.close(); return; }
      bitmap = image;
      zoom.value = 1;
      axisX.value = axisY.value = 0;
      controls.hidden = false;
      commit.disabled = false;
      draw();
    } catch {
      if (revision === selection) status.textContent = 'Escolha uma imagem JPEG, PNG ou WebP válida de até 5 MB.';
    }
  }
  fileInput.onchange = load;
  controls.oninput = draw;
  photoCanvas.onpointerdown = event => {
    drag = { x:event.clientX, y:event.clientY, offsetX:Number(axisX.value), offsetY:Number(axisY.value) };
    photoCanvas.setPointerCapture(event.pointerId);
  };
  photoCanvas.onpointermove = event => {
    if (!drag) return;
    axisX.value = Math.min(100, Math.max(-100, drag.offsetX - (event.clientX-drag.x)*1.3));
    axisY.value = Math.min(100, Math.max(-100, drag.offsetY - (event.clientY-drag.y)*1.3));
    draw();
  };
  photoCanvas.onpointerup = photoCanvas.onpointercancel = () => { drag = null; };
  dialog.addEventListener('close',() => {
    ++selection;
    bitmap?.close();
    bitmap = null;
    fileInput.value = '';
    controls.hidden = true;
    status.textContent = '';
    commit.disabled = true;
  });
  let busy = false;
  dialog.addEventListener('cancel',event => { if (busy) event.preventDefault(); });
  dialog.querySelector('[data-close-photo]').onclick = () => dialog.close();
  commit.onclick = async () => {
    if (!bitmap || busy) return;
    busy = true;
    const inputs = [...dialog.querySelectorAll('button,input')];
    inputs.forEach(input => input.disabled = true);
    status.textContent = 'Salvando foto…';
    try {
      const blob = await new Promise(resolve => photoCanvas.toBlob(resolve,'image/jpeg',.86));
      if (!blob) throw new Error();
      await store.setAvatar(blob);
      dialog.close();
      dialog.dispatchEvent(new Event('photo-saved'));
    } catch {
      status.textContent = 'Não foi possível salvar a foto. Tente novamente.';
    } finally {
      busy = false;
      inputs.forEach(input => input.disabled = false);
      commit.disabled = !bitmap;
    }
  };
}

