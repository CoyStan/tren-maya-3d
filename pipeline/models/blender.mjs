// Inventario de los modelos de detalle: lee cada GLB de public/models/blender y escribe su manifest.json
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
const dir = new URL('../../public/models/blender', import.meta.url).pathname
const TITLES = {
  tren_maya_trainset: "Tren X'Trapolis de cuatro coches, 98 m", tramo5_karst_viaduct: 'Viaducto del Tramo 5 Sur, módulo de 80 m con corte de cenote ilustrativo',
  estacion_palenque: 'Estación Palenque', puente_boca_del_cerro: 'Puente Boca del Cerro, interpretación en arco', estacion_tulum: 'Estación Tulum, diseño publicado en 2021',
  estacion_cancun_aeropuerto: 'Estación Cancún Aeropuerto', estacion_merida_teya: 'Estación Mérida Teya', estacion_chichen_itza: 'Estación Chichén Itzá, interpretación',
  chichen_itza_kukulkan: 'El Castillo, templo de Kukulkán', palenque_inscripciones: 'Templo de las Inscripciones', tulum_el_castillo: 'El Castillo de Tulum', calakmul_estructura_ii: 'Estructura II de Calakmul',
}
const models = Object.entries(TITLES).map(([id, title]) => {
  const b = readFileSync(`${dir}/${id}.glb`), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), n = j.meshes.map((m) => m.primitives.reduce((s, p) => s + j.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0))
  return { id, file: `models/blender/${id}.glb`, title, triangles: j.nodes.reduce((s, q) => s + (q.mesh === undefined ? 0 : n[q.mesh]), 0), bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') }
})
writeFileSync(`${dir}/manifest.json`, JSON.stringify({ version: 2, units: 'm', axes: '+Y arriba, y = 0 en el terreno, vía a lo largo de Z', tool: 'Blender 4.0.2', author: 'CoyStan', license: 'CC-BY-4.0', models }, null, 1))
console.log(models.map((m) => `${m.id} ${m.triangles} ${m.bytes}`).join('\n'), '\ntotal KB', (models.reduce((s, m) => s + m.bytes, 0) / 1000).toFixed(0))
