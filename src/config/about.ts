// The About page's content and the data behind its interactive parts. Facts match docs/CONTENT.md.
import { PERSON } from './site';

/** The three roles in the opening. `object` picks the machine beside them (engine/world/heroRigs.ts). */
export const WHO = [
  {
    title: 'Software engineer',
    object: 4,
    text: [
      'I work on the whole product: web apps on Next.js and Node.js, mobile apps in React Native, cloud infrastructure on AWS and GCP, workflow automation, and AI systems where they earn their place.',
    ],
    verify: '',
  },
  {
    title: 'Co-founder',
    object: 2,
    text: [
      'I started as a freelancer on Upwork, where I reached Top Rated status. I have worked on 38+ projects since, 18 of them there.',
      `That work grew into ${PERSON.company}, an AI and software agency I co-founded. It serves clients in the US, the UK, and the Middle East, and I lead its AI automation and SaaS development.`,
    ],
    verify: '',
  },
  {
    title: 'Student',
    object: 1,
    text: [
      'I am finishing a BS in Software Engineering at NUST in Islamabad, class of 2027.',
      'My next step is deep learning engineering, and the groundwork for it is further down this page.',
    ],
    verify: '',
  },
] as const;

/** One product from the ground up. The order matches the plates in engine/world/ProductStack.ts. */
export const LAYERS = [
  { area: 'Cloud', line: 'The ground it all runs on.', tools: ['AWS', 'GCP'] },
  { area: 'Automation', line: 'The jobs nobody should do by hand.', tools: ['n8n', 'Zapier'] },
  {
    area: 'AI systems',
    line: 'The part that reads, searches, and answers.',
    tools: ['RAG pipelines', 'LLM integrations', 'Multi-agent systems', 'Voice agents'],
  },
  {
    area: 'Full-stack SaaS',
    line: 'Accounts, data, and every screen.',
    tools: ['Next.js', 'React', 'Node.js', 'TypeScript', 'Supabase', 'PostgreSQL'],
  },
  { area: 'Mobile', line: 'The same product, in a pocket.', tools: ['React Native'] },
  { area: 'One product', line: 'A request goes down through all five layers and comes back with an answer.', tools: [] },
] as const;

/**
 * A small satisfiability problem, written as rules for a release. Each rule is a clause: a list of
 * switches, numbered from 1, where a minus sign means "off". At least one of them must be as asked.
 * Exactly one of the 32 settings satisfies all seven.
 */
export const SWITCHES = ['Ship today', 'Write tests', 'Get a review', 'Hide it behind a flag', 'Keep a rollback'] as const;

export const RULES: ReadonlyArray<{ text: string; needs: readonly number[] }> = [
  { text: 'Ship it today, or hide it behind a flag.', needs: [1, 4] },
  { text: 'Nothing ships without tests.', needs: [-1, 2] },
  { text: 'Tests get a review too.', needs: [-2, 3] },
  { text: 'What is reviewed needs no flag.', needs: [-3, -4] },
  { text: 'Nothing ships without a rollback.', needs: [-1, 5] },
  { text: 'A flag is a rollback. Pick one.', needs: [-4, -5] },
  { text: 'Have tests, or have a rollback.', needs: [2, 5] },
];

/** Clocks for the hour finder. The first is home; the others stand in for the regions of the clients. */
export const CLOCKS = [
  { city: 'Islamabad', region: 'Me', zone: 'Asia/Karachi' },
  { city: 'Dubai', region: 'Middle East', zone: 'Asia/Dubai' },
  { city: 'London', region: 'UK', zone: 'Europe/London' },
  { city: 'New York', region: 'US, east', zone: 'America/New_York' },
  { city: 'Los Angeles', region: 'US, west', zone: 'America/Los_Angeles' },
] as const;
