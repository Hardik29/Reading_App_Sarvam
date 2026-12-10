// Small p5.brush helpers and shape point lists shared by the birds, leaves and surprises.
// Uses: the global `brush` (p5.brush).
// Adds: AR.WORLD (world sizes; PAN_MAX = how far the backdrop may pan), AR.TURN_MS (one page turn), and AR.paint = { washShape, strokeLine, circlePts, blobPts }.
window.AR = window.AR || {};
(() => {
  // World units: the stage is BOTTOM high; GROUND is the line Father Brown stands on (x = W / 2); a page turn walks STEP.
  const WORLD = { W: 600, GROUND: 535, BOTTOM: 560, STEP: 150, PAN_MAX: 300 };
  AR.WORLD = WORLD;
  AR.TURN_MS = 650;   // one page turn: the flip, the walk and the scene fade all take this long (times 1.6 at bedtime)

  // Flat, solid colour (no watercolour) for small figures, so they read clearly.
  function washShape(points, color) {
    brush.noStroke();
    brush.noFill();
    brush.wash(color, 255);
    brush.beginShape(0);
    for (const [x, y] of points) brush.vertex(x, y);
    brush.endShape(true);
    brush.noWash();
  }

  function strokeLine(name, color, weight, x1, y1, x2, y2) {
    brush.set(name, color, weight);
    brush.line(x1, y1, x2, y2);
    brush.noStroke();
  }

  function circlePts(cx, cy, r) {
    const pts = [];
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 14) pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    return pts;
  }

  function blobPts(cx, cy, rx, ry) {
    const pts = [];
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
      const bump = a > Math.PI ? 1 + 0.35 * Math.abs(Math.sin(a * 3)) : 0.6; // bumpy top, flat base
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry * bump]);
    }
    return pts;
  }

  AR.paint = { washShape, strokeLine, circlePts, blobPts };
})();
