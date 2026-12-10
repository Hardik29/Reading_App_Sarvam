// Small p5.brush helpers and shape point lists shared by the feelings and surprises.
// Uses: the global `brush` (p5.brush).
// Adds: AR.WORLD (world sizes; PAN_MAX = how far the backdrop may pan), AR.TURN_MS (one page turn), and AR.paint = { washShape, strokeLine, strokeCurve, circlePts, blobPts },
// and two brushes: "paint" (solid, tapered) and "mist" (wide, thin paint).
window.AR = window.AR || {};
(() => {
  // World units: the stage is BOTTOM high; GROUND is the line Father Brown stands on (x = W / 2); a page turn walks STEP.
  const WORLD = { W: 600, GROUND: 535, BOTTOM: 560, STEP: 150, PAN_MAX: 300 };
  AR.WORLD = WORLD;
  AR.TURN_MS = 650;   // one page turn: the flip, the walk and the scene fade all take this long (times 1.6 at bedtime)

  // The built-in pens leave single pixels on a phone; these two leave brush marks. A weight of 1 is about 3 units wide.
  brush.add("paint", { type: "default", weight: 1.5, scatter: 0.75, sharpness: 0.9, grain: 2, opacity: 230, spacing: 0.15, pressure: [0.7, 1.2, 0.6], noise: 0 });
  brush.add("mist", { type: "default", weight: 2.2, scatter: 2.2, sharpness: 0.8, grain: 2, opacity: 42, spacing: 0.2, pressure: [0.6, 1.2, 0.6], noise: 0 });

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

  // A smooth stroke through points [x, y] or [x, y, pressure].
  function strokeCurve(name, color, weight, points) {
    brush.set(name, color, weight);
    brush.spline(points, 0.6);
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

  AR.paint = { washShape, strokeLine, strokeCurve, circlePts, blobPts };
})();
