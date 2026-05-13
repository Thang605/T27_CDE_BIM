import { useEffect, useRef, useState, useCallback } from 'react';
import * as OBC from '@thatopen/components';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export interface ViewerState {
  isReady: boolean;
  isLoading: boolean;
  loadedModels: string[];
  selectedElement: any | null;
  error: string | null;
  loadProgress: string;
  localOrigins: Record<string, {x: number, y: number, z: number}>;
}

export interface ViewerActions {
  loadIfc: (url: string, name: string) => Promise<void>;
  loadIfcFile: (file: File) => Promise<void>;
  loadFragmentFromUrl: (url: string, name: string) => Promise<void>;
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
    loadProgress: '',
    localOrigins: {},
  });

  // Auto zoom helper - handles models of any size (buildings to 10km roads)
  const autoZoomToModel = useCallback((object: THREE.Object3D) => {
    if (!worldRef.current) return;
    try {
      const box = new THREE.Box3().setFromObject(object);
      if (!box.isEmpty()) {
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const distance = maxDim * 1.5;

        // Dynamically adjust camera clipping planes based on model size
        const threeCamera = worldRef.current.camera.three as THREE.PerspectiveCamera;
        threeCamera.near = Math.max(0.1, maxDim * 0.001); // 0.1% of model size
        threeCamera.far = Math.max(200000, maxDim * 10);   // 10x model size minimum
        threeCamera.updateProjectionMatrix();

        if (worldRef.current.camera.controls) {
          worldRef.current.camera.controls.setLookAt(
            center.x + distance * 0.7,
            center.y + distance * 0.5,
            center.z + distance * 0.7,
            center.x, center.y, center.z, true
          );
        }
        console.log(`📐 Model bounds: ${size.x.toFixed(1)} x ${size.y.toFixed(1)} x ${size.z.toFixed(1)} m`);
        console.log(`📷 Camera: near=${threeCamera.near.toFixed(2)}, far=${threeCamera.far.toFixed(0)}, distance=${distance.toFixed(0)}`);
      }
    } catch (e) { console.warn('Auto-zoom failed:', e); }
  }, []);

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
        world.scene.three.background = new THREE.Color(0xd4f1f9); // Light cyan

        // Setup camera for large infrastructure models (roads can be 10+ km)
        const threeCamera = world.camera.three as THREE.PerspectiveCamera;
        threeCamera.near = 0.5;
        threeCamera.far = 200000; // 200km - enough for any infrastructure project
        threeCamera.updateProjectionMatrix();
        world.camera.controls.setLookAt(100, 100, 100, 0, 0, 0);

        // Tune camera control speeds — extra slow for large infrastructure (km-scale)
        const controls = world.camera.controls as any;
        if (controls.dollySpeed !== undefined) controls.dollySpeed = 0.5;
        if (controls.truckSpeed !== undefined) controls.truckSpeed = 1.0;
        if (controls.azimuthRotateSpeed !== undefined) controls.azimuthRotateSpeed = 0.5;
        if (controls.polarRotateSpeed !== undefined) controls.polarRotateSpeed = 0.5;
        controls.dollyToCursor = true;   // Zoom toward mouse cursor
        controls.infinityDolly = false;  // Don't zoom past target

        // 🎯 Double right-click → zoom to object
        const dblRightRaycaster = new THREE.Raycaster();
        const dblRightMouse = new THREE.Vector2();
        let lastRightClick = 0;

        containerRef.current!.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          const now = Date.now();
          if (now - lastRightClick < 400) {
            // Double right-click detected!
            const rect = containerRef.current!.getBoundingClientRect();
            dblRightMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            dblRightMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            dblRightRaycaster.setFromCamera(dblRightMouse, world.camera.three);

            const intersects = dblRightRaycaster.intersectObjects(world.scene.three.children, true);
            if (intersects.length > 0) {
              const hit = intersects[0];
              // Find the top-level mesh or group
              let target = hit.object;
              while (target.parent && target.parent !== world.scene.three) {
                target = target.parent;
              }
              const box = new THREE.Box3().setFromObject(target);
              if (!box.isEmpty()) {
                const center = box.getCenter(new THREE.Vector3());
                const size = box.getSize(new THREE.Vector3());
                const maxDim = Math.max(size.x, size.y, size.z);
                const dist = maxDim * 1.5;
                controls.setLookAt(
                  center.x + dist * 0.5, center.y + dist * 0.5, center.z + dist * 0.5,
                  center.x, center.y, center.z,
                  true // smooth animation
                );
                console.log(`🎯 Zoom to: ${target.name || 'object'} (${size.x.toFixed(0)}×${size.y.toFixed(0)}×${size.z.toFixed(0)}m)`);
              }
            }
          }
          lastRightClick = now;
        });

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

        // Setup click-to-pick element handler for Properties panel
        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();

        const handleClick = async (event: MouseEvent) => {
          if (!worldRef.current || !componentsRef.current) return;
          const canvas = containerRef.current;
          if (!canvas) return;

          const rect = canvas.getBoundingClientRect();
          mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
          mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

          const camera = worldRef.current.camera.three;
          raycaster.setFromCamera(mouse, camera);

          const scene = worldRef.current.scene.three;
          const intersects = raycaster.intersectObjects(scene.children, true);

          if (intersects.length > 0) {
            const hit = intersects[0];
            const mesh = hit.object;

            // Build properties from the hit
            const props: Record<string, any> = {};

            // Basic mesh info
            props['Tên đối tượng'] = mesh.name || 'Unnamed';
            props['Loại'] = mesh.type;

            // Position info
            if (hit.point) {
              // Try to find if we have a local origin offset to show real VN-2000 coordinates
              let offset = { x: 0, y: 0, z: 0 };
              // We usually only load one main model. If there's an origin, use the first one available
              const origins = Object.values(state.localOrigins);
              if (origins.length > 0) {
                offset = origins[0];
              }

              // Revert the X/Y/Z mapping and apply offset
              const realX = hit.point.x + offset.x;
              const realY = hit.point.z + offset.y;
              const realZ = hit.point.y + offset.z;

              props['X'] = realX.toFixed(3);
              props['Y'] = realY.toFixed(3);
              props['Z'] = realZ.toFixed(3);
              if (offset.x !== 0 || offset.y !== 0) {
                props['Hệ tọa độ'] = 'VN-2000 (Đã khôi phục)';
              }
            }

            // Try to get expressID for IFC properties
            if (mesh instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
              props['Instance ID'] = hit.instanceId;

              // Try to get expressID from the geometry attribute
              const idAttr = mesh.geometry?.getAttribute?.('expressID');
              if (idAttr) {
                const expressID = idAttr.getX(hit.instanceId);
                props['Express ID'] = expressID;
              }
            }

            // Geometry info
            if (mesh instanceof THREE.Mesh && mesh.geometry) {
              const geo = mesh.geometry;
              if (geo.attributes.position) {
                props['Vertices'] = geo.attributes.position.count.toLocaleString();
              }
              if (geo.index) {
                props['Triangles'] = (geo.index.count / 3).toLocaleString();
              }
            }

            // Material info
            const mat = (mesh as THREE.Mesh).material;
            if (mat && !Array.isArray(mat)) {
              props['Material'] = (mat as any).name || mat.type;
              if ((mat as any).color) {
                props['Màu sắc'] = '#' + (mat as any).color.getHexString();
              }
              if ((mat as any).opacity !== undefined && (mat as any).opacity < 1) {
                props['Độ trong suốt'] = ((1 - (mat as any).opacity) * 100).toFixed(0) + '%';
              }
            }

            // BoundingBox info
            try {
              const box = new THREE.Box3().setFromObject(mesh);
              const size = box.getSize(new THREE.Vector3());
              props['Kích thước'] = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`;
            } catch {}

            // Highlight the clicked element
            try {
              const originalMat = (mesh as THREE.Mesh).material;
              if (originalMat && !Array.isArray(originalMat)) {
                const highlightMat = (originalMat as THREE.MeshStandardMaterial).clone();
                highlightMat.emissive = new THREE.Color(0x3b82f6);
                highlightMat.emissiveIntensity = 0.3;
                (mesh as THREE.Mesh).material = highlightMat;

                // Restore after 3 seconds
                setTimeout(() => {
                  (mesh as THREE.Mesh).material = originalMat;
                }, 3000);
              }
            } catch {}

            setState(prev => ({ ...prev, selectedElement: props }));
            console.log('🎯 Selected element:', props);
          } else {
            // Click on empty space - deselect
            setState(prev => ({ ...prev, selectedElement: null }));
          }
        };

        containerRef.current?.addEventListener('click', handleClick);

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
    setState(prev => ({ ...prev, isLoading: true, error: null, loadProgress: 'Đang tải file IFC...' }));

    try {
      const ifcLoader = componentsRef.current.get(OBC.IfcLoader);

      const response = await fetch(url);
      if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`);
      const buffer = await response.arrayBuffer();
      const uint8 = new Uint8Array(buffer);

      setState(prev => ({ ...prev, loadProgress: 'Đang parse mô hình 3D...' }));
      const model = await ifcLoader.load(uint8, true, name);
      worldRef.current.scene.three.add(model.object);

      setState(prev => ({
        ...prev,
        isLoading: false,
        loadedModels: [...prev.loadedModels, name],
        loadProgress: '',
      }));

      autoZoomToModel(model.object);
      console.log(`✅ Loaded IFC model: ${name}`);
    } catch (err: any) {
      console.error('Failed to load IFC:', err);
      setState(prev => ({ ...prev, isLoading: false, error: err.message, loadProgress: '' }));
    }
  }, [autoZoomToModel]);

  // Load IFC from local File — uploads to server for lossless GLB conversion to bypass Browser WASM RAM limits
  const loadIfcFile = useCallback(async (file: File) => {
    if (!componentsRef.current || !worldRef.current) return;
    setState(prev => ({ ...prev, isLoading: true, error: null, loadProgress: `Đang upload ${file.name}...` }));

    try {
      const modelName = file.name.replace(/\.ifc$/i, '');

      // Step 1: Upload IFC to server for conversion
      const formData = new FormData();
      formData.append('file', file);
      formData.append('name', modelName);

      setState(prev => ({ ...prev, loadProgress: `Đang upload & convert ${file.name} (Lossless)...` }));
      const token = localStorage.getItem('accessToken') || 'dev-auto-token';
      const uploadRes = await fetch('/api/fragments/convert', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData,
      });

      if (!uploadRes.ok) {
        const errData = await uploadRes.json().catch(() => ({}));
        throw new Error(errData.error || `Upload failed: ${uploadRes.status}`);
      }

      const result = await uploadRes.json();
      console.log(`✅ Server converted losslessly: ${(result.fragment.durationMs/1000).toFixed(1)}s`);

      // Step 2: Load the converted GLB from server
      setState(prev => ({ ...prev, loadProgress: 'Đang tải mô hình chất lượng cao...' }));
      const glbUrl = `/api/fragments/${modelName}`;
      const glbRes = await fetch(glbUrl);
      if (!glbRes.ok) throw new Error(`Failed to fetch GLB: ${glbRes.status}`);
      const glbBuffer = await glbRes.arrayBuffer();
      const glbData = new Uint8Array(glbBuffer);

      // Step 3: Render GLB via GLTFLoader
      setState(prev => ({ ...prev, loadProgress: 'Đang render mô hình 3D...' }));
      const blob = new Blob([glbData], { type: 'model/gltf-binary' });
      const blobUrl = URL.createObjectURL(blob);

      const loader = new GLTFLoader();
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      loader.setDRACOLoader(dracoLoader);
      const gltf = await new Promise<any>((resolve, reject) => {
        loader.load(blobUrl, resolve, undefined, reject);
      });

      URL.revokeObjectURL(blobUrl);
      worldRef.current.scene.three.add(gltf.scene);

      setState(prev => ({
        ...prev,
        isLoading: false,
        loadedModels: [...prev.loadedModels, file.name],
        loadProgress: '',
        localOrigins: result.fragment.localOrigin ? {
          ...prev.localOrigins,
          [file.name]: result.fragment.localOrigin
        } : prev.localOrigins
      }));

      autoZoomToModel(gltf.scene);
      console.log(`⚡ Load IFC → Lossless GLB: ${file.name} (${(glbData.length / 1024 / 1024).toFixed(1)} MB GLB)`);
    } catch (err: any) {
      console.error('Failed to load IFC file:', err);
      setState(prev => ({ ...prev, isLoading: false, error: err.message, loadProgress: '' }));
    }
  }, [autoZoomToModel]);

  // Load model from server fragments API (GLB = instant, IFC = parse required)
  const loadFragmentFromUrl = useCallback(async (url: string, name: string) => {
    if (!componentsRef.current || !worldRef.current) return;
    setState(prev => ({ ...prev, isLoading: true, error: null, loadProgress: 'Đang tải mô hình từ server...' }));

    try {
      // Fetch with progress tracking
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`);

      const format = response.headers.get('X-Fragment-Format') || 'ifc';
      const contentLength = response.headers.get('Content-Length');
      const total = contentLength ? parseInt(contentLength) : 0;

      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          if (total > 0) {
            const pct = Math.round((received / total) * 100);
            const sizeMB = (received / 1024 / 1024).toFixed(1);
            setState(prev => ({ ...prev, loadProgress: `Đang tải ${format.toUpperCase()}... ${pct}% (${sizeMB} MB)` }));
          }
        }
      }

      const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
      const data = new Uint8Array(totalLength);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.length;
      }

      if (format === 'glb') {
        // 🔵 FAST PATH: GLB → instant Three.js load (geometry only)
        setState(prev => ({ ...prev, loadProgress: 'Đang render GLB...' }));

        // Try to fetch metadata to get localOrigin for real coordinates
        try {
          const metaRes = await fetch(`/api/fragments/${name}/metadata`);
          if (metaRes.ok) {
            const meta = await metaRes.json();
            if (meta.localOrigin) {
              setState(prev => ({
                ...prev,
                localOrigins: { ...prev.localOrigins, [name]: meta.localOrigin }
              }));
            }
          }
        } catch (e) { console.warn('Could not fetch fragment metadata', e); }

        const blob = new Blob([data], { type: 'model/gltf-binary' });
        const blobUrl = URL.createObjectURL(blob);

        const loader = new GLTFLoader();
        const dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
        loader.setDRACOLoader(dracoLoader);
        const gltf = await new Promise<any>((resolve, reject) => {
          loader.load(blobUrl, resolve, undefined, reject);
        });

        URL.revokeObjectURL(blobUrl);
        worldRef.current.scene.three.add(gltf.scene);

        setState(prev => ({
          ...prev,
          isLoading: false,
          loadedModels: [...prev.loadedModels, name],
          loadProgress: '',
        }));

        autoZoomToModel(gltf.scene);
        console.log(`⚡ Loaded GLB: ${name} (${(totalLength / 1024 / 1024).toFixed(1)} MB)`);
      } else {
        // ⚡ IFC/FRAG → IfcLoader handles full pipeline (parse + render + metadata)
        setState(prev => ({ ...prev, loadProgress: 'Đang parse và render model...' }));

        const ifcLoader = componentsRef.current.get(OBC.IfcLoader);
        const model = await ifcLoader.load(data, true, name);
        worldRef.current.scene.three.add(model.object);

        setState(prev => ({
          ...prev,
          isLoading: false,
          loadedModels: [...prev.loadedModels, name],
          loadProgress: '',
        }));

        autoZoomToModel(model.object);
        console.log(`✅ Loaded model: ${name} (${(totalLength / 1024 / 1024).toFixed(1)} MB)`);
      }
    } catch (err: any) {
      console.error('Failed to load model:', err);
      setState(prev => ({ ...prev, isLoading: false, error: `Load error: ${err.message}`, loadProgress: '' }));
    }
  }, [autoZoomToModel]);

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
    loadIfc, loadIfcFile, loadFragmentFromUrl, resetView, toggleClipping,
    zoomToFit, setBackgroundColor, getCameraPosition,
    takeScreenshot, dispose,
  };

  return { state, actions, componentsRef, worldRef };
}
