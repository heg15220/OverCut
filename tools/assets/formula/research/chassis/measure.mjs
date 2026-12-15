/** RF-3D-01/05/06, SRS §7.2. Internal, read-only measurement pipe for sections.py.
 * Decode the installed highest-detail car and transform to millimetres. No
 * UV, texture, animation, normals, or source geometry are saved to disk.
 */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [file, hash] = process.argv.slice(2);
if (!file || !hash || process.stdout.isTTY) throw new Error('Call from sections.py');
const data = fs.readFileSync(file);
if (!createHash('sha256').update(data).digest('hex').startsWith(hash)) throw new Error('Wrong source file');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.decoder': MeshoptDecoder})
  .setLogger(new Logger(Logger.Verbosity.SILENT));
const doc = await io.readBinary(data);
const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
const chunks = [];
const names = [];
scene.traverse(node => {
  const mesh = node.getMesh();
  if (!mesh) return;
  const m = node.getWorldMatrix();
  for (const primitive of mesh.listPrimitives()) {
    if (primitive.getMode() !== 4) continue;
    const pos = primitive.getAttribute('POSITION');
    const indices = primitive.getIndices()?.getArray();
    const length = indices?.length || pos.getCount();
    const out = new Float32Array(length*3);
    const v = [];
    for (let i=0; i<length; i++) {
      const [x,y,z] = pos.getElement(indices ? indices[i] : i, v);
      out[3*i]   =  1000*(m[0]*x + m[4]*y + m[8]*z  + m[12]);
      out[3*i+1] = -1000*(m[2]*x + m[6]*y + m[10]*z + m[14]);
      out[3*i+2] =  1000*(m[1]*x + m[5]*y + m[9]*z  + m[13]);
    }
    names.push([node.getName(), primitive.getMaterial()?.getName() || '', length/3]);
    chunks.push(Buffer.from(out.buffer));
  }
});
process.stdout.write(JSON.stringify(names)+'\n');
for(const chunk of chunks) process.stdout.write(chunk);
