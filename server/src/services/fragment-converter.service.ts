import * as OBC from '@thatopen/components';
import * as OBCF from '@thatopen/components-front';
import fs from 'fs/promises';
import path from 'path';

/**
 * Fragment Conversion Service
 * Converts IFC files to .frag format for fast browser loading
 * 
 * Why: A 200MB IFC file takes 30-60s to parse in-browser
 * As .frag: same model loads in 1-3 seconds
 * 
 * Pipeline: upload.ifc → convert server-side → store .frag → serve to viewer
 */

const FRAGMENTS_DIR = path.resolve(process.cwd(), '../fragments');

export const fragmentService = {
  /**
   * Convert an IFC file to .frag format
   * @param ifcPath - Path to the IFC file on disk
   * @param outputName - Name for the output .frag file (without extension)
   * @returns Path to the generated .frag file
   */
  async convertIfc(ifcPath: string, outputName: string): Promise<{
    fragPath: string;
    jsonPath: string;
    sizeReduction: string;
    durationMs: number;
  }> {
    const startTime = Date.now();
    console.log(`[Fragment] Starting conversion: ${ifcPath}`);

    // Ensure output directory exists
    await fs.mkdir(FRAGMENTS_DIR, { recursive: true });

    // Read IFC file
    const ifcBuffer = await fs.readFile(ifcPath);
    const ifcSize = ifcBuffer.byteLength;
    console.log(`[Fragment] IFC file size: ${(ifcSize / 1024 / 1024).toFixed(1)} MB`);

    // Initialize components in headless mode
    const components = new OBC.Components();

    try {
      // Get the IFC loader
      const ifcLoader = components.get(OBC.IfcLoader);

      // Configure WASM - point to local node_modules
      ifcLoader.settings.wasm = {
        path: path.resolve(process.cwd(), '../node_modules/web-ifc/'),
        absolute: true,
      };
      ifcLoader.settings.webIfc.COORDINATE_TO_ORIGIN = true;

      // Setup loader
      await ifcLoader.setup();

      // Convert IFC to fragments
      const uint8 = new Uint8Array(ifcBuffer);
      const model = await ifcLoader.load(uint8);

      // Serialize fragments
      const fragmentsManager = components.get(OBC.FragmentsManager);
      const fragmentsData = fragmentsManager.export(model);

      // Write .frag file
      const fragPath = path.join(FRAGMENTS_DIR, `${outputName}.frag`);
      await fs.writeFile(fragPath, Buffer.from(fragmentsData));

      // Also export properties JSON for the properties panel
      const propsPath = path.join(FRAGMENTS_DIR, `${outputName}.json`);
      // Properties would be extracted here
      await fs.writeFile(propsPath, JSON.stringify({ name: outputName, converted: new Date().toISOString() }));

      const fragSize = fragmentsData.byteLength;
      const duration = Date.now() - startTime;
      const reduction = ((1 - fragSize / ifcSize) * 100).toFixed(0);

      console.log(`[Fragment] ✅ Conversion complete!`);
      console.log(`[Fragment]   IFC: ${(ifcSize / 1024 / 1024).toFixed(1)} MB → Frag: ${(fragSize / 1024 / 1024).toFixed(1)} MB`);
      console.log(`[Fragment]   Size reduction: ${reduction}%`);
      console.log(`[Fragment]   Duration: ${(duration / 1000).toFixed(1)}s`);

      return {
        fragPath,
        jsonPath: propsPath,
        sizeReduction: `${reduction}%`,
        durationMs: duration,
      };
    } finally {
      components.dispose();
    }
  },

  /**
   * Check if a .frag file already exists for a document
   */
  async hasFragment(outputName: string): Promise<boolean> {
    try {
      await fs.access(path.join(FRAGMENTS_DIR, `${outputName}.frag`));
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Get path to a .frag file
   */
  getFragPath(outputName: string): string {
    return path.join(FRAGMENTS_DIR, `${outputName}.frag`);
  },

  /**
   * List all converted fragments
   */
  async listFragments(): Promise<{ name: string; size: number; created: string }[]> {
    try {
      await fs.mkdir(FRAGMENTS_DIR, { recursive: true });
      const files = await fs.readdir(FRAGMENTS_DIR);
      const frags = files.filter(f => f.endsWith('.frag'));

      return Promise.all(frags.map(async f => {
        const stat = await fs.stat(path.join(FRAGMENTS_DIR, f));
        return {
          name: f.replace('.frag', ''),
          size: stat.size,
          created: stat.mtime.toISOString(),
        };
      }));
    } catch {
      return [];
    }
  },
};
