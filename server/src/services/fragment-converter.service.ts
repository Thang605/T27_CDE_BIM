import fs from 'fs/promises';
import path from 'path';
import * as WebIFC from 'web-ifc';
import * as THREE from 'three';
import { fileURLToPath } from 'url';

/**
 * Fragment Conversion Service — Batched GLB + Draco
 * 
 * Pipeline: IFC → web-ifc parse → merge by color → GLB + Draco → disk
 * Client loads compressed GLB instantly via GLTFLoader + DRACOLoader
 */


const PROJECT_ROOT = process.cwd();
const FRAGMENTS_DIR = process.env.VERCEL
  ? '/tmp/fragments'
  : path.resolve(PROJECT_ROOT, 'fragments');

function colorKey(r: number, g: number, b: number, a: number): string {
  return `${Math.round(r*100)}_${Math.round(g*100)}_${Math.round(b*100)}_${Math.round(a*100)}`;
}

class GeometryBatcher {
  private batches = new Map<string, {
    positions: number[]; normals: number[]; indices: number[];
    r: number; g: number; b: number; a: number; vertexOffset: number;
    expressID: number;
  }>();

  add(position: Float32Array, normal: Float32Array, indices: Uint32Array,
      r: number, g: number, b: number, a: number, expressID: number) {
    const key = String(expressID);
    if (!this.batches.has(key)) {
      this.batches.set(key, { positions: [], normals: [], indices: [], r, g, b, a, vertexOffset: 0, expressID });
    }
    const batch = this.batches.get(key)!;
    const base = batch.vertexOffset;
    for (let i = 0; i < position.length; i++) batch.positions.push(position[i]);
    for (let i = 0; i < normal.length; i++) batch.normals.push(normal[i]);
    for (let i = 0; i < indices.length; i++) batch.indices.push(indices[i] + base);
    batch.vertexOffset += position.length / 3;
  }

  getBatches() {
    const result: any[] = [];
    for (const b of this.batches.values()) {
      if (b.positions.length === 0) continue;
      result.push({
        position: new Float32Array(b.positions), normal: new Float32Array(b.normals),
        index: new Uint32Array(b.indices), r: b.r, g: b.g, b: b.b, a: b.a,
        expressID: b.expressID
      });
    }
    return result;
  }

  get batchCount() { return this.batches.size; }
  get totalVertices() { let n = 0; for (const b of this.batches.values()) n += b.vertexOffset; return n; }
}

function batchedToGlb(batches: ReturnType<GeometryBatcher['getBatches']>): Buffer {
  const gltf: any = {
    asset: { version: '2.0', generator: 'CDE-OpenBIM' }, scene: 0,
    scenes: [{ nodes: [] as number[] }], nodes: [] as any[], meshes: [] as any[],
    materials: [] as any[], accessors: [] as any[], bufferViews: [] as any[], buffers: [] as any[],
  };
  const binChunks: Buffer[] = [];
  let byteOffset = 0;

  function addBuf(data: ArrayBuffer, target: number): number {
    const buf = Buffer.from(data);
    const pad = (4 - (buf.length % 4)) % 4;
    const padded = pad > 0 ? Buffer.concat([buf, Buffer.alloc(pad)]) : buf;
    gltf.bufferViews.push({ buffer: 0, byteOffset, byteLength: buf.length, target });
    binChunks.push(padded);
    byteOffset += padded.length;
    return gltf.bufferViews.length - 1;
  }

  for (const batch of batches) {
    const vc = batch.position.length / 3;
    if (vc === 0) continue;
    const matIdx = gltf.materials.length;
    const mat: any = { pbrMetallicRoughness: { baseColorFactor: [batch.r, batch.g, batch.b, batch.a], metallicFactor: 0.1, roughnessFactor: 0.7 } };
    if (batch.a < 0.99) { mat.alphaMode = 'BLEND'; mat.doubleSided = true; }
    gltf.materials.push(mat);

    const posBV = addBuf(batch.position.buffer, 34962);
    let min = [batch.position[0]||0, batch.position[1]||0, batch.position[2]||0];
    let max = [batch.position[0]||0, batch.position[1]||0, batch.position[2]||0];
    for (let v = 0; v < vc; v++) for (let c = 0; c < 3; c++) {
      const val = batch.position[v * 3 + c];
      if (!isNaN(val) && isFinite(val)) {
        if (val < min[c]) min[c] = val; 
        if (val > max[c]) max[c] = val;
      }
    }
    const posAcc = gltf.accessors.length;
    gltf.accessors.push({ bufferView: posBV, componentType: 5126, count: vc, type: 'VEC3', min, max });

    const normBV = addBuf(batch.normal.buffer, 34962);
    const normAcc = gltf.accessors.length;
    gltf.accessors.push({ bufferView: normBV, componentType: 5126, count: vc, type: 'VEC3' });

    const idxBV = addBuf(batch.index.buffer, 34963);
    const idxAcc = gltf.accessors.length;
    gltf.accessors.push({ bufferView: idxBV, componentType: 5125, count: batch.index.length, type: 'SCALAR' });

    gltf.meshes.push({ primitives: [{ attributes: { POSITION: posAcc, NORMAL: normAcc }, indices: idxAcc, material: matIdx }] });
    gltf.nodes.push({ mesh: gltf.meshes.length - 1, name: String(batch.expressID) });
    gltf.scenes[0].nodes.push(gltf.nodes.length - 1);
  }

  if (gltf.meshes.length === 0) throw new Error('No geometry');
  const binData = Buffer.concat(binChunks);
  gltf.buffers = [{ byteLength: binData.length }];
  const jsonStr = JSON.stringify(gltf);
  const jsonBuf = Buffer.from(jsonStr);
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  const jsonPadded = jsonPad > 0 ? Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]) : jsonBuf;
  const total = 12 + 8 + jsonPadded.length + 8 + binData.length;
  const glb = Buffer.alloc(total);
  let off = 0;
  glb.writeUInt32LE(0x46546C67, off); off += 4;
  glb.writeUInt32LE(2, off); off += 4;
  glb.writeUInt32LE(total, off); off += 4;
  glb.writeUInt32LE(jsonPadded.length, off); off += 4;
  glb.writeUInt32LE(0x4E4F534A, off); off += 4;
  jsonPadded.copy(glb, off); off += jsonPadded.length;
  glb.writeUInt32LE(binData.length, off); off += 4;
  glb.writeUInt32LE(0x004E4942, off); off += 4;
  binData.copy(glb, off);
  return glb;
}

export const fragmentService = {
  async convertIfc(ifcPath: string, outputName: string): Promise<{
    fragPath: string; jsonPath: string; sizeReduction: string; durationMs: number; localOrigin: {x: number, y: number, z: number};
  }> {
    const startTime = Date.now();
    console.log(`[Fragment] 🔄 Converting: ${path.basename(ifcPath)}`);
    await fs.mkdir(FRAGMENTS_DIR, { recursive: true });
    const ifcData = await fs.readFile(ifcPath);
    const ifcSize = ifcData.length;

    const ifcAPI = new WebIFC.IfcAPI();
    await ifcAPI.Init();
    const modelID = ifcAPI.OpenModel(new Uint8Array(ifcData), {
      COORDINATE_TO_ORIGIN: false,  // Must be false to get true placement matrices
      CIRCLE_SEGMENTS: 64,
      BOOLEAN_UNION_THRESHOLD: 10,
    });

    // --- Pass 1: Find Local Origin from actual vertices to bypass Identity matrix bugs ---
    let localOrigin = new THREE.Vector3();
    let found = false;
    ifcAPI.StreamAllMeshes(modelID, (mesh: any) => {
      if (found) return;
      for (let i = 0; i < mesh.geometries.size(); i++) {
        const pg = mesh.geometries.get(i);
        const mat = new THREE.Matrix4(); mat.fromArray(Array.from(pg.flatTransformation));
        if (mat.elements.some(e => isNaN(e) || !isFinite(e))) continue;
        
        const geom = ifcAPI.GetGeometry(modelID, pg.geometryExpressID);
        const rawVerts = ifcAPI.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
        if (rawVerts.length >= 3) {
          const tv = new THREE.Vector3(rawVerts[0], rawVerts[1], rawVerts[2]).applyMatrix4(mat);
          if (!isNaN(tv.x) && isFinite(tv.x) && (Math.abs(tv.x) > 100 || Math.abs(tv.y) > 100)) {
            localOrigin.copy(tv);
            found = true;
            geom.delete();
            break;
          }
        }
        geom.delete();
      }
    });

    if (found) {
      console.log(`[Fragment] 🌍 Computed Local Origin (First Vertex): X=${localOrigin.x.toFixed(2)}, Y=${localOrigin.y.toFixed(2)}, Z=${localOrigin.z.toFixed(2)}`);
    }

    // --- Pass 2: Extract geometry, shift to local origin, filter outliers ---
    const batcher = new GeometryBatcher();
    let filteredCount = 0;
    const extractedGeoms = new Map<number, { verts: Float32Array, indices: Uint32Array }>();
    const uniqueExpressIDs = new Set<number>();

    ifcAPI.StreamAllMeshes(modelID, (mesh: any) => {
      uniqueExpressIDs.add(mesh.expressID);
      for (let i = 0; i < mesh.geometries.size(); i++) {
        const pg = mesh.geometries.get(i);
        
        // Filter invalid matrices
        const mat = new THREE.Matrix4(); mat.fromArray(Array.from(pg.flatTransformation));
        if (mat.elements.some(e => isNaN(e) || !isFinite(e))) {
          filteredCount++;
          continue;
        }

        let rawData = extractedGeoms.get(pg.geometryExpressID);
        if (!rawData) {
          const geom = ifcAPI.GetGeometry(modelID, pg.geometryExpressID);
          const rawVerts = ifcAPI.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
          const rawIdx = ifcAPI.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
          rawData = {
            verts: new Float32Array(rawVerts),
            indices: new Uint32Array(rawIdx)
          };
          extractedGeoms.set(pg.geometryExpressID, rawData);
          geom.delete();
        }

        const { verts, indices } = rawData;
        if (verts.length === 0 || indices.length % 3 !== 0) continue; // Skip empty or non-triangle geometries

        const vc = verts.length / 6;
        const pos = new Float32Array(vc * 3), norm = new Float32Array(vc * 3);
        const nMat = new THREE.Matrix3().getNormalMatrix(mat);
        const tv = new THREE.Vector3(), tn = new THREE.Vector3();
        for (let v = 0; v < vc; v++) {
          tv.set(verts[v*6], verts[v*6+1], verts[v*6+2]).applyMatrix4(mat);
          // Shift to local origin
          tv.sub(localOrigin);
          pos[v*3]=tv.x; pos[v*3+1]=tv.y; pos[v*3+2]=tv.z;
          tn.set(verts[v*6+3], verts[v*6+4], verts[v*6+5]).applyMatrix3(nMat).normalize();
          norm[v*3]=tn.x; norm[v*3+1]=tn.y; norm[v*3+2]=tn.z;
        }
        batcher.add(pos, norm, indices, pg.color.x, pg.color.y, pg.color.z, pg.color.w, mesh.expressID);
      }
    });

    console.log(`[Fragment] Extracting properties for ${uniqueExpressIDs.size} unique elements...`);
    const propertiesList: any[] = [];
    for (const expressID of uniqueExpressIDs) {
      try {
        const line = ifcAPI.GetLine(modelID, expressID);
        const typeCode = line.type;
        const typeName = ifcAPI.GetNameFromTypeCode(typeCode) || "Unknown";
        
        const name = line.Name ? line.Name.value : "";
        const objectType = line.ObjectType ? line.ObjectType.value : "";
        const description = line.Description ? line.Description.value : "";
        
        const psetsRaw = await ifcAPI.properties.getPropertySets(modelID, expressID, true);
        const psets = (psetsRaw || []).map((pset: any) => {
          return {
            name: pset.Name ? pset.Name.value : "",
            properties: (pset.HasProperties || []).map((prop: any) => {
              let val = null;
              if (prop.NominalValue) {
                if (typeof prop.NominalValue === 'object') {
                  val = prop.NominalValue.value !== undefined ? prop.NominalValue.value : prop.NominalValue._internalValue;
                } else {
                  val = prop.NominalValue;
                }
              }
              return {
                name: prop.Name ? prop.Name.value : "",
                value: val
              };
            })
          };
        });
        
        propertiesList.push({
          expressID,
          type: typeName,
          name,
          objectType,
          description,
          psets
        });
      } catch (err: any) {
        console.warn(`[Fragment] Failed to extract properties for ID ${expressID}:`, err.message);
      }
    }

    ifcAPI.CloseModel(modelID);

    console.log(`[Fragment] ${batcher.totalVertices.toLocaleString()} vertices → ${batcher.batchCount} meshes. Filtered ${filteredCount} outlier objects.`);
    const rawGlb = batchedToGlb(batcher.getBatches());

    // Draco compression disabled to prevent render quality degradation (quantization snapping)
    let finalGlb: Buffer = rawGlb;

    const glbPath = path.join(FRAGMENTS_DIR, `${outputName}.glb`);
    await fs.writeFile(glbPath, finalGlb);
    const glbSize = finalGlb.length;
    const reduction = ((1 - glbSize / ifcSize) * 100).toFixed(0);
    const duration = Date.now() - startTime;

    await fs.writeFile(path.join(FRAGMENTS_DIR, `${outputName}.json`), JSON.stringify({
      name: outputName, ifcSize, glbSize, meshCount: batcher.batchCount,
      reduction: `${reduction}%`, converted: new Date().toISOString(), format: 'glb', draco: false,
      localOrigin: { x: localOrigin.x, y: localOrigin.y, z: localOrigin.z }
    }, null, 2));

    await fs.writeFile(path.join(FRAGMENTS_DIR, `${outputName}_properties.json`), JSON.stringify(propertiesList, null, 2));

    console.log(`[Fragment] ✅ ${(ifcSize/1048576).toFixed(1)}MB → ${(glbSize/1048576).toFixed(1)}MB GLB (${reduction}%) in ${(duration/1000).toFixed(1)}s`);
    return { fragPath: glbPath, jsonPath: path.join(FRAGMENTS_DIR, `${outputName}.json`), sizeReduction: `${reduction}%`, durationMs: duration, localOrigin: {x: localOrigin.x, y: localOrigin.y, z: localOrigin.z} };
  },

  async hasFragment(name: string): Promise<boolean> {
    for (const ext of ['.glb', '.ifc']) {
      try { await fs.access(path.join(FRAGMENTS_DIR, `${name}${ext}`)); return true; } catch {}
    }
    return false;
  },

  async listFragments() {
    try {
      await fs.mkdir(FRAGMENTS_DIR, { recursive: true });
      const files = await fs.readdir(FRAGMENTS_DIR);
      const nameMap = new Map<string, string>();
      const pri: Record<string, number> = { '.glb': 2, '.ifc': 1 };
      for (const f of files.filter(f => f.endsWith('.glb') || f.endsWith('.ifc'))) {
        const n = f.replace(/\.(glb|ifc)$/, ''), e = path.extname(f);
        const cur = nameMap.has(n) ? path.extname(nameMap.get(n)!) : '';
        if (!nameMap.has(n) || (pri[e] || 0) > (pri[cur] || 0)) nameMap.set(n, f);
      }
      return Promise.all(Array.from(nameMap.values()).map(async f => {
        const s = await fs.stat(path.join(FRAGMENTS_DIR, f));
        return { name: f.replace(/\.(glb|ifc)$/, ''), size: s.size, created: s.mtime.toISOString(), format: path.extname(f).slice(1) };
      }));
    } catch { return []; }
  },
};
