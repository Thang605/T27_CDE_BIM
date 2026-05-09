import { useEffect, useRef, useState, useCallback } from 'react';
import * as OBC from '@thatopen/components';
import * as THREE from 'three';

export interface ViewerState {
  isReady: boolean;
  isLoading: boolean;
  loadedModels: string[];
  selectedElement: any | null;
  error: string | null;
}

export interface ViewerActions {
  loadIfc: (url: string, name: string) => Promise<void>;
  loadIfcFile: (file: File) => Promise<void>;
  resetView: () => void;
  toggleClipping: (axis: 'x' | 'y' | 'z') => void;
  zoomToFit: () => void;
  setBackgroundColor: (color: string) => void;
  getCameraPosition: () => { x: number; y: number; z: number; tx: number; ty: number; tz: number } | null;
  takeScreenshot: () => string | null;
  dispose: () => void;
}

export function useViewer(containerRef: React.RefObject<HTMLDivElement | null>) {
  const componentsRef = useRef<OBC.Components | null>(null);
  const worldRef = useRef<any>(null);
  const [state, setState] = useState<ViewerState>({
    isReady: false,
    isLoading: false,
    loadedModels: [],
    selectedElement: null,
    error: null,
  });

  // Initialize the 3D scene
  useEffect(() => {
    if (!containerRef.current) return;

    const init = async () => {
      try {
        const components = new OBC.Components();
        componentsRef.current = components;

        const worlds = components.get(OBC.Worlds);
        const world = worlds.create<
          OBC.SimpleScene,
          OBC.SimpleCamera,
          OBC.SimpleRenderer
        >();

        world.scene = new OBC.SimpleScene(components);
        world.renderer = new OBC.SimpleRenderer(components, containerRef.current!);
        world.camera = new OBC.SimpleCamera(components);

        // MUST init components first before anything else
        components.init();

        // Setup scene (must come after init)
        world.scene.setup();
        world.scene.three.background = new THREE.Color(0x080c14);

        // Setup camera
        world.camera.controls.setLookAt(15, 15, 15, 0, 0, 0);

        // Add grid (after scene setup)
        try {
          const grids = components.get(OBC.Grids);
          grids.create(world);
        } catch (e) {
          console.warn('Grid setup skipped:', e);
        }

        // Initialize FragmentsManager with worker (REQUIRED before loading IFC)
        try {
          const fragmentsManager = components.get(OBC.FragmentsManager);
          const workerUrl = await OBC.FragmentsManager.getWorker();
          fragmentsManager.init(workerUrl);
          console.log('✅ FragmentsManager initialized');
        } catch (e) {
          console.warn('FragmentsManager init warning:', e);
        }

        // Pre-setup IFC loader - WASM files in public/ root
        try {
          const ifcLoader = components.get(OBC.IfcLoader);
          ifcLoader.settings.wasm = {
            path: '/',
            absolute: true,
          };
          ifcLoader.settings.autoSetWasm = false;
          ifcLoader.settings.webIfc.COORDINATE_TO_ORIGIN = true;
          await ifcLoader.setup();
          console.log('✅ IfcLoader initialized');
        } catch (e) {
          console.warn('IfcLoader setup warning:', e);
        }

        worldRef.current = world;

        setState(prev => ({ ...prev, isReady: true }));
        console.log('🧊 BIM Viewer initialized successfully');
      } catch (err: any) {
        console.error('Failed to init viewer:', err);
        setState(prev => ({ ...prev, error: err.message }));
      }
    };

    init();

    return () => {
      if (componentsRef.current) {
        componentsRef.current.dispose();
        componentsRef.current = null;
      }
    };
  }, []);

  // Load IFC from URL
  const loadIfc = useCallback(async (url: string, name: string) => {
    if (!componentsRef.current || !worldRef.current) return;
    setState(prev => ({ ...prev, isLoading: true, error: null }));

    try {
      const ifcLoader = componentsRef.current.get(OBC.IfcLoader);

      const response = await fetch(url);
      if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`);
      const buffer = await response.arrayBuffer();
      const uint8 = new Uint8Array(buffer);

      const model = await ifcLoader.load(uint8, true, name);
      worldRef.current.scene.three.add(model.object);

      setState(prev => ({
        ...prev,
        isLoading: false,
        loadedModels: [...prev.loadedModels, name],
      }));

      // Auto zoom to fit loaded model
      try {
        const box = new THREE.Box3().setFromObject(model.object);
        if (!box.isEmpty()) {
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          const distance = maxDim * 2;
          const cam = worldRef.current.camera.three;
          cam.position.set(center.x + distance, center.y + distance * 0.6, center.z + distance);
          cam.lookAt(center);
          if (worldRef.current.camera.controls) {
            worldRef.current.camera.controls.setLookAt(
              center.x + distance, center.y + distance * 0.6, center.z + distance,
              center.x, center.y, center.z, true
            );
          }
          console.log(`📐 Model bounds: ${size.x.toFixed(1)} x ${size.y.toFixed(1)} x ${size.z.toFixed(1)} m`);
        }
      } catch (e) { console.warn('Auto-zoom failed:', e); }

      console.log(`✅ Loaded IFC model: ${name}`);
    } catch (err: any) {
      console.error('Failed to load IFC:', err);
      setState(prev => ({ ...prev, isLoading: false, error: err.message }));
    }
  }, []);

  // Load IFC from local File
  const loadIfcFile = useCallback(async (file: File) => {
    if (!componentsRef.current || !worldRef.current) return;
    setState(prev => ({ ...prev, isLoading: true, error: null }));

    try {
      const ifcLoader = componentsRef.current.get(OBC.IfcLoader);

      const buffer = await file.arrayBuffer();
      const uint8 = new Uint8Array(buffer);

      const model = await ifcLoader.load(uint8, true, file.name);
      worldRef.current.scene.three.add(model.object);

      setState(prev => ({
        ...prev,
        isLoading: false,
        loadedModels: [...prev.loadedModels, file.name],
      }));

      // Auto zoom to fit loaded model
      try {
        const box = new THREE.Box3().setFromObject(model.object);
        if (!box.isEmpty()) {
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          const distance = maxDim * 2;
          if (worldRef.current.camera.controls) {
            worldRef.current.camera.controls.setLookAt(
              center.x + distance, center.y + distance * 0.6, center.z + distance,
              center.x, center.y, center.z, true
            );
          }
        }
      } catch (e) { console.warn('Auto-zoom failed:', e); }

      console.log(`✅ Loaded IFC file: ${file.name}`);
    } catch (err: any) {
      console.error('Failed to load IFC file:', err);
      setState(prev => ({ ...prev, isLoading: false, error: err.message }));
    }
  }, []);

  // Reset camera view
  const resetView = useCallback(() => {
    if (!worldRef.current) return;
    worldRef.current.camera.controls.setLookAt(15, 15, 15, 0, 0, 0);
  }, []);

  // Toggle clipping plane on axis
  const toggleClipping = useCallback((axis: 'x' | 'y' | 'z') => {
    if (!componentsRef.current || !worldRef.current) return;

    try {
      const clipper = componentsRef.current.get(OBC.Clipper);
      clipper.enabled = true;

      const normal = new THREE.Vector3(
        axis === 'x' ? -1 : 0,
        axis === 'y' ? -1 : 0,
        axis === 'z' ? -1 : 0,
      );
      const point = new THREE.Vector3(0, 0, 0);

      clipper.createFromNormalAndCoplanarPoint(worldRef.current, normal, point);
    } catch (err) {
      console.error('Clipping error:', err);
    }
  }, []);

  // Zoom to fit all models
  const zoomToFit = useCallback(() => {
    if (!worldRef.current) return;
    worldRef.current.camera.controls.fitToSphere(worldRef.current.scene.three, true);
  }, []);

  // Set background color
  const setBackgroundColor = useCallback((color: string) => {
    if (!worldRef.current) return;
    worldRef.current.scene.three.background = new THREE.Color(color);
  }, []);

  // Get camera position for BCF
  const getCameraPosition = useCallback(() => {
    if (!worldRef.current) return null;
    const camera = worldRef.current.camera.three as THREE.PerspectiveCamera;
    const target = worldRef.current.camera.controls.getTarget(new THREE.Vector3());
    return {
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      tx: target.x,
      ty: target.y,
      tz: target.z,
    };
  }, []);

  // Take screenshot
  const takeScreenshot = useCallback(() => {
    if (!worldRef.current) return null;
    const renderer = worldRef.current.renderer.three as THREE.WebGLRenderer;
    return renderer.domElement.toDataURL('image/png');
  }, []);

  // Dispose
  const dispose = useCallback(() => {
    if (componentsRef.current) {
      componentsRef.current.dispose();
      componentsRef.current = null;
    }
  }, []);

  const actions: ViewerActions = {
    loadIfc, loadIfcFile, resetView, toggleClipping,
    zoomToFit, setBackgroundColor, getCameraPosition,
    takeScreenshot, dispose,
  };

  return { state, actions };
}
