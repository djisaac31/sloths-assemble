const faces = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
const shade = [.68, .84, .93, .76, 1.13, .86];
const outfits = [
  { coat: [45, 122, 94], trim: [224, 172, 87], skin: [185, 132, 98], boots: [51, 52, 48], width: .43 },
  { coat: [99, 73, 145], trim: [106, 192, 229], skin: [229, 174, 136], boots: [44, 49, 74], width: .35 }
];

export function drawPlayerModel(ctx, peer, viewer, projection, depths, stride) {
  const { cosine, sine, focal, horizon, eyeHeight, width, distance } = projection;
  const outfit = outfits[peer.avatar] ?? outfits[0];
  const direction = peer.angle ?? 0;
  const forwardX = Math.cos(direction), forwardY = Math.sin(direction);
  const parts = [
    [0, 0, .63, outfit.width, .25, .48, outfit.coat],
    [0, -.16, .64, .31, .12, .32, outfit.boots],
    [0, .136, .54, outfit.width, .026, .085, outfit.trim],
    [0, .02, 1.01, .28, .26, .29, outfit.skin],
    [0, .02, 1.17, .34, .31, peer.avatar === 1 ? .17 : .11, outfit.coat],
    [0, .035, 1.13, peer.avatar === 1 ? .35 : .43, .39, .037, outfit.trim]
  ];
  for (const side of [-1, 1]) {
    const swing = stride * side;
    parts.push([side * (outfit.width / 2 + .066), -swing, .66, .13, .16, .39, outfit.coat],
      [side * (outfit.width / 2 + .066), -swing, .43, .11, .13, .11, outfit.skin],
      [side * .103, swing, .23, .16, .18, .4, outfit.boots],
      [side * .103, swing + .037, .065, .18, .25, .13, outfit.boots],
      [side * .063, .154, 1.023, .034, .014, .029, [42, 33, 38]]);
  }
  const polygons = [];
  for (const [x, y, z, w, d, h, color] of parts) {
    const localX = [x - w / 2, x + w / 2], localY = [y - d / 2, y + d / 2];
    const corners = [[0,0],[1,0],[1,1],[0,1]];
    const points = [z - h / 2, z + h / 2].flatMap(height => corners.map(([u, v]) => {
      const dx = peer.x - viewer.x - localX[u] * forwardY + localY[v] * forwardX;
      const dy = peer.y - viewer.y + localX[u] * forwardX + localY[v] * forwardY;
      const depth = dx * cosine + dy * sine;
      return { x: width / 2 + (dy * cosine - dx * sine) * focal / Math.max(.09, depth),
        y: horizon + (eyeHeight - height) * focal / Math.max(.09, depth), depth };
    }));
    for (const [index, face] of faces.entries()) {
      const vertices = face.map(vertex => points[vertex]);
      if (vertices.some(point => point.depth <= .09)) continue;
      polygons.push({ vertices, depth: vertices.reduce((sum, point) => sum + point.depth, 0) / 4,
        color: 'rgb(' + color.map(value => Math.min(255, Math.round(value * shade[index]))).join(',') + ')' });
    }
  }
  if (!polygons.length) return;
  const projected = polygons.flatMap(polygon => polygon.vertices.map(point => point.x));
  const left = Math.max(0, Math.floor(Math.min(...projected)));
  const right = Math.min(width, Math.ceil(Math.max(...projected)));
  ctx.save();
  ctx.beginPath();
  for (let x = left; x < right; x++) if (depths[x] > distance - .12) ctx.rect(x, 0, 1, ctx.canvas.height);
  ctx.clip();
  ctx.globalAlpha = Math.max(.25, 1 - distance * .035);
  polygons.sort((a, b) => b.depth - a.depth);
  for (const { vertices, color } of polygons) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(vertices[0].x, vertices[0].y);
    for (const vertex of vertices.slice(1)) ctx.lineTo(vertex.x, vertex.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
