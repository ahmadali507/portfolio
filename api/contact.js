// The one piece of this site that runs on a server: it takes a message from the contact form and
// emails it to Ahmad through Resend. Vercel serves this file at /api/contact beside the static pages.
//
// Settings live in the Vercel project, never in the repository:
//   RESEND_API_KEY  required; without it the form offers the visitor's own email app instead
//   CONTACT_TO      optional; where messages go
//   CONTACT_FROM    optional; the sender, on a domain verified in Resend. It must not be an address Ahmad
//                   replies from in Gmail, or Gmail takes the message for his own and ignores Reply-To.
//
// Nothing is stored. The visitor can only ever write to CONTACT_TO, so it cannot be used to send mail
// to anyone else.

const TO = process.env.CONTACT_TO || 'ahmad.ali.000507@gmail.com';
// The address on the site. It forwards to the same inbox.
const PUBLIC = 'contact@ahmadalishahid.dev';
const FROM = process.env.CONTACT_FROM || 'Ahmad Ali website <website@ahmadalishahid.dev>';
const LIMIT = { name: 100, email: 200, message: 5000 };
const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/;

// A light brake on repeats. Each server instance keeps its own count, which is enough for a form.
const WINDOW = 10 * 60 * 1000;
const MOST = 5;
const seen = new Map();

function tooMany(ip) {
  const now = Date.now();
  if (seen.size > 500) seen.clear();
  const times = (seen.get(ip) ?? []).filter((t) => now - t < WINDOW);
  times.push(now);
  seen.set(ip, times);
  return times.length > MOST;
}

/** JSON for the script on the page, a small readable page when the form is sent without JavaScript. */
function reply(request, status, code, text) {
  const headers = { 'Cache-Control': 'no-store' };
  if ((request.headers.get('accept') ?? '').includes('application/json')) {
    return Response.json({ ok: status === 200, code }, { status, headers });
  }
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Contact</title><body style="margin:0;display:grid;min-height:100vh;place-content:center;padding:2rem;background:#000;color:#fff;font:1.25rem/1.5 system-ui"><p>${text}</p><p><a style="color:#ffb224" href="/contact/">Back to the contact page</a></p>`;
  return new Response(page, { status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

const field = (data, key) => {
  const value = data.get(key);
  return typeof value === 'string' ? value.trim() : '';
};

export async function POST(request) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const origin = request.headers.get('origin');
  if (origin && host && (!URL.canParse(origin) || new URL(origin).host !== host)) {
    return reply(request, 403, 'origin', 'This form only works from the site itself.');
  }
  if (Number(request.headers.get('content-length') ?? 0) > 40000) {
    return reply(request, 413, 'long', 'That message is too long to send from here.');
  }

  let data;
  try {
    data = await request.formData();
  } catch {
    return reply(request, 400, 'fields', 'The form did not arrive in one piece. Please try again.');
  }
  const done = () => reply(request, 200, 'sent', 'Thank you. Your message is on its way to me.');
  // People never see this field. Whatever fills it in is told all is well and sent nowhere.
  if (field(data, 'website')) return done();

  const name = field(data, 'name').replace(/\s+/g, ' ');
  const email = field(data, 'email');
  const message = field(data, 'message');
  if (!name || !message || !EMAIL.test(email) || name.length > LIMIT.name || email.length > LIMIT.email || message.length > LIMIT.message) {
    return reply(request, 400, 'fields', 'Please give a name, a working email address, and a message.');
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) return reply(request, 503, 'setup', `The form cannot send right now. Please write to ${PUBLIC}.`);

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (tooMany(ip)) return reply(request, 429, 'often', 'That is a lot of messages in a short time. Please wait ten minutes.');

  try {
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [TO],
        reply_to: email,
        subject: `Portfolio message from ${name}`,
        text: `${message}\n\n${name}\n${email}`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (sent.ok) return done();
    // The status is enough to find the cause in Resend; the visitor's words stay out of the logs.
    console.error('contact: Resend answered', sent.status);
  } catch (error) {
    console.error('contact: Resend did not answer', error instanceof Error ? error.name : '');
  }
  return reply(request, 502, 'mail', `The message could not be sent. Please write to ${PUBLIC}.`);
}
