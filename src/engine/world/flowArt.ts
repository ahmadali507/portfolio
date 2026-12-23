import type { Flow } from '../../config/flows';
import { FLOW_H, FLOW_W } from '../../lib/screens';

/**
 * Draws a diagram onto a canvas for a screen that has no screenshot: columns of named boxes joined
 * by lines, the key column in the accent. Waits for the site's fonts first.
 */
export async function drawFlow(flow: Flow): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = FLOW_W;
  canvas.height = FLOW_H;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  await Promise.all([
    document.fonts.load('700 48px "Syne"').catch(() => undefined),
    document.fonts.load('700 28px "Public Sans"').catch(() => undefined),
    document.fonts.load('400 22px "Public Sans"').catch(() => undefined),
  ]);

  g.fillStyle = '#0d0e10';
  g.fillRect(0, 0, FLOW_W, FLOW_H);
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.font = '700 52px "Syne"';
  g.fillText(flow.title, 72, 96);

  const n = flow.columns.length;
  const band = (FLOW_W * 0.92) / n;
  const left = FLOW_W * 0.04;
  const top = 236;
  const bottom = FLOW_H - 44;
  const boxW = band * 0.78;
  const boxH = 84;
  const mid = (top + bottom) / 2;
  const colX = (c: number): number => left + band * c + (band - boxW) / 2;
  const rowY = (c: number, r: number): number => {
    const count = flow.columns[c]!.nodes.length;
    const step = Math.min(106, (bottom - top) / Math.max(1, count));
    return mid + (r - (count - 1) / 2) * step;
  };

  // Lines first, so the boxes sit on their ends.
  g.lineWidth = 2.5;
  for (let c = 0; c < n - 1; c++) {
    const a = flow.columns[c]!;
    const b = flow.columns[c + 1]!;
    for (let i = 0; i < a.nodes.length; i++) {
      for (let j = 0; j < b.nodes.length; j++) {
        const x0 = colX(c) + boxW;
        const x1 = colX(c + 1);
        const y0 = rowY(c, i);
        const y1 = rowY(c + 1, j);
        g.strokeStyle = a.key || b.key ? 'rgba(255, 178, 36, 0.5)' : 'rgba(255, 255, 255, 0.24)';
        g.beginPath();
        g.moveTo(x0, y0);
        g.bezierCurveTo((x0 + x1) / 2, y0, (x0 + x1) / 2, y1, x1, y1);
        g.stroke();
      }
    }
  }

  flow.columns.forEach((col, c) => {
    g.font = '400 27px "Public Sans"';
    g.fillStyle = '#a6a6a6';
    g.fillText(col.head, colX(c), top - 34);
    col.nodes.forEach((name, r) => {
      const x = colX(c);
      const y = rowY(c, r) - boxH / 2;
      g.beginPath();
      g.roundRect(x, y, boxW, boxH, 14);
      g.fillStyle = col.key ? '#ffb224' : '#1b1d21';
      g.fill();
      if (!col.key) {
        g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        g.lineWidth = 1.5;
        g.stroke();
      }
      g.fillStyle = col.key ? '#0b0b0c' : '#ffffff';
      let px = 33;
      g.font = `700 ${px}px "Public Sans"`;
      while (g.measureText(name).width > boxW - 44 && px > 16) g.font = `700 ${--px}px "Public Sans"`;
      g.fillText(name, x + 22, y + boxH / 2 + 1);
    });
  });
  return canvas;
}
