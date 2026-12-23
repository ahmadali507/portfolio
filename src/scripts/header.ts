// The header is carried from page to page as one live element, so its marker can travel across a page
// change. This keeps it telling the truth: which page is current, which section is being read, and
// what is out of reach while the menu is open. It is in the initial bundle, so it stays tiny.

const header = document.querySelector<HTMLElement>('[data-header]');
const now = header?.querySelector<HTMLElement>('[data-now]');
const menu = header?.querySelector<HTMLElement>('[popover]');
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const START = now?.firstElementChild?.innerHTML ?? '';

let shown = START;
/** Rolls the line beside the wordmark to a new one. */
function say(html: string): void {
  if (!now || html === shown) return;
  shown = html;
  const old = now.lastElementChild;
  const next = document.createElement('span');
  // Everything before the last slash is dropped on phones.
  next.innerHTML = html.replace(/^(.+ \/ )/, '<i>$1</i>');
  now.append(next);
  if (still.matches || !old) {
    old?.remove();
    return;
  }
  // A quick scroll can start a second roll before the first ends; only the latest two lines stay.
  while (now.children.length > 2) now.firstElementChild?.remove();
  const roll = { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' } as const;
  next.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], roll);
  old.animate([{ transform: 'none' }, { transform: 'translateY(-110%)' }], roll).onfinish = () => old.remove();
}

/** One line across the window, a little above the middle: the section on it is the one being read. */
let reading: IntersectionObserver | undefined;
function chapters(): void {
  reading?.disconnect();
  let on: Element | null = null;
  reading = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) on = e.target;
        else if (on === e.target) on = null;
      }
      const name = (on as HTMLElement | null)?.dataset.chapter;
      if (name) say(name);
      else if (window.scrollY < window.innerHeight * 0.5) say(START);
    },
    { rootMargin: '-45% 0px -55% 0px' },
  );
  document.querySelectorAll('[data-chapter]').forEach((el) => reading?.observe(el));
}

function current(): void {
  const path = location.pathname;
  header?.querySelectorAll('a').forEach((a) => {
    const to = new URL(a.href).pathname;
    const here = to === '/' || /^\/work\/./.test(to) ? path === to : path.startsWith(to);
    if (here) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

menu?.addEventListener('toggle', (e) => {
  const open = (e as ToggleEvent).newState === 'open';
  // The page behind is covered, so the keyboard and the wheel leave it alone.
  document.querySelectorAll('main, footer, .skip-link').forEach((el) => el.toggleAttribute('inert', open));
  header?.toggleAttribute('data-lenis-prevent', open);
});

// ---------- the lens: the page behind the rim of the glass is bent, as a thick curved edge bends it ----------
// Only Chromium runs an SVG filter behind an element, and the others do not say so, hence the check
// for its own API. The map says how far to look for each pixel: red across, blue down, grey for none.
const glass = header?.querySelector<HTMLElement>('[data-glass]');
if (glass && 'userAgentData' in navigator) {
  const holder = document.createElement('div');
  holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  holder.innerHTML =
    '<svg width="0" height="0"><filter id="site-lens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage x="0" y="0" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="-46" xChannelSelector="R" yChannelSelector="B"/></filter></svg>';
  glass.append(holder);
  const image = holder.querySelector('feImage');
  new ResizeObserver(() => {
    const w = glass.offsetWidth;
    const h = glass.offsetHeight;
    const r = h / 2;
    const map = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="r"><stop stop-color="#000"/><stop offset="1" stop-color="red"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><path d="M0 0h${w}v${h}H0z" fill="url(#r)"/><path d="M0 0h${w}v${h}H0z" fill="url(#b)" style="mix-blend-mode:screen"/><rect x="9" y="9" width="${w - 18}" height="${h - 18}" rx="${r - 9}" fill="#808080" style="filter:blur(7px)"/></svg>`;
    image?.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(map)}`);
    image?.setAttribute('width', String(w));
    image?.setAttribute('height', String(h));
  }).observe(glass);
  glass.style.backdropFilter = 'url(#site-lens) blur(4px) brightness(0.68) saturate(1.5)';
}

// The header is its own layer only while pages change.
document.addEventListener('astro:before-preparation', () => {
  if (header) header.style.viewTransitionName = 'site-header';
});
document.addEventListener('astro:before-swap', (e) => {
  const clear = (): void => {
    if (header) header.style.viewTransitionName = '';
  };
  void e.viewTransition.finished.then(clear, clear);
});

document.addEventListener('astro:after-swap', () => {
  menu?.hidePopover?.();
  say(START);
  current();
});
document.addEventListener('astro:page-load', chapters);
if (document.readyState !== 'loading') chapters();
