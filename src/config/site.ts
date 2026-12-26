// Single source for identity, contact, and launch switches.
// Facts here must match docs/CONTENT.md. `npm run prelaunch` fails while any
// `placeholder: true`, the surname placeholder, or DRAFT_PREVIEW = true remains.

/** The surname, supplied by Ahmad on 2026-11-21. This is the only place it is set. */
export const SURNAME = 'Ali';

export const FIRST_NAME = 'Ahmad';
export const FULL_NAME = `${FIRST_NAME} ${SURNAME}`;

/**
 * While true, every project in the collection renders, including entries that are
 * not yet approved in docs/CONTENT.md. Local drafts only. Must be false at launch,
 * after which a project renders only when `public: true` and its CONTENT.md row is approved.
 */
export const DRAFT_PREVIEW = true;

export const SITE = {
  /** Production origin, given by Ahmad on 2026-12-24. */
  url: { value: 'https://ahmadalishahid.dev', placeholder: false },
  title: `${FULL_NAME}, software engineer`,
  description:
    'Ahmad is a software engineer and co-founder in Islamabad. He builds SaaS products, mobile apps, AI systems, and automation, and ships them for clients in the US, UK, and Middle East.',
  locale: 'en',
} as const;

export const PERSON = {
  role: 'Software engineer and co-founder',
  location: 'Islamabad, Pakistan',
  education: 'BS Software Engineering, NUST Islamabad, class of 2027',
  company: 'OnePercent Technologies',
  companyLine:
    'Co-founder of OnePercent Technologies, an AI and software agency serving clients in the US, UK, and Middle East.',
  companyRole: 'Leads AI automation and SaaS development.',
  freelance: '38+ projects, 18 of them on Upwork, where he is Top Rated. Started there as a freelancer before co-founding the agency.',
  positioning: 'I build software products end to end and ship them for paying clients.',
} as const;

/**
 * The roles the home hero types out, in order, each after its adverb. Roles supplied by Ahmad on
 * 2026-11-21; the last two come from the Builds row in docs/CONTENT.md. The order matches the 3D
 * objects in engine/world/HeroField.ts.
 */
export const ROLES = [
  { adv: 'Thoughtfully', role: 'Software Engineer' },
  { adv: 'Practically', role: 'AI & LLM Engineer' },
  { adv: 'Fluently', role: 'Web & Mobile App Developer' },
  { adv: 'Reliably', role: 'Cloud Solutions Architect' },
  { adv: 'Thoroughly', role: 'Full-Stack SaaS Developer' },
  { adv: 'Quietly', role: 'Automation Engineer' },
] as const;

export interface ContactHandle {
  label: string;
  handle: string;
  href: string;
  placeholder: boolean;
}

/** Contact handles, supplied by Ahmad for the site on 2026-12-24, the email address on 2026-12-26 (docs/CONTENT.md, row "Contact"). */
export const CONTACT: readonly ContactHandle[] = [
  { label: 'Email', handle: 'contact@ahmadalishahid.dev', href: 'mailto:contact@ahmadalishahid.dev', placeholder: false },
  { label: 'Phone', handle: '+92 329 7601402', href: 'tel:+923297601402', placeholder: false },
  { label: 'GitHub', handle: 'github.com/ahmadali507', href: 'https://github.com/ahmadali507', placeholder: false },
  { label: 'LinkedIn', handle: 'linkedin.com/in/ahmad-ali-shahid-22a5602b1', href: 'https://www.linkedin.com/in/ahmad-ali-shahid-22a5602b1', placeholder: false },
  { label: 'Upwork', handle: 'upwork.com/freelancers/~0114ef753317b334f4', href: 'https://www.upwork.com/freelancers/~0114ef753317b334f4', placeholder: false },
];

/**
 * The Calendly page for booking a call. Every "Book a call" button hides while this is empty.
 */
export const BOOKING: { url: string } = { url: 'https://calendly.com/ahmad-ali-000507/30min' };

export const NAV = [
  { label: 'Work', href: '/work/' },
  { label: 'About', href: '/about/' },
  { label: 'Estimate', href: '/estimate/' },
  { label: 'Contact', href: '/contact/' },
] as const;
