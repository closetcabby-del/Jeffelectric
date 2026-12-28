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
        (total > MAX_UPLOAD_BYTES ? ' Photos will be re-encoded and resized if needed before sending.' : '') : 'No photos selected.';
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
  async function preparePhotos(files) {
    if (!files.length) return [];
    try {
      if (typeof window.jePreparePrivatePhotos !== 'function') throw new Error('Photo privacy preparation unavailable');
      return await window.jePreparePrivatePhotos(files, MAX_UPLOAD_BYTES, (i,n) =>
        show('Preparing photo ' + i + ' of ' + n + '…'));
    } catch (_) {
      const error = new Error('We could not prepare one or more photos. Remove unreadable photos or choose smaller JPG, PNG or WebP files. Your answers are still here.');
      error.name = 'PhotoPreparationError';
      throw error;
    }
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
    if (preferred.value === 'Text message') lines.push('Website contact: service-related SMS requested; notice v2026-12-27; no marketing consent.');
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
