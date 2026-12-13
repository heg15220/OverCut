// RF-3D-02/03, RNF-05, §7.2. Strict decoder for the USGS ImageServer
// raw, little-endian, tiled float32 GeoTIFF profile. Any other input fails.
export function readTiff(b) {
  function check(condition, message) {
    if (!condition) throw Error("GeoTIFF: " + message);
  }
  check(b.readUInt32LE(0) === 0x002a4949, "bad header " + b.toString("utf8",0,100));
  const start = b.readUInt32LE(4), tags = new Map();
  for (let k=0; k<b.readUInt16LE(start); k++) {
    const i = start + 2 + 12*k;
    const tag = b.readUInt16LE(i), type = b.readUInt16LE(i+2), count = b.readUInt32LE(i+4);
    if (![3,4,12].includes(type)) continue;
    const stride = type === 3 ? 2 : type === 4 ? 4 : 8;
    const p = count*stride <= 4 ? i+8 : b.readUInt32LE(i+8);
    check(count && count*stride+p<=b.length,"bad tag length");
    tags.set(tag, Array.from({length:count}, (_,j) => {
      const o = p + j*stride;
      return stride===2 ? b.readUInt16LE(o) : stride===4 ? b.readUInt32LE(o) : b.readDoubleLE(o);
    }));
  }
  const int = key=>tags.get(key)?.[0];
  const width=int(256), height=int(257), tw=int(322), th=int(323);
  check(int(258)===32 && int(259)===1 && int(277)===1 && int(339)===3, "not a raw single-channel Float32 grid");
  check(width && height && tw && th, "missing tile dimensions");
  const count = Math.ceil(width/tw)*Math.ceil(height/th);
  const offsets = tags.get(324), lengths = tags.get(325);
  check(offsets?.length===count && lengths?.length===count, "missing tiles");
  for (let i=0;i<count;i++) check(lengths[i]===4*tw*th && offsets[i]+lengths[i]<=b.length,"truncated tiles");
  const [dx,dy] = tags.get(33550);
  const [i,j,,west,north] = tags.get(33922);
  check(i===0 && j===0 && dx>0 && dy>0, "missing georeference");
  const cols = Math.ceil(width/tw);
  function at(col,row) {
    if (col<0 || row<0 || col>=width || row>=height) return NaN;
    const tile = Math.floor(row/th)*cols + Math.floor(col/tw);
    const h = b.readFloatLE(offsets[tile] + ((row%th)*tw + col%tw)*4);
    return h>=-500 && h<=9000 ? h : NaN;
  }
  return {width,height,dx,dy,west,north,at};
}

export function interpolated(grid, lon, lat) {
  const x = (lon-grid.west)/grid.dx-0.5;
  const y = (grid.north-lat)/grid.dy-0.5;
  const i = Math.floor(x), j = Math.floor(y);
  const f = x-i, g = y-j;
  return (1-g)*((1-f)*grid.at(i,j) + f*grid.at(i+1,j)) +
    g*((1-f)*grid.at(i,j+1) + f*grid.at(i+1,j+1));
}
