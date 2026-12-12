const themes = [
  { sky: ['#4e9ec6', '#d2f3df'], ridge: ['#81b5a3', '#53947e'], sun: '#ffefaf', bark: '#624128', stone: '#4d624a', leaf: '#285e43', detail: '#92ba52' },
  { sky: ['#437f91', '#d2ebba'], ridge: ['#80ad8c', '#568b75'], sun: '#fff2ad', bark: '#534130', stone: '#47645b', leaf: '#285844', detail: '#87b968' },
  { sky: ['#121d46', '#8a8fc2'], ridge: ['#646792', '#454d79'], sun: '#e5f4ff', bark: '#414663', stone: '#455877', leaf: '#313958', detail: '#9399d4' },
  { sky: ['#873c65', '#ffd39a'], ridge: ['#ce8672', '#a85e68'], sun: '#fff0bd', bark: '#78463e', stone: '#92624d', leaf: '#683b4e', detail: '#e4a957' }
];

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

export function forestArt(level, width, height) {
  const theme = themes[level];
  const random = seeded(1249 + level);
  const sky = surface(width, height);
  const gradient = sky.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, theme.sky[0]);
  gradient.addColorStop(1, theme.sky[1]);
  sky.fillStyle = gradient;
  sky.fillRect(0, 0, width, height);
  const sun = celestialDisc(theme.sun, false);
  const moon = celestialDisc('#eef1ff', true);
  const stars = surface(width, height + 160);
  for (let i = 0; i < 100; i++) {
    stars.fillStyle = i % 4 ? '#def0ffc0' : '#f8ebce';
    stars.globalAlpha = .3 + random() * .6;
    const size = i % 11 ? 1 : 2;
    stars.fillRect(random() * width, random() * stars.canvas.height, size, size);
  }
  if (level === 2) {
    for (let i = 0; i < 75; i++) {
      sky.globalAlpha = .25 + random() * .6;
      sky.fillRect(random() * width, random() * height * .75, i % 7 ? 1 : 2, i % 7 ? 1 : 2);
    }
  } else {
    sky.fillStyle = '#fff7df';
    for (let i = 0; i < 16; i++) {
      const x = random() * width;
      const y = 18 + random() * height * .52;
      sky.globalAlpha = .12 + random() * .2;
      sky.beginPath();
      sky.ellipse(x, y, 22 + random() * 55, 3 + random() * 6, 0, 0, Math.PI * 2);
      sky.fill();
    }
  }
  sky.globalAlpha = 1;
  for (const [layer, color] of theme.ridge.entries()) {
    sky.fillStyle = color;
    sky.beginPath();
    sky.moveTo(0, height);
    for (let x = 0; x <= width + 15; x += 15) {
      const foothills = Math.sin(x / (43 + 20 * layer) + layer) * 13 + random() * 9;
      sky.lineTo(x, height * (.78 + .13 * layer) + foothills);
    }
    sky.lineTo(width, height);
    sky.fill();
  }

  const nightTop = '#253359';
  const nightSky = surface(width, height);
  nightSky.drawImage(sky.canvas, 0, 0);
  const nightTint = nightSky.createLinearGradient(0, 0, 0, height);
  nightTint.addColorStop(0, nightTop);
  nightTint.addColorStop(.82, '#33476ac4');
  nightTint.addColorStop(1, '#475574ad');
  nightSky.fillStyle = nightTint;
  nightSky.fillRect(0, 0, width, height);

  const mist = surface(width, height * 2).createLinearGradient(0, height, 0, height * 2);
  mist.addColorStop(0, theme.ridge[0] + 'e8');
  mist.addColorStop(.18, theme.ridge[0] + '70');
  mist.addColorStop(.67, theme.ridge[0] + '00');

  const tileSize = 128;
  const texture = (color, mode) => {
    const tile = surface(tileSize, tileSize);
    tile.fillStyle = color;
    tile.fillRect(0, 0, tileSize, tileSize);
    if (mode === 'bark') {
      for (let i = 0; i < 75; i++) {
        const x = random() * tileSize, y = random() * tileSize;
        const length = 11 + random() * 58;
        const bend = random() * 7 - 3.5;
        const groove = offset => {
          tile.beginPath();
          tile.moveTo(x + offset, y);
          tile.bezierCurveTo(x + bend + offset, y + length * .35,
            x - bend + offset, y + length * .7, x + offset, y + length);
          tile.stroke();
        };
        tile.lineWidth = .7 + random() * 1.8;
        tile.strokeStyle = '#1817139c';
        groove(0);
        tile.lineWidth = .6;
        tile.strokeStyle = '#e9c28d58';
        groove(1.7);
      }
    }
    for (let i = 0; i < 410; i++) {
      const x = random() * tileSize, y = random() * tileSize;
      tile.fillStyle = i % 3 ? '#141d2632' : '#ffe5ae35';
      if (mode === 'leaf') {
        tile.fillStyle = i % 4 ? color + 'd0' : theme.detail + 'a0';
        tile.beginPath();
        tile.ellipse(x, y, 2 + random() * 5, 1 + random() * 3, random() * Math.PI, 0, Math.PI * 2);
        tile.fill();
      } else {
        tile.fillRect(x, y, mode === 'bark' ? 1 + random() * 3 : 3 + random() * 13,
          mode === 'bark' ? 5 + random() * 22 : 1 + random() * 4);
      }
    }
    if (mode === 'bark') {
      for (let i = 0; i < 180; i++) {
        const x = random() * tileSize, y = random() * tileSize;
        if (Math.sin(x * .1 + y * .065) + Math.cos(x * .04 - y * .12) < .7) continue;
        tile.fillStyle = i % 3 ? '#47583d8c' : '#9b9b6254';
        tile.beginPath();
        tile.ellipse(x, y, 1 + random() * 3, 2 + random() * 5, .15, 0, Math.PI * 2);
        tile.fill();
      }
    }
    const relief = tile.createLinearGradient(0, 0, 0, tileSize);
    relief.addColorStop(0, '#fff2c43b');
    relief.addColorStop(.54, '#17282e00');
    relief.addColorStop(1, '#121d2766');
    tile.fillStyle = relief;
    tile.fillRect(0, 0, tileSize, tileSize);
    return tile.canvas;
  };
  // Precompute lighting and distance haze for wall columns, which are drawn every frame.
  const lightingSteps = 5;
  const hazeSteps = 5;
  const litTexture = (color, mode) => {
    const source = texture(color, mode);
    const atlas = surface(tileSize * lightingSteps, tileSize * hazeSteps);
    for (let haze = 0; haze < hazeSteps; haze++) {
      for (let light = 0; light < lightingSteps; light++) {
        const x = light * tileSize, y = haze * tileSize;
        atlas.globalAlpha = 1;
        atlas.drawImage(source, x, y);
        atlas.fillStyle = '#171d2b';
        atlas.globalAlpha = .54 * (1 - light / (lightingSteps - 1));
        atlas.fillRect(x, y, tileSize, tileSize);
        atlas.fillStyle = theme.ridge[0];
        atlas.globalAlpha = .83 * haze / (hazeSteps - 1);
        atlas.fillRect(x, y, tileSize, tileSize);
      }
    }
    return atlas.canvas;
  };
  return {
    sky: sky.canvas, skyTop: theme.sky[0], nightSky: nightSky.canvas, nightTop, sun, moon, stars: stars.canvas, bark: litTexture(theme.bark, 'bark'), stone: litTexture(theme.stone, 'stone'),
    leaves: litTexture(theme.leaf, 'leaf'), tileSize, floorMist: mist, lightingSteps, hazeSteps
  };
}

function celestialDisc(color, isMoon) {
  const size = 128;
  const disc = surface(size, size);
  const center = size / 2;
  const radius = isMoon ? 14 : 16;
  const glow = disc.createRadialGradient(center, center, radius, center, center, center);
  glow.addColorStop(0, color + (isMoon ? '68' : 'bd'));
  glow.addColorStop(1, color + '00');
  disc.fillStyle = glow;
  disc.fillRect(0, 0, size, size);
  disc.fillStyle = color;
  disc.beginPath();
  disc.arc(center, center, radius, 0, Math.PI * 2);
  disc.fill();
  if (isMoon) {
    for (const [x, y, radius] of [[-5, -4, 4], [4, 6, 3], [6, -7, 2], [-3, 7, 2]]) {
      disc.fillStyle = '#7d91b96e';
      disc.beginPath();
      disc.arc(center + x, center + y, radius, 0, Math.PI * 2);
      disc.fill();
    }
  }
  return disc.canvas;
}

export function shadedSloth(pixels) {
  const sprite = surface(64, 64);
  sprite.scale(4, 4);
  for (const [x, y, width, height, color] of pixels) {
    sprite.fillStyle = color;
    sprite.fillRect(x, y, width, height);
  }
  sprite.globalCompositeOperation = 'source-atop';
  const form = sprite.createRadialGradient(6, 4, 1, 7, 6, 11);
  form.addColorStop(0, '#fff3cb45');
  form.addColorStop(.46, '#ffffff00');
  form.addColorStop(1, '#101f3c7d');
  sprite.fillStyle = form;
  sprite.fillRect(0, 0, 16, 16);
  return sprite.canvas;
}
