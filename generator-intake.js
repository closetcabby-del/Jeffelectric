/* Generator intake: initialize as soon as the form is parsed.
 * Keep Forminit's existing endpoint/field names and only confirm after a receipt.
 */
(() => {
  'use strict';
  const form = document.querySelector('form[data-forminit="generator-intake"]');
  if (!form) return;

  const button = form.querySelector('button[type="submit"]');
  const status = form.querySelector('[data-form-status]');
  const name = form.elements.namedItem('fi-sender-fullName');
  const address = form.elements.namedItem('fi-text-serviceAddress');
  const phone = form.elements.namedItem('fi-phone-phoneNumber');
  const email = form.elements.namedItem('fi-sender-email');
  const preferred = form.elements.namedItem('fi-select-preferredContact');
  const photos = form.querySelector('input[type="file"]');
  const message = form.elements.namedItem('fi-text-message');
  const photoStatus = form.querySelector('[data-photo-status]');
  const photoList = form.querySelector('[data-photo-list]');
  const MAX_PHOTOS = 20;
  const MAX_UPLOAD_BYTES = 20_000_000;
  const MAX_ORIGINAL_BYTES = 35_000_000;
  let selectedPhotos = [];
  let pending = false;

  const show = text => { status.textContent = text; };
  const digits = () => phone.value.replace(/\D/g, '');
  function validatePhone() {
    const value = digits();
    phone.setCustomValidity(!phone.value.trim() || value.length === 10 ||
      (value.length === 11 && value.startsWith('1')) ? '' : 'Enter a valid 10-digit US phone number.');
  }
  function validateContact() {
    name.setCustomValidity(name.value && !name.value.trim() ? 'Enter your full name.' : '');
    address.setCustomValidity(address.value && !address.value.trim() ? 'Enter the installation address.' : '');
    email.required = preferred.value === 'Email';
    validatePhone();
  }
  function validatePhotos() {
    const unsupported = selectedPhotos.some(file =>
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
      !(file.type === '' && /\.(jpe?g|png|webp)$/i.test(file.name)));
    const tooLarge = selectedPhotos.some(file => file.size > MAX_ORIGINAL_BYTES);
    photos.setCustomValidity(selectedPhotos.length > MAX_PHOTOS ? 'Choose no more than 20 photos. Remove extras below.' :
      unsupported ? 'Only JPG, PNG and WebP photos are supported. Remove incompatible files below.' :
      tooLarge ? 'Each original photo must be 35 MB or less. Remove oversized photos below.' : '');
    return photos.validity.valid;
  }
  function renderPhotos() {
    const valid = validatePhotos();
    const total = selectedPhotos.reduce((sum, file) => sum + file.size, 0);
    photoStatus.textContent = !valid ? photos.validationMessage :
      selectedPhotos.length ? selectedPhotos.length + ' of 20 photos selected (' + (total / 1_000_000).toFixed(1) + ' MB).' +
        (total > MAX_UPLOAD_BYTES ? ' Larger photos will be resized before sending.' : '') : 'No photos selected.';
    photoList.replaceChildren();
    photoList.hidden = selectedPhotos.length === 0;
    selectedPhotos.forEach((file, index) => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = file.name;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + file.name);
      remove.disabled = pending;
      remove.addEventListener('click', () => {
        if (pending) return;
        selectedPhotos.splice(index, 1);
        renderPhotos();
      });
      row.append(label, remove);
      photoList.append(row);
    });
  }
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(file);
      const cleanup = () => URL.revokeObjectURL(url);
      image.onload = () => { cleanup(); resolve(image); };
      image.onerror = () => { cleanup(); reject(new Error('Image could not be opened')); };
      image.src = url;
    });
  }
  async function resizePhoto(file, budget) {
    if (file.size <= budget) return file;
    const image = await loadImage(file);
    const canvas = document.createElement('canvas');
    try {
      const context = canvas.getContext('2d');
      if (!context || !image.naturalWidth || !image.naturalHeight) throw new Error('Image unavailable');
      let maxSide = 2560;
      let quality = 0.9;
      for (let attempt = 0; attempt < 8; attempt++) {
        const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size > 0 && blob.type === 'image/jpeg' && blob.size <= budget) {
          return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', {type:'image/jpeg', lastModified:file.lastModified});
        }
        if (quality > 0.72) quality -= 0.09;
        else { maxSide = Math.round(maxSide * 0.82); quality = 0.86; }
      }
      throw new Error('Unable to resize within upload budget');
    } finally {
      canvas.width = canvas.height = 0;
    }
  }
  async function preparePhotos(files) {
    const total = files.reduce((sum, file) => sum + file.size, 0);
    if (total <= MAX_UPLOAD_BYTES) return files;
    // Preserve small originals; allocate the remaining bytes evenly to larger photos.
    let budget = Math.floor(MAX_UPLOAD_BYTES / files.length);
    const small = files.filter(file => file.size <= budget);
    budget = Math.floor((MAX_UPLOAD_BYTES - small.reduce((sum, file) => sum + file.size, 0)) / (files.length - small.length));
    const output = [];
    for (let index = 0; index < files.length; index++) {
      show('Preparing photo ' + (index + 1) + ' of ' + files.length + '…');
      try { output.push(await resizePhoto(files[index], budget)); }
      catch {
        const error = new Error('We could not prepare photo "' + files[index].name + '". Remove it or choose a smaller JPG, PNG or WebP. Your answers and other photos are still here.');
        error.name = 'PhotoPreparationError';
        throw error;
      }
    }
    if (output.reduce((sum, file) => sum + file.size, 0) > MAX_UPLOAD_BYTES) {
      const error = new Error('Photos exceed the 20 MB upload limit after resizing. Remove a few photos and try again.');
      error.name = 'PhotoPreparationError';
      throw error;
    }
    return output;
  }

  form.addEventListener('input', () => { if (!pending) validateContact(); });
  preferred.addEventListener('change', validateContact);
  photos.addEventListener('change', () => {
    if (pending) return;
    // Selecting another batch adds photos instead of replacing earlier camera/library picks.
    for (const file of photos.files) {
      if (!selectedPhotos.some(previous => previous.name === file.name && previous.size === file.size &&
          previous.lastModified === file.lastModified && previous.type === file.type)) selectedPhotos.push(file);
    }
    photos.value = '';
    renderPhotos();
    show('');
  });
  form.addEventListener('invalid', event => {
    if (!pending) {
      const field = event.target;
      const label = field.labels?.[0]?.firstChild?.textContent?.trim() || 'Required field';
      show(label + ': ' + field.validationMessage);
    }
  }, true);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending) return;
    validateContact();
    validatePhotos();
    if (!form.reportValidity()) return;

    const lines = ['WHOLE-HOME GENERATOR QUESTIONNAIRE — Customer intake',
      'Submitted from dedicated generator questionnaire.'];
    for (const el of form.querySelectorAll('[data-question]')) {
      if (el.value.trim()) lines.push(el.dataset.question + ': ' + el.value.trim());
    }
    message.value = lines.join('\n');

    const data = new FormData(form);
    const number = digits();
    data.set(phone.name, number.length === 10 ? '+1' + number : '+' + number);
    data.set(name.name, name.value.trim());
    data.set(address.name, address.value.trim());
    data.delete(photos.name);
    const files = [...selectedPhotos];
    if (!data.get(email.name)) data.delete(email.name);
    if (!data.get('fi-select-preferredLanguage')) data.delete('fi-select-preferredLanguage');

    window.JeffLeadAttribution?.attach(data, form);

    pending = true;
    button.disabled = true;
    button.textContent = 'Sending questionnaire…';
    form.setAttribute('aria-busy', 'true');
    photos.disabled = true;
    renderPhotos();
    show('Preparing your questionnaire. Please leave this page open.');

    const controller = new AbortController();
    let timeout;
    let receipt;
    try {
      const prepared = await preparePhotos(files);
      for (const photo of prepared) data.append(photos.name, photo, photo.name);
      show('Sending your questionnaire. Please leave this page open.');
      timeout = setTimeout(() => controller.abort(), 120000);
      const response = await fetch(form.action, {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        signal: controller.signal
      });
      let result;
      try { result = await response.json(); } catch { /* A non-JSON response is not a receipt. */ }
      if (!response.ok || result?.success !== true || !result.submission?.hashId) {
        if (response.status === 413) {
          show('Photos are too large. Remove some photos and try again.');
        } else if (response.status === 429) {
          show('The form service is receiving too many requests. Please wait a moment before retrying or call (346) 398-4485.');
        } else {
          show('We could not confirm receipt of your questionnaire. Your answers are still here. Please call (346) 398-4485 if the issue continues.');
        }
        return;
      }
      receipt = result.submission.hashId;
    } catch (error) {
      show(error.name === 'PhotoPreparationError' ? error.message : error.name === 'AbortError'
        ? 'The request timed out, and we could not confirm receipt. Your answers are still here. Please call (346) 398-4485 before sending again.'
        : 'We could not connect to the form service. Your answers are still here. Check your connection or call (346) 398-4485.');
      return;
    } finally {
      clearTimeout(timeout);
      if (!receipt) {
        pending = false;
        button.disabled = false;
        button.textContent = 'Send generator questionnaire';
        form.removeAttribute('aria-busy');
        photos.disabled = false;
        renderPhotos();
      }
    }

    try { window.jeffTrackLead?.(); } catch { /* Tracking must not block confirmation. */ }
    const confirmation = document.createElement('div');
    confirmation.className = 'success';
    confirmation.tabIndex = -1;
    confirmation.setAttribute('role', 'status');
    const title = document.createElement('h2');
    title.textContent = 'Questionnaire received';
    const detail = document.createElement('p');
    detail.textContent = 'Thank you. Jeff Electric will review your answers and get in touch.';
    confirmation.append(title, detail);
    form.replaceWith(confirmation);
    confirmation.focus();
  });

  validateContact();
  renderPhotos();
  show('');
  button.disabled = false;
})();
