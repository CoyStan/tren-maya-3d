import { writeFileSync } from 'node:fs'
import { trains, modules } from './rail.mjs'
import { stations } from './stations.mjs'
import { monuments } from './monuments.mjs'
const dir = new URL('../../public/models', import.meta.url).pathname, only = process.argv[2], out = []
for (const make of [...trains, ...modules, ...stations, ...monuments]) { if (only && !make.name.includes(only)) continue; const { model, meta } = make(); out.push({ ...await model.write(dir), ...meta }) }
if (!only) writeFileSync(`${dir}/manifest.json`, JSON.stringify({ version: 1, units: 'm', axes: '+X este, +Y arriba, -Z norte', author: 'CoyStan', license: 'CC-BY-4.0', models: out }, null, 1))
console.log('total KB', (out.reduce((s, m) => s + m.bytes, 0) / 1000).toFixed(0))
