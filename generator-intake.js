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
    const files = [...photos.files];
    const tooLarge = files.reduce((total, file) => total + file.size, 0) > 8 * 1024 * 1024;
    const unsupported = files.some(file =>
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
      !(file.type === '' && /\.(jpe?g|png|webp)$/i.test(file.name)));
    photos.setCustomValidity(tooLarge ? 'Choose photos totaling 8 MB or less, or remove them and send the questionnaire without photos.' :
      unsupported ? 'Choose JPG, PNG or WebP photos, or remove them and send the questionnaire without photos.' : '');
  }

  form.addEventListener('input', () => { if (!pending) validateContact(); });
  preferred.addEventListener('change', validateContact);
  photos.addEventListener('change', () => {
    validatePhotos();
    if (!photos.validity.valid) {
      show(photos.validationMessage);
      photos.reportValidity();
    } else if (!pending) show('');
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
    if (!photos.files.length) data.delete(photos.name);
    if (!data.get(email.name)) data.delete(email.name);
    if (!data.get('fi-select-preferredLanguage')) data.delete('fi-select-preferredLanguage');

    pending = true;
    button.disabled = true;
    button.textContent = 'Sending questionnaire…';
    form.setAttribute('aria-busy', 'true');
    show('Sending your questionnaire. Please leave this page open.');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    let receipt;
    try {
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
      show(error.name === 'AbortError'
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
  validatePhotos();
  show('');
  button.disabled = false;
})();
