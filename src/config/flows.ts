// Diagrams for projects that have no approved screenshots. They stand on the project's screens in
// place of a picture (components/Screens.astro, engine/world/Screens.ts) and say how one part of the
// product works, in the words of its own entry in src/content/projects. They are drawings, not
// screenshots, and carry no numbers beyond the facts in that entry (DESIGN.md, honesty rule).

export interface FlowColumn {
  /** Small heading over the column, or empty. */
  head: string;
  nodes: readonly string[];
  /** The column the diagram is about: drawn in the accent, and where the light goes. */
  key?: boolean;
}

export interface Flow {
  label: string;
  title: string;
  columns: readonly FlowColumn[];
}

export const FLOWS: Record<string, readonly Flow[]> = {
  taxlens: [
    {
      label: 'The scraper',
      title: 'A scraper that keeps the record current',
      columns: [
        { head: 'Public sources', nodes: ['Source 1', 'Source 2', 'Source 3', 'Source 4', 'Source 5'] },
        { head: 'Every hour', nodes: ['Read', 'Remove duplicates', 'Update'], key: true },
        { head: 'Open to anyone', nodes: ['Public dashboard'] },
      ],
    },
    {
      label: 'The comparison',
      title: 'Two questions, one screen',
      columns: [
        { head: 'Chosen by the visitor', nodes: ['Date range'] },
        { head: 'Asked in parallel', nodes: ['Tax and contributors', 'Budgets and spending'], key: true },
        { head: 'Shown together', nodes: ['One comparison'] },
      ],
    },
  ],
};
