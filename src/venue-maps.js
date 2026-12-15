'use strict';
// Keep the per-room sampler assignments and loading lists in one place.
// Photographs of the sky or the scene beyond a window are projected in
// world space. The other maps are attached to actual surfaces.
const views={
  sunset:{cladding:'palazzo'},
  rain:{plantMap:'acer',cladding:'inkstone'},
  baths:{outlook:'lido',cladding:'palazzo'},
  station:{outlook:'pelagic'},
  aurora:{plantMap:'sprig'},
  canyon:{cladding:'palazzo',pinnaMap:'pinna'},
  reef:{plantMap:'canopy',pinnaMap:'pinna',fernMap:'fern'}
};
for(const id in views)views[id].indirectMap='light_'+id;
const layers=[...new Set(Object.values(views).flatMap(Object.keys))];
module.exports={views,layers};
