// Reviews on the home page. Nothing here is invented.
//
// The first card is the client story published on the OnePercent Technologies site (name, role,
// figure, and quote as shown there, read on 2026-11-23). The other cards are lines from the same
// client's recorded endorsement (Drive: OnePercent folder, Testimonials), transcribed from the
// automatic captions and corrected only where a word was plainly misheard. Those lines must be
// checked against the recording before launch; see docs/CONTENT.md, row "Endorsement".
//
// The second story on the agency site is left out on purpose: its project falls under the content
// rule in CLAUDE.md (rule 1), and it has no quote.

export interface Review {
  /** The large word or figure at the top of the card. */
  stat: string;
  /** One short line under it. */
  cap: string;
  text: string;
  name: string;
  role: string;
}

const SAMUEL = { name: 'Samuel Rosario', role: 'Upwork client since 2014' } as const;

export const REVIEWS: readonly Review[] = [
  {
    stat: '1%',
    cap: 'of the 70+ contractors hired in 14 years',
    text: 'We have invested over $100,000 developing projects with more than 70 different contractors, and we believe Ahmad ranks in our 1%.',
    ...SAMUEL,
  },
  { stat: 'Knowledge', cap: 'Reason one of five', text: "He's very knowledgeable about modern technology.", ...SAMUEL },
  {
    stat: 'Honesty',
    cap: 'Reason two of five',
    text: "When he doesn't have the answer, he lets you know, but he goes out there to find it.",
    ...SAMUEL,
  },
  { stat: 'Learning', cap: 'Reason three of five', text: "He's constantly in learning mode.", ...SAMUEL },
  { stat: 'Available', cap: 'Reason four of five', text: "He's always available. He's always there for us.", ...SAMUEL },
  {
    stat: 'Work ethic',
    cap: 'Reason five of five',
    text: "His work ethic is unparalleled. He's into accomplishing the work objective, regardless of money.",
    ...SAMUEL,
  },
  {
    stat: 'Tech lead',
    cap: 'In closing',
    text: 'We deeply appreciate his work. I plan on keeping him as our tech lead for years to come.',
    ...SAMUEL,
  },
];

/** True until Ahmad has checked the video lines against the recording. Shows one flag in the section. */
export const REVIEWS_UNVERIFIED = true;

/**
 * Every written review on the Upwork profile, from Ahmad's export of 2026-11-27. Each job below was
 * rated 5.0. The words are the clients' own; only two misspellings are corrected ("knowlegeable",
 * "curios") and sentence capitals added. Upwork does not show who wrote a review, so the client is
 * named only where the profile names them: one job is Samuel's (Ahmad's review of him on the
 * same job names him). `cap` describes the job; the job titles on Upwork are the clients'.
 */
const UPWORK = 'Upwork client';

export const UPWORK_REVIEWS: readonly Review[] = [
  {
    stat: 'Seldom found',
    cap: '5.0 on Upwork',
    text: 'Ahmad has qualities seldom found in the business. He is driven by a sense of pride and responsibility for his work and relationship with client that we have not found with nobody else here. On top of that, Ahmad is very knowledgeable, intellectually curious and dedicated. He was always on time and his communication is sharp and clear. We consider him a great find and intent on using him for all other projects.',
    name: 'Samuel Rosario',
    role: UPWORK,
  },
  {
    stat: 'Above average',
    cap: '5.0 on Upwork',
    text: 'Ahmad keeps performing above average for us. Always available, ahead of the curve and with timely an easy solutions for every problem in the road. We are very happy with his performance and very highly recommend him.',
    name: UPWORK,
    role: 'Stripe automation',
  },
  {
    stat: 'Results',
    cap: '5.0 on Upwork',
    text: 'Ahmad is very knowledgeable and results oriented. Always available and a clear communicator. It is always satisfying to work with him.',
    name: UPWORK,
    role: 'PR media list',
  },
  {
    stat: 'Available',
    cap: '5.0 on Upwork',
    text: 'Ahmad is very knowledgeable and always available, and ready to learn',
    name: UPWORK,
    role: 'PR media list in the app',
  },
  {
    stat: '100%',
    cap: '5.0 on Upwork',
    text: 'Highly recommend. Great work completed. 100% recommendation.',
    name: UPWORK,
    role: 'Consulting website',
  },
  {
    stat: 'Skilled',
    cap: '5.0 on Upwork',
    text: 'Really hard and skilled worker. Thank you very much for your work on my project and best of luck in the future.',
    name: UPWORK,
    role: 'Lovable project',
  },
];
