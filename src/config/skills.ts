// The skills section on the home page: five roles Ahmad named on 2026-11-27, one per turn of the
// cube. Each role carries a few short specialities and the technologies behind them, as names
// rather than prose. Nine of those names are set on the cube, one per tile. Every item comes from a source recorded in docs/CONTENT.md (row "Skills"):
// the Stack and Builds rows, the stacks of the project entries in src/content/projects, the CV,
// and the Upwork profile export of 2026-11-27. Nothing is added from memory, and no client is named.

export interface SkillRole {
  id: string;
  role: string;
  /** Three or four short specialities, a few words each. */
  skills: readonly string[];
  /** Technology names, most specific first. */
  tech: readonly string[];
  /** The ones drawn in the accent: the signature tools of the role. */
  keys: readonly string[];
  /**
   * The nine on the face of the cube, row by row from the top left. Each is a name from `tech`;
   * a line break splits a long one over two lines. The first of `keys` found here is the amber tile.
   */
  cube: readonly string[];
}

/** The name on a cube tile without its line break, as it appears in `tech`. */
export const tileName = (tile: string): string => tile.replace('\n', ' ');

export const SKILLS: readonly SkillRole[] = [
  {
    id: 'software',
    role: 'Software Engineer',
    skills: ['Full-stack SaaS products', 'Payments end to end', 'Real-time applications', 'Collaborative editors'],
    tech: [
      'TypeScript',
      'Next.js 15',
      'React',
      'Node.js',
      'Python',
      'FastAPI',
      'Express',
      'Flask',
      'Bun',
      'GraphQL',
      'Socket.IO',
      'Tailwind CSS',
      'shadcn/ui',
      'TanStack Query',
      'Framer Motion',
      'Lexical',
      'Liveblocks',
      'Stripe',
      'Stripe Connect',
      'Payoneer',
      'RazorPay',
      'Clerk',
      'Sentry',
    ],
    keys: ['TypeScript', 'Next.js 15', 'Stripe'],
    cube: ['TypeScript', 'React', 'Node.js', 'Python', 'Next.js 15', 'FastAPI', 'GraphQL', 'Socket.IO', 'Stripe'],
  },
  {
    id: 'architect',
    role: 'Systems Architect',
    skills: ['Multi-tenant architecture', 'Row Level Security', 'Resumable job pipelines', 'Idempotent payments'],
    tech: [
      'PostgreSQL',
      'Supabase',
      'Row Level Security',
      'Edge Functions',
      'Supabase Realtime',
      'pgvector',
      'Hybrid search',
      'MongoDB',
      'Firestore',
      'Redis',
      'BullMQ',
      'Google Cloud Tasks',
      'Event-driven queues',
      'Webhooks',
      'WebSockets',
      'Secret Manager',
      'Supabase Auth',
      'Clerk',
    ],
    keys: ['PostgreSQL', 'Supabase', 'pgvector'],
    cube: ['Redis', 'BullMQ', 'MongoDB', 'Supabase', 'PostgreSQL', 'pgvector', 'Edge\nFunctions', 'WebSockets', 'Row Level\nSecurity'],
  },
  {
    id: 'mobile',
    role: 'Mobile Application Developer',
    skills: ['iOS and Android from one codebase', 'Beta launches', 'Security hardening', 'Live video and voice'],
    tech: [
      'React Native',
      'Expo',
      'TypeScript',
      'Zustand',
      'Supabase',
      'Firebase',
      'REST APIs',
      'WordPress content',
      'WebRTC',
      'STUN',
      'iOS',
      'Android',
      'Web from the same code',
    ],
    keys: ['React Native', 'Expo'],
    cube: ['iOS', 'Android', 'TypeScript', 'Zustand', 'React\nNative', 'Expo', 'WebRTC', 'Firebase', 'Supabase'],
  },
  {
    id: 'devops',
    role: 'DevOps Engineer',
    skills: ['Containers and CI/CD', 'Serverless pipelines', 'Production logging', 'Cloud access security'],
    tech: [
      'Docker',
      'GitHub Actions',
      'Vercel',
      'AWS EC2',
      'Google Cloud Run',
      'Cloud Functions',
      'Cloud Tasks',
      'Cloud Scheduler',
      'Secret Manager',
      'BigQuery',
      'Cloudflare',
      'Render',
      'Fly.io',
      'Sentry',
      'Environment management',
      'Latency and token logging',
    ],
    keys: ['Docker', 'Google Cloud Run', 'GitHub Actions'],
    cube: ['Vercel', 'AWS EC2', 'Cloudflare', 'GitHub\nActions', 'Docker', 'Google\nCloud Run', 'Sentry', 'BigQuery', 'Cloud\nScheduler'],
  },
  {
    id: 'ai',
    role: 'AI & Infrastructure Engineer',
    skills: ['RAG and document Q&A', 'Multi-model pipelines', 'Voice agents and telephony', 'Data pipelines and automation'],
    tech: [
      'OpenAI API',
      'Anthropic Claude',
      'Google Gemini',
      'LangChain',
      'Pinecone',
      'FAISS',
      'pgvector',
      'Multi-agent systems',
      'ElevenLabs',
      'Vapi',
      'Twilio',
      'Telnyx',
      'Answering machine detection',
      'WebRTC',
      'Speech recognition',
      'VoIP',
      'BigQuery',
      'Scrapy',
      'Airtable',
      'n8n',
      'Make',
      'Zapier',
    ],
    keys: ['LangChain', 'BigQuery', 'ElevenLabs'],
    cube: ['OpenAI API', 'Anthropic\nClaude', 'Pinecone', 'Vapi', 'LangChain', 'ElevenLabs', 'Twilio', 'BigQuery', 'n8n'],
  },
];
