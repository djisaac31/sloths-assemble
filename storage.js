const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function assertRenderDisk(directory, mountInfo) {
  const mountPoints = mountInfo.split('\n').map(line => line.split(' ')[4])
    .filter(Boolean).map(value => value.replace(/\\([0-7]{3})/g, (_, code) => String.fromCharCode(parseInt(code, 8))));
  if (!directory || directory === '/' || !mountPoints.includes(directory)) {
    throw new Error('Persistent disk unavailable. Attach a Render disk and set DATA_DIR to its exact mount path (for example /var/data).');
  }
}

function dataDirectory(env, defaultDirectory) {
  if (env.RENDER !== 'true') return env.DATA_DIR || defaultDirectory;
  if (!env.DATA_DIR || !path.isAbsolute(env.DATA_DIR)) {
    throw new Error('Set DATA_DIR to the existing Render persistent disk mount path before deploying.');
  }
  const directory = path.resolve(env.DATA_DIR);
  assertRenderDisk(directory, fs.readFileSync('/proc/self/mountinfo', 'utf8'));
  fs.accessSync(directory, fs.constants.R_OK | fs.constants.W_OK);
  return directory;
}

function writeJson(file, value) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  const handle = fs.openSync(temporary, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(handle, JSON.stringify(value) + '\n');
      fs.fsyncSync(handle);
    } finally { fs.closeSync(handle); }
    fs.renameSync(temporary, file);
  } catch (error) {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    throw error;
  }
}

module.exports = { assertRenderDisk, dataDirectory, writeJson };
