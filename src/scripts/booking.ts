// Opens the Calendly calendar over the page. The dialog is made on the first click and removed when it
// closes, so a visitor who never books never talks to Calendly. A name and an address already typed
// into the contact form are carried over.

function open(link: HTMLAnchorElement): void {
  const url = new URL(link.href);
  // Black on white. Calendly mixes its own tints from these, and on a dark ground or with the accent they
  // clash: brown days, a peach hour beside an orange button, white fields. This set stays grey throughout,
  // and it still fits if the plan ends and Calendly falls back to its own light colours.
  const look = {
    embed_domain: location.hostname,
    embed_type: 'Inline',
    hide_event_type_details: '1',
    background_color: 'ffffff',
    text_color: '111111',
    primary_color: '111111',
  };
  for (const [key, value] of Object.entries(look)) url.searchParams.set(key, value);
  for (const key of ['name', 'email']) {
    const typed = document.querySelector<HTMLInputElement>(`[data-contact] input[name="${key}"]`)?.value.trim();
    if (typed) url.searchParams.set(key, typed);
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'booking';
  dialog.setAttribute('aria-label', 'Book a call');
  dialog.setAttribute('data-lenis-prevent', '');
  const title = document.createElement('h2');
  title.textContent = 'Book a call';
  const wait = document.createElement('p');
  wait.textContent = 'Opening the calendar';
  const frame = document.createElement('iframe');
  frame.src = url.href;
  frame.title = 'Pick a time in Calendly';
  frame.addEventListener('load', () => wait.remove());
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close the calendar');
  close.addEventListener('click', () => dialog.close());
  const panel = document.createElement('div');
  panel.append(title, close, wait, frame);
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
