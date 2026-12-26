// Opens the Calendly calendar over the page. The dialog is made on the first click and removed when it
// closes, so a visitor who never books never talks to Calendly. A name and an address already typed
// into the contact form are carried over.

function open(link: HTMLAnchorElement): void {
  const url = new URL(link.href);
  // Calendly applies the colours on its paid plans and ignores them on the free one.
  url.searchParams.set('background_color', '0d0d0d');
  url.searchParams.set('text_color', 'ffffff');
  url.searchParams.set('primary_color', 'ffb224');
  for (const key of ['name', 'email']) {
    const typed = document.querySelector<HTMLInputElement>(`[data-contact] input[name="${key}"]`)?.value.trim();
    if (typed) url.searchParams.set(key, typed);
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'booking';
  dialog.setAttribute('aria-label', 'Book a call');
  dialog.setAttribute('data-lenis-prevent', '');
  const wait = document.createElement('p');
  wait.textContent = 'Opening the calendar';
  const frame = document.createElement('iframe');
  frame.src = url.href;
  frame.title = 'Pick a time in Calendly';
  frame.addEventListener('load', () => wait.remove());
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';
  close.addEventListener('click', () => dialog.close());
  const panel = document.createElement('div');
  panel.append(close, wait, frame);
  dialog.append(panel);
  // A click beside the calendar closes it too.
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  dialog.addEventListener('close', () => {
    dialog.remove();
    link.focus({ preventScroll: true });
  });
  document.body.append(dialog);
  dialog.showModal();
}

document.addEventListener('click', (event) => {
  const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('[data-book]');
  // A click meant for a new tab stays a normal link.
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open(link);
});
