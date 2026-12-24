// The contact form, sent without leaving the page. If the server cannot send, the visitor gets a link
// that opens their own email app with everything they wrote already in it.

function mount(): void {
  for (const root of document.querySelectorAll<HTMLElement>('[data-contact]:not([data-ready])')) {
    const form = root.querySelector('form');
    const say = root.querySelector<HTMLElement>('[data-contact-say]');
    const send = root.querySelector<HTMLButtonElement>('[data-contact-send]');
    const sent = root.querySelector<HTMLElement>('[data-contact-sent]');
    if (!form || !say || !send || !sent) continue;
    root.dataset.ready = '';
    const label = send.textContent;
    let busy = false;

    const byEmail = (data: FormData): void => {
      const text = (key: string): string => String(data.get(key) ?? '').trim();
      const link = document.createElement('a');
      const body = `${text('message')}\n\n${text('name')}\n${text('email')}`;
      link.href = `mailto:${root.dataset.mail ?? ''}?subject=${encodeURIComponent(`Message from ${text('name')}`)}&body=${encodeURIComponent(body)}`;
      link.textContent = 'Open it in your email app';
      say.replaceChildren('I could not send this from here, but your message is safe. ', link, ' and press send.');
    };

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (busy) return;
      const data = new FormData(form);
      busy = true;
      send.setAttribute('aria-disabled', 'true');
      send.textContent = 'Sending';
      say.replaceChildren();
      void fetch(form.action, {
        method: 'POST',
        body: new URLSearchParams([...data].map(([key, value]) => [key, String(value)])),
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      })
        .then((answer) => {
          if (answer.ok) {
            const name = String(data.get('name') ?? '').trim();
            root.querySelector('[data-contact-name]')!.textContent = name ? `, ${name}` : '';
            root.querySelector('[data-contact-to]')!.textContent = String(data.get('email') ?? '');
            form.reset();
            form.hidden = true;
            sent.hidden = false;
            sent.focus({ preventScroll: true });
          } else if (answer.status === 400) say.textContent = 'Please check your name, your email address, and your message.';
          else if (answer.status === 429) say.textContent = 'That is a lot of messages in a short time. Please wait ten minutes.';
          else byEmail(data);
        })
        .catch(() => byEmail(data))
        .finally(() => {
          busy = false;
          send.removeAttribute('aria-disabled');
          send.textContent = label;
        });
    });
    root.querySelector('[data-contact-again]')?.addEventListener('click', () => {
      sent.hidden = true;
      form.hidden = false;
      form.querySelector('input')?.focus();
    });
  }
}

document.addEventListener('astro:page-load', mount);
mount();
