// The experience line on the home page and, with more detail, on the About page, oldest first. Facts come from docs/CONTENT.md (rows
// "Experience"), which records their source: Ahmad's CV, his brief of 2026-11-23, and his Upwork
// profile export of 2026-11-27. A period with
// a `flag` shows a visible marker and fails prelaunch until the date is confirmed.

export interface Stint {
  id: string;
  when: { value: string; flag: string | null };
  org: string;
  role: string;
  /** One or two short sentences. The page stays light on purpose. */
  summary: string;
  /** Figures shown under the summary, exactly as the source states them. */
  stats?: readonly { value: string; label: string }[];
  /** What the work was, in the terms of docs/CONTENT.md. Shown on the About page only. */
  work: readonly string[];
  /** Project slugs shown as links. Each renders only while the project itself may render. */
  projects?: readonly string[];
}

export const EXPERIENCE: readonly Stint[] = [
  {
    id: 'upwork',
    // Dates and figures from the Upwork profile, as Ahmad exported it on 2026-11-27.
    when: { value: 'June 2024 to now', flag: null },
    org: 'Upwork',
    role: 'Freelance engineer',
    summary: 'Where it started. One brief at a time, shipped alone. Top Rated.',
    stats: [
      { value: '100%', label: 'Job Success' },
      { value: '$20K+', label: 'Earned' },
      { value: '18', label: 'Jobs' },
      { value: '816', label: 'Hours' },
    ],
    work: ['RAG chatbots, AI agents, and document question answering', 'First versions of products in MERN, Next.js, and React Native', 'Ingestion pipelines, n8n automation, and Docker deployments'],
    // Both are in the portfolio on the profile.
    projects: ['prepify', 'shocodoc'],
  },
  {
    id: 'doerz',
    when: { value: 'June 2024 to September 2025', flag: null },
    org: 'Doerz',
    role: 'AI and full-stack engineer',
    summary: 'Fourteen months inside a product team, building AI services real users depend on.',
    work: ['FastAPI and Python services', 'Document ingestion and retrieval, on the OpenAI and Claude APIs with LangChain', 'AWS EC2 with Docker, and production logging', 'GraphQL and React Native features'],
  },
  {
    id: 'onepercent',
    // Ahmad asked on 2026-12-24 for no dates or figures here.
    when: { value: 'Now', flag: null },
    org: 'OnePercent',
    role: 'Co-founder',
    summary: 'The freelance practice, turned into an agency. Clients in the US, the UK, and the Middle East.',
    work: ['A multi-tenant knowledge base on Next.js and PostgreSQL, with pgvector and hybrid search', 'Multi-tenant dashboards with live streaming', 'Access security on Google Cloud'],
  },
];
