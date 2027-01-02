'use strict';

// Guards a showcase build against publishing another repository's data.
//
//   record <manifest> <record-file>            after the host manifest is generated
//   verify <manifest> <record-file> <endpoint> after the endpoint is built
//
// `verify` fails when the manifest is no longer the file that was recorded,
// which means a build step replaced the host's data before it was bundled.

const crypto = require('crypto');
const fs = require('fs');

function digest(manifestPath) {
  return crypto.createHash('sha256').update(fs.readFileSync(manifestPath)).digest('hex');
}

function record(manifestPath, recordPath) {
  const hash = digest(manifestPath);
  fs.writeFileSync(recordPath, `${hash}\n`);
  return hash;
}

function verify(manifestPath, recordPath, endpoint) {
  if (!fs.existsSync(recordPath)) {
    throw new Error(`${endpoint}: no manifest record at ${recordPath}; run "record" after generating the manifest.`);
  }
  const expected = fs.readFileSync(recordPath, 'utf8').trim();
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`${endpoint}: the host manifest ${manifestPath} was removed during the build.`);
  }
  const actual = digest(manifestPath);
  if (actual !== expected) {
    throw new Error(
      `${endpoint}: the host manifest was replaced during the build, so the bundle would not hold this repository's data. ` +
      `Recorded sha256 ${expected}, found ${actual} in ${manifestPath}.`
    );
  }
  return actual;
}

if (require.main === module) {
  const [mode, manifestPath, recordPath, endpoint = 'showcase'] = process.argv.slice(2);
  try {
    if (mode === 'record' && manifestPath && recordPath) {
      console.log(`Recorded host manifest sha256 ${record(manifestPath, recordPath)}`);
    } else if (mode === 'verify' && manifestPath && recordPath) {
      console.log(`${endpoint}: host manifest unchanged (sha256 ${verify(manifestPath, recordPath, endpoint)})`);
    } else {
      throw new Error('Usage: check-manifest-unchanged.cjs record|verify <manifest> <record-file> [endpoint]');
    }
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}

module.exports = { record, verify };
