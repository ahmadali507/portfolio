// Palettes for the graphic that plays over a project's screenshots on its 3D card and in the preview
// on the work index. Colors are taken from each product's own interface (Drive screenshots, read
// 2026-11-19), then adjusted to sit on the site's dark ground. Indigo and violet primaries are
// swapped for blue or amber, per DESIGN.md bans. A project without screenshots has no entry.

export interface Palette {
  /** Two-word kind printed on the card. */
  kind: string;
  bg: string;
  bg2: string;
  panel: string;
  ink: string;
  mute: string;
  acc: string;
  acc2: string;
}

const P = (
  kind: string,
  bg: string,
  bg2: string,
  panel: string,
  ink: string,
  mute: string,
  acc: string,
  acc2: string,
): Palette => ({ kind, bg, bg2, panel, ink, mute, acc, acc2 });

export const PALETTES: Record<string, Palette> = {
  'magicalbook-store': P('AI storybooks', '#f6f0e6', '#e9dfcf', '#fffaf2', '#1f2430', '#8a8478', '#f2994a', '#2f9e74'),
  codesmash: P('Coding battles', '#0a0a0a', '#000000', '#141416', '#ededed', '#5b5b63', '#3b82f6', '#22c55e'),
  shocodoc: P('Live documents', '#0b1120', '#060a14', '#111a2e', '#e2e8f0', '#5b6b86', '#3b82f6', '#93c5fd'),
  menumatch: P('QR menus', '#f4f5f7', '#e6e8ec', '#ffffff', '#111827', '#9aa3b2', '#3b82f6', '#f59e0b'),
  prepify: P('Mock interviews', '#0a0b1e', '#05061a', '#141833', '#e2e8f0', '#5d6790', '#60a5fa', '#f59e0b'),
  echosign: P('Sign to speech', '#ffffff', '#eef1f4', '#f3f4f6', '#111111', '#9ca3af', '#2ee39a', '#111111'),
  hundredpov: P('Live streams', '#0f0f12', '#08080a', '#1c1c21', '#f5f5f5', '#62626b', '#f5b60a', '#e53935'),
  orderlyflow: P('Home app', '#f4f7f9', '#e6ebef', '#ffffff', '#1f2a37', '#8b98a5', '#5b8fa8', '#2f7d6b'),
};

const FALLBACK: Palette = P('Project', '#101418', '#080b0e', '#1a2026', '#e9eef2', '#5d6872', '#2dd4bf', '#f59e0b');

export const paletteFor = (slug: string): Palette => PALETTES[slug] ?? FALLBACK;
