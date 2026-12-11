import { varieties } from './world-data.mjs?v=49';

const masks = ['#80563f', '#523b47', '#4c5435', '#3c5962', '#654628', '#593657', '#4e4e6f', '#294a43'];
const ornaments = [
  [[6, 2, 1, 3], [7, 0, 2, 4]],
  [[4, 2, 2, 3], [10, 2, 2, 3], [7, 3, 2, 2]],
  [[5, 1, 6, 2], [6, 3, 4, 2]],
  [[3, 2, 2, 3], [11, 2, 2, 3]],
  [[6, 1, 4, 1], [6, 2, 1, 2], [9, 2, 1, 2]],
  [[5, 1, 2, 2], [8, 2, 3, 2], [11, 3, 1, 2]],
  [[3, 3, 10, 2], [3, 1, 2, 2], [7, 1, 2, 2], [11, 1, 2, 2]],
  [[6, 1, 4, 4], [4, 2, 2, 2], [10, 2, 2, 2]],
  [[4, 1, 2, 3], [6, 2, 4, 3], [10, 1, 2, 3]],
  [[7, 0, 2, 5], [5, 2, 6, 2]],
  [[5, 1, 5, 2], [7, 3, 4, 2]]
];

export const slothPixels = varieties.map(([, fur], kind) => {
  const pattern = kind % masks.length;
  const ornament = ornaments[Math.floor(kind / masks.length)];
  const mask = masks[pattern];
  const accent = kind === 30 ? '#f0d762' : ['#f9d496', '#9de5d1', '#dfbbff', '#ffd6da'][pattern % 4];
  const accessory = kind === 8 || kind === 16 ? [[7, 0, 2, 5]] :
    kind === 30 ? [[5, 1, 6, 4]] : kind === 7 ? ornaments[6] : ornament;
  const pixels = [
    [2, 13, 12, 2, '#302d30'], [3, 10, 10, 5, fur], [1, 10, 3, 4, fur], [12, 10, 3, 4, fur],
    [2, 6, 12, 5, fur], [4, 4, 8, 8, fur], [5, 5, 6, 7, '#f3d9b2'],
    [4, 6, 8, 4, '#f3d9b2'], [4, 7, 3, 2, mask], [9, 7, 3, 2, mask],
    [5, 7, 1, 1, '#201e23'], [10, 7, 1, 1, '#201e23'],
    [7, 9, 2, 1, mask], [6, 11, 4, 1, mask],
    [7, 13, 2 + pattern % 2, 1, accent],
    [2 + pattern % 3, 12, 1, 2, accent], [12 - pattern % 3, 12, 1, 2, accent],
    ...accessory.map(rect => [...rect, accent])
  ];
  if (pattern >= 4) pixels.push([4 + pattern % 3, 9, 1, 1, accent], [11 - pattern % 3, 9, 1, 1, accent]);
  if (kind === 30) pixels.push([5, 1, 2, 2, '#eb7775'], [9, 3, 2, 2, '#8bf2b2']);
  return pixels;
});
