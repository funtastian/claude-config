// Fixture "deploy": writes a marker file per stage so a check can see which stages ran.
const fs = require('node:fs');
const path = require('node:path');
const stage = process.argv[2];
fs.mkdirSync(path.join(__dirname, '..', 'markers'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'markers', `${stage}.marker`), new Date().toISOString());
