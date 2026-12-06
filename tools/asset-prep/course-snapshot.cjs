'use strict';

const fs = require('node:fs');
global.window = global;
require('../../app/js/track.js');
require('../../app/js/course-layout.js');
const { track, courseLayout } = BSR;
const stations = [];
for (let s = track.START; s <= track.END; s += 4) {
  const left = track.edge(s, -1), right = track.edge(s, 1);
  stations.push({ s, left: track.at(s, left), center: track.at(s), right: track.at(s, right) });
}
const ramp = [];
for (let s = track.ramp.launch - 28; s <= track.ramp.launch; s += 2) {
  const { center, halfAt, deckAt } = {
    center: track.ramp.center(s), halfAt: track.ramp.halfAt(s),
    deckAt: d => track.ramp.deckAt(s, d, true)
  };
  ramp.push([-1, 0, 1].map(side => {
    const d = center + side * halfAt, point = track.at(s, d);
    return [point.x, point.y + deckAt(d), point.z];
  }));
}
const solids = track.solids.map(({ x, y, z, w, l, height, yaw, type }) => ({ x, y, z, w, l, height, yaw, type }));
fs.writeFileSync(process.argv[2], JSON.stringify({ stations, ramp, solids, authoredObjects: courseLayout.length }));
