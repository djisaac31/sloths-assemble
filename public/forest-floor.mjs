import { terrainAt, terrainColors } from './biome-challenges.mjs';

const forestColors = ['#687a4e', '#4b6a51', '#51586b', '#90704f'];
const tileSize = 128;
const mask = tileSize - 1;

function grain(x, y) {
  const hash = Math.imul(x ^ Math.imul(y, 173), 0x45d9f3b);
  return ((hash ^ (hash >>> 16)) & 255) / 255;
}

function texture(color) {
  const rgb = color.slice(1).match(/../g).map(channel => Number.parseInt(channel, 16));
  const result = new Uint32Array(tileSize * tileSize);
  const bytes = new Uint8ClampedArray(result.buffer);
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const patch = Math.sin(x * Math.PI / 32 + Math.sin(y * Math.PI / 32));
      const softness = Math.sin(y * Math.PI / 32 + patch * 2) * patch;
      const detail = grain(x, y);
      const brightness = .88 + softness * .09 + detail * .21 + (detail > .98 ? .22 : 0);
      const offset = (y * tileSize + x) * 4;
      for (let channel = 0; channel < 3; channel++) bytes[offset + channel] = rgb[channel] * brightness;
      bytes[offset + 3] = 255;
    }
  }
  return result;
}

const terrainNames = Object.keys(terrainColors);
const floorTextures = Object.values(terrainColors).map(texture);

export function createForestFloor(width, height) {
  const surface = document.createElement('canvas');
  surface.width = Math.ceil(width / 2);
  surface.height = Math.ceil(height / 2);
  const context = surface.getContext('2d', { alpha: false });
  const image = context.createImageData(surface.width, surface.height);
  const pixels = new Uint32Array(image.data.buffer);
  let terrain, colors, size;
  return {
    load(level, mapSize, practice) {
      size = mapSize;
      colors = [texture(forestColors[level]), ...floorTextures];
      terrain = [0, 2500].map(time => Uint8Array.from({ length: size * size }, (_, i) =>
        practice ? 0 : terrainNames.indexOf(terrainAt(level, i % size, Math.floor(i / size), time)) + 1));
    },
    draw(ctx, position, cosine, sine, focal, eyeHeight, horizon, now) {
      const tiles = terrain[now % 3600 < 2000 ? 0 : 1];
      const rows = Math.ceil((height - horizon) / 2);
      for (let y = 0, index = 0; y < rows; y++) {
        const depth = focal * eyeHeight / (y * 2 + 1);
        const step = depth / focal;
        let worldX = position.x + depth * cosine + sine * width / 2 * step;
        let worldY = position.y + depth * sine - cosine * width / 2 * step;
        const dx = -sine * step * 2;
        const dy = cosine * step * 2;
        for (let x = 0; x < surface.width; x++, index++) {
          const tileX = Math.floor(worldX), tileY = Math.floor(worldY);
          const terrainIndex = tileX >= 0 && tileX < size && tileY >= 0 && tileY < size ?
            tiles[tileY * size + tileX] : 0;
          const u = Math.floor(worldX * tileSize / 3) & mask;
          const v = Math.floor(worldY * tileSize / 3) & mask;
          pixels[index] = colors[terrainIndex][v * tileSize + u];
          worldX += dx;
          worldY += dy;
        }
      }
      context.putImageData(image, 0, 0, 0, 0, surface.width, rows);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(surface, 0, 0, surface.width, rows, 0, horizon, width, rows * 2);
    }
  };
}
