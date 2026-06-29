import { useEffect, useRef, useState, useCallback } from 'react';
import * as OBC from '@thatopen/components';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { findBestProjection, lon2tile, lat2tile, getTileSizeMeters } from '../utils/geo';

export interface ViewerState {
  isReady: boolean;
  isLoading: boolean;
  loadedModels: string[];
  selectedElement: any | null;
  error: string | null;
  loadProgress: string;
  localOrigins: Record<string, {x: number, y: number, z: number}>;
  navigationMode: 'Orbit' | 'FirstPerson';
  projectionMode: 'Perspective' | 'Orthographic';
  // Map settings
  mapVisible: boolean;
  mapStyle: 'satellite' | 'light' | 'dark' | 'osm';
  mapHeight: number;
  mapZoom: number;
  mapCenter: { lat: number; lon: number } | null;
  mapOffsetX: number;
  mapOffsetZ: number;
  mapScale: number;
}

export interface ViewerActions {
  loadIfc: (url: string, name: string) => Promise<void>;
  loadIfcFile: (file: File) => Promise<void>;
  loadFragmentFromUrl: (url: string, name: string) => Promise<void>;
  resetView: () => void;
  toggleClipping: (axis: 'x' | 'y' | 'z') => void;
  zoomToFit: () => void;
  setBackgroundColor: (color: string) => void;
  getCameraPosition: (clientX?: number, clientY?: number) => { x: number; y: number; z: number; tx: number; ty: number; tz: number } | null;
  setCameraPosition: (pos: { x: number; y: number; z: number; tx: number; ty: number; tz: number }) => void;
  takeScreenshot: () => string | null;
  dispose: () => void;
  setNavigationMode: (mode: 'Orbit' | 'FirstPerson') => void;
  toggleProjection: () => Promise<void>;
  alignCamera: (face: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back') => Promise<void>;
  setModelVisibility: (name: string, visible: boolean) => void;
  setElementsVisibility: (modelId: string, localIds: number[], visible: boolean) => Promise<void>;
  selectElement: (expressID: number | null, customMesh?: THREE.Object3D, customInstanceId?: number) => void;
  unloadModel: (name: string) => Promise<void>;
  zoomToModel: (name: string) => void;
  zoomToSelected: () => void;
  showMarker: (threeX: number, threeY: number, threeZ: number) => void;
  clearMarker: () => void;
  setProjectGeoreference: (easting: number | null, northing: number | null, height: number | null, rotation: string | number | null) => void;
  // Map actions
  toggleMap: (visible: boolean, lat?: number, lon?: number) => void;
  setMapStyle: (style: 'satellite' | 'light' | 'dark' | 'osm') => void;
  setMapHeight: (height: number) => void;
  setMapZoom: (zoom: number) => void;
  setMapOffset: (x: number, z: number) => void;
  setMapScale: (scale: number) => void;
  getSelectedElementCenter: () => THREE.Vector3 | null;
  project3DTo2D: (vector: THREE.Vector3) => { x: number; y: number; visible: boolean } | null;
}

export function useViewer(containerRef: React.RefObject<HTMLDivElement | null>) {
  const componentsRef = useRef<OBC.Components | null>(null);
  const worldRef = useRef<any>(null);
  const mapGroupRef = useRef<THREE.Group | null>(null);
  const markerRef = useRef<THREE.Mesh | null>(null);
  const lastPickedPointRef = useRef<THREE.Vector3 | null>(null);
  const [state, setState] = useState<ViewerState>({
    isReady: false,
    isLoading: false,
    loadedModels: [],
    selectedElement: null,
    error: null,
    loadProgress: '',
    localOrigins: {},
    navigationMode: 'Orbit',
    projectionMode: 'Perspective',
    mapVisible: false,
    mapStyle: 'satellite',
    mapHeight: -0.5,
    mapZoom: 18,
    mapCenter: null,
    mapOffsetX: 0,
    mapOffsetZ: 0,
    mapScale: 1.0,
  });

  // Keep refs to avoid stale closures in callbacks
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const localOriginsRef = useRef(state.localOrigins);
  useEffect(() => {
    localOriginsRef.current = state.localOrigins;
  }, [state.localOrigins]);

  const projectGeorefRef = useRef<{ easting: number | null; northing: number | null; height: number | null; rotation: number | null }>({
    easting: null, northing: null, height: null, rotation: null
  });

  const setProjectGeoreference = useCallback((easting: number | null, northing: number | null, height: number | null, rotation: string | number | null) => {
    let rotNum: number | null = null;
    if (rotation !== null && rotation !== undefined) {
      rotNum = typeof rotation === 'number' ? rotation : parseFloat(rotation);
      if (isNaN(rotNum)) rotNum = null;
    }
    projectGeorefRef.current = { easting, northing, height, rotation: rotNum };
    console.log('🌐 Updated project georeference offset:', projectGeorefRef.current);
  }, []);

  // Keep track of highlighted mesh info for selection restoration
  const selectedMeshInfoRef = useRef<{
    mesh: THREE.Object3D;
    originalMaterial?: THREE.Material | THREE.Material[];
    isInstanced?: boolean;
    instanceId?: number;
    originalInstanceColor?: THREE.Color;
  } | null>(null);

  const selectElement = useCallback((
    expressID: number | null,
    customMesh?: THREE.Object3D,
    customInstanceId?: number
  ) => {
    if (!worldRef.current) return;

    // 1. Restore previous highlight
    if (selectedMeshInfoRef.current) {
      const { mesh, originalMaterial, isInstanced, instanceId, originalInstanceColor } = selectedMeshInfoRef.current;
      try {
        if (isInstanced && instanceId !== undefined && originalInstanceColor) {
          const instMesh = mesh as THREE.InstancedMesh;
          instMesh.setColorAt(instanceId, originalInstanceColor);
          if (instMesh.instanceColor) {
            instMesh.instanceColor.needsUpdate = true;
          }
        } else if (originalMaterial) {
          (mesh as THREE.Mesh).material = originalMaterial;
        }
      } catch (e) {
        console.warn('Failed to restore material/color:', e);
      }
      selectedMeshInfoRef.current = null;
    }

    if (expressID === null) {
      setState(prev => ({ ...prev, selectedElement: null }));
      return;
    }

    // 2. Find the mesh and instanceId in the scene
    let targetMesh: THREE.Object3D | undefined = customMesh;
    let targetInstanceId: number | undefined = customInstanceId;

    if (!targetMesh) {
      // Traverse the scene to find the mesh with the expressID
      const scene = worldRef.current.scene.three as THREE.Scene;
      scene.traverse((child) => {
        if (targetMesh) return; // Already found

        if (child instanceof THREE.Mesh) {
          if (child instanceof THREE.InstancedMesh) {
            const idAttr = child.geometry?.getAttribute?.('expressID');
            if (idAttr) {
              for (let i = 0; i < child.count; i++) {
                if (idAttr.getX(i) === expressID) {
                  targetMesh = child;
                  targetInstanceId = i;
                  return;
                }
              }
            }
          } else {
            const nameID = parseInt(child.name);
            if (nameID === expressID) {
              targetMesh = child;
              return;
            }
            if (child.userData?.expressID === expressID || child.userData?.['Express ID'] === expressID) {
              targetMesh = child;
              return;
            }
          }
        }
      });
    }

    // 3. Highlight the new selection and save state
    if (targetMesh) {
      if (targetMesh instanceof THREE.InstancedMesh && targetInstanceId !== undefined) {
        const instMesh = targetMesh;
        
        // Ensure instanceColor is initialized properly (avoiding turning all other instances black)
        if (!instMesh.instanceColor) {
          const defaultColor = new THREE.Color(0xffffff);
          const mat = instMesh.material;
          if (mat && !Array.isArray(mat) && (mat as any).color) {
            defaultColor.copy((mat as any).color);
          }
          const colors = new Float32Array(instMesh.count * 3);
          for (let i = 0; i < instMesh.count; i++) {
            colors[i * 3] = defaultColor.r;
            colors[i * 3 + 1] = defaultColor.g;
            colors[i * 3 + 2] = defaultColor.b;
          }
          instMesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
        }

        const originalColor = new THREE.Color();
        instMesh.getColorAt(targetInstanceId, originalColor);

        // Highlight blue
        instMesh.setColorAt(targetInstanceId, new THREE.Color(0x3b82f6));
        instMesh.instanceColor.needsUpdate = true;

        selectedMeshInfoRef.current = {
          mesh: instMesh,
          isInstanced: true,
          instanceId: targetInstanceId,
          originalInstanceColor: originalColor,
        };
      } else if (targetMesh instanceof THREE.Mesh) {
        const mesh = targetMesh;
        const originalMaterial = mesh.material;

        if (originalMaterial && !Array.isArray(originalMaterial)) {
          const highlightMat = (originalMaterial as THREE.MeshStandardMaterial).clone();
          if (highlightMat.color) {
            highlightMat.color.setHex(0x3b82f6);
          }
          highlightMat.emissive = new THREE.Color(0x0055ff);
          highlightMat.emissiveIntensity = 0.3;
          mesh.material = highlightMat;

          selectedMeshInfoRef.current = {
            mesh,
            originalMaterial,
            isInstanced: false,
          };
        }
      }

      // Build props to update selectedElement state
      const props: Record<string, any> = {};
      props['Express ID'] = expressID;
      props['Tên đối tượng'] = targetMesh.name || 'Unnamed';
      props['Loại'] = targetMesh.type;
      
      // Try to add mesh size/bounding box info if possible
      try {
        const box = new THREE.Box3().setFromObject(targetMesh);
        const size = box.getSize(new THREE.Vector3());
        props['Kích thước'] = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`;
      } catch {}

      // Add other material properties if they exist
      const mat = (targetMesh as THREE.Mesh).material;
      if (mat && !Array.isArray(mat)) {
        props['Material'] = (mat as any).name || mat.type;
        if ((mat as any).color) {
          props['Màu sắc'] = '#' + (mat as any).color.getHexString();
        }
      }

      setState(prev => ({ ...prev, selectedElement: props }));
    } else {
      // Mesh not found in scene, but still set state so panels know about selection
      setState(prev => ({
        ...prev,
        selectedElement: { 'Express ID': expressID, 'Tên đối tượng': `Cấu kiện #${expressID}` }
      }));
    }
  }, []);

  const selectElementRef = useRef(selectElement);
  useEffect(() => {
    selectElementRef.current = selectElement;
  }, [selectElement]);

  // Setup refs for WASD movement keys
  const pressedKeys = useRef<Record<string, boolean>>({
    w: false, a: false, s: false, d: false,
    q: false, e: false,
    arrowup: false, arrowdown: false, arrowleft: false, arrowright: false,
    shift: false
  });

  // Helper to compute precise bounding box of any object, correctly handling InstancedMesh instances
  const computeObjectBounds = useCallback((object: THREE.Object3D): THREE.Box3 => {
    const box = new THREE.Box3();
    object.updateMatrixWorld(true);
    
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const geom = child.geometry;
        if (!geom) return;
        
        if (geom.boundingBox === null) {
          geom.computeBoundingBox();
        }
        
        if (child instanceof THREE.InstancedMesh) {
          const instMesh = child;
          const instMatrix = new THREE.Matrix4();
          const instanceBox = new THREE.Box3();
          
          for (let i = 0; i < instMesh.count; i++) {
            instMesh.getMatrixAt(i, instMatrix);
            const worldMatrix = new THREE.Matrix4().multiplyMatrices(instMesh.matrixWorld, instMatrix);
            instanceBox.copy(geom.boundingBox!).applyMatrix4(worldMatrix);
            if (!instanceBox.isEmpty()) {
              box.union(instanceBox);
            }
          }
        } else {
          const childBox = new THREE.Box3().setFromObject(child);
          if (!childBox.isEmpty()) {
            box.union(childBox);
          }
        }
      }
    });
    
    return box;
  }, []);

  // Helper to synchronously align loaded models relative to the anchor origin
  const alignModels = useCallback((loadedModels: string[], localOrigins: Record<string, {x: number, y: number, z: number}>) => {
    if (!worldRef.current) return;
    const scene = worldRef.current.scene.three as THREE.Scene;
    
    const anchorModelName = loadedModels.find(name => localOrigins[name]);
    if (!anchorModelName) return;
    
    const anchorOrigin = localOrigins[anchorModelName];
    
    loadedModels.forEach((name) => {
      const modelObj = scene.children.find(child => child.name === name);
      if (modelObj) {
        const origin = localOrigins[name];
        if (origin) {
          const dx = origin.x - anchorOrigin.x;
          const dy = origin.y - anchorOrigin.y;
          const dz = origin.z - anchorOrigin.z;
          
          modelObj.position.set(dx, dy, dz);
          modelObj.updateMatrixWorld(true);
          console.log(`🌐 Synchronously aligned model "${name}" position to relative offset: (${dx.toFixed(3)}, ${dy.toFixed(3)}, ${dz.toFixed(3)})`);
        } else {
          modelObj.position.set(0, 0, 0);
          modelObj.updateMatrixWorld(true);
        }
      }
    });
  }, []);

  // Auto zoom helper
  const autoZoomToModel = useCallback((object: THREE.Object3D) => {
    if (!worldRef.current) return;
    try {
      const box = computeObjectBounds(object);
      if (!box.isEmpty()) {
        worldRef.current.camera.controls.fitToBox(box, true);
        console.log('📐 Auto-zoomed to model using bounding box');
      } else {
        worldRef.current.camera.controls.fitToSphere(object, true);
      }
    } catch (e) {
      console.warn('Auto-zoom failed:', e);
      try {
        worldRef.current.camera.controls.fitToSphere(object, true);
      } catch (err) {}
    }
  }, [computeObjectBounds]);

  // Initialize the 3D scene
  useEffect(() => {
    if (!containerRef.current) return;
    let active = true;
    let handleClick: (event: MouseEvent) => void;
    let handleMouseMove: (event: MouseEvent) => void;

    const init = async () => {
      try {
        const components = new OBC.Components();
        if (!active) {
          components.dispose();
          return;
        }
        componentsRef.current = components;

        const worlds = components.get(OBC.Worlds);
        const world = worlds.create<
          OBC.SimpleScene,
          OBC.OrthoPerspectiveCamera,
          OBC.SimpleRenderer
        >();

        world.scene = new OBC.SimpleScene(components);
        world.renderer = new OBC.SimpleRenderer(components, containerRef.current!);
        world.camera = new OBC.OrthoPerspectiveCamera(components);

        // MUST init components first before anything else
        components.init();

        // Setup scene (must come after init)
        world.scene.setup();
        world.scene.three.background = new THREE.Color(0xd4f1f9); // Light cyan

        // Setup camera for large infrastructure models (roads can be 10+ km)
        world.camera.threePersp.near = 0.5;
        world.camera.threePersp.far = 200000;
        world.camera.threePersp.updateProjectionMatrix();

        world.camera.threeOrtho.near = 0.5;
        world.camera.threeOrtho.far = 200000;
        world.camera.threeOrtho.updateProjectionMatrix();

        world.camera.controls.setLookAt(100, 100, 100, 0, 0, 0);

        // Subscribe to projection changes
        world.camera.projection.onChanged.add((activeCamera: THREE.Camera) => {
          const type = activeCamera instanceof THREE.OrthographicCamera ? 'Orthographic' : 'Perspective';
          if (active) {
            setState(prev => ({ ...prev, projectionMode: type }));
          }
        });

        // Tune camera control speeds — extra slow for large infrastructure (km-scale)
        const controls = world.camera.controls as any;
        if (controls.dollySpeed !== undefined) controls.dollySpeed = 0.5;
        if (controls.truckSpeed !== undefined) controls.truckSpeed = 1.0;
        if (controls.azimuthRotateSpeed !== undefined) controls.azimuthRotateSpeed = 0.5;
        if (controls.polarRotateSpeed !== undefined) controls.polarRotateSpeed = 0.5;
        controls.dollyToCursor = true;   // Zoom toward mouse cursor
        controls.infinityDolly = false;  // Don't zoom past target
        controls.maxDistance = 1000000;  // Allow zooming out extremely far (1000 km)
        controls.minZoom = 0.0001;       // Allow zooming out extremely far in Orthographic mode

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
          if (!active) {
            components.dispose();
            return;
          }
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
          if (!active) {
            components.dispose();
            return;
          }
          console.log('✅ IfcLoader initialized');
        } catch (e) {
          console.warn('IfcLoader setup warning:', e);
        }

        worldRef.current = world;

        // Setup click-to-pick element handler for Properties panel
        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();

        handleClick = async (event: MouseEvent) => {
          if (!worldRef.current || !componentsRef.current) return;
          const canvas = containerRef.current;
          if (!canvas) return;

          const rect = canvas.getBoundingClientRect();
          mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
          mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

          const camera = worldRef.current.camera.three;
          raycaster.setFromCamera(mouse, camera);

          const scene = worldRef.current.scene.three;
          const models = scene.children.filter((child: THREE.Object3D) => 
            stateRef.current.loadedModels.includes(child.name)
          );
          const intersects = raycaster.intersectObjects(models.length > 0 ? models : scene.children, true);

          if (intersects.length > 0) {
            const hit = intersects[0];
            const mesh = hit.object;

            // Build properties from the hit
            const props: Record<string, any> = {};

            // Resolve Express ID using all possible methods
            let resolvedExpressID: number | null = null;

            // Method 1: Check OBC Fragment instance itemID
            if ((mesh as any).fragment && hit.instanceId !== undefined) {
              const fragment = (mesh as any).fragment;
              if (typeof fragment.getItemID === 'function') {
                const id = fragment.getItemID(hit.instanceId);
                if (id && !isNaN(id) && id > 0) {
                  resolvedExpressID = id;
                }
              }
            }

            // Method 2: Check geometry 'expressID' attribute (for InstancedMesh or simple Mesh)
            const meshAsMesh = mesh as THREE.Mesh;
            if (!resolvedExpressID && meshAsMesh.geometry) {
              const idAttr = meshAsMesh.geometry.getAttribute?.('expressID');
              if (idAttr) {
                if (hit.instanceId !== undefined && hit.instanceId < idAttr.count) {
                  const id = idAttr.getX(hit.instanceId);
                  if (id && !isNaN(id) && id > 0) resolvedExpressID = id;
                } else {
                  const id = idAttr.getX(0);
                  if (id && !isNaN(id) && id > 0) resolvedExpressID = id;
                }
              }
            }

            // Method 3: Check userData of mesh and its ancestors
            if (!resolvedExpressID) {
              let current: THREE.Object3D | null = mesh;
              while (current) {
                if (current.userData?.expressID !== undefined) {
                  const id = parseInt(current.userData.expressID);
                  if (!isNaN(id) && id > 0) {
                    resolvedExpressID = id;
                    break;
                  }
                }
                if (current.userData?.['Express ID'] !== undefined) {
                  const id = parseInt(current.userData['Express ID']);
                  if (!isNaN(id) && id > 0) {
                    resolvedExpressID = id;
                    break;
                  }
                }
                current = current.parent;
              }
            }

            // Method 4: Parse from mesh name if no other method succeeds
            if (!resolvedExpressID && mesh.name) {
              const id = parseInt(mesh.name);
              if (!isNaN(id) && id > 0) {
                resolvedExpressID = id;
              }
            }

            // Basic mesh info
            props['Tên đối tượng'] = resolvedExpressID ? `Cấu kiện #${resolvedExpressID}` : (mesh.name || 'Unnamed');
            props['Loại'] = mesh.type;
            if (resolvedExpressID) {
              props['Express ID'] = resolvedExpressID;
            }
            if (hit.instanceId !== undefined) {
              props['Instance ID'] = hit.instanceId;
            }

            // Position info
            if (hit.point) {
              lastPickedPointRef.current = hit.point.clone();
              // Try to find if we have a local origin offset to show real VN-2000 coordinates
              let offset = { x: 0, y: 0, z: 0 };
              // We usually only load one main model. If there's an origin, use the first one available
              const origins = Object.values(localOriginsRef.current);
              if (origins.length > 0) {
                offset = origins[0];
              }

              // Compute true position in Three.js space, then map back to IFC space
              // Three.js Y is IFC Z (Elevation). Three.js -Z is IFC Y (North).
              const realX = hit.point.x + offset.x;
              const realY = -(hit.point.z + offset.z);
              const realZ = hit.point.y + offset.y;

              props['X'] = realX.toFixed(3);
              props['Y'] = realY.toFixed(3);
              props['Z'] = realZ.toFixed(3);
              if (offset.x !== 0 || offset.y !== 0) {
                props['Hệ tọa độ'] = 'VN-2000 (Đã khôi phục)';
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
            const expressID = props['Express ID'] !== undefined ? props['Express ID'] : null;
            if (active) {
              selectElementRef.current(expressID, mesh, hit.instanceId);
            }
            console.log('🎯 Selected element:', props);
          } else {
            // Click on empty space - deselect
            lastPickedPointRef.current = null;
            if (active) {
              selectElementRef.current(null);
            }
          }
        };

        const hoverRaycaster = new THREE.Raycaster();
        const hoverMouse = new THREE.Vector2();

        handleMouseMove = (event: MouseEvent) => {
          const canvas = containerRef.current;
          if (!canvas || !worldRef.current) return;

          const georef = projectGeorefRef.current;
          if (georef.easting === null || georef.northing === null) {
            const el = document.getElementById('vn2000-coordinates');
            if (el) el.innerHTML = '';
            return;
          }

          const rect = canvas.getBoundingClientRect();
          hoverMouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
          hoverMouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

          const camera = worldRef.current.camera.three;
          hoverRaycaster.setFromCamera(hoverMouse, camera);

          const scene = worldRef.current.scene.three;
          const models = scene.children.filter((child: THREE.Object3D) => 
            stateRef.current.loadedModels.includes(child.name)
          );
          const intersects = hoverRaycaster.intersectObjects(models.length > 0 ? models : scene.children, true);

          const el = document.getElementById('vn2000-coordinates');
          if (intersects.length > 0) {
            const hit = intersects[0];
            const pt = hit.point;

            let offset = { x: 0, y: 0, z: 0 };
            const origins = Object.values(localOriginsRef.current);
            if (origins.length > 0) {
              offset = origins[0];
            }

            const localX = pt.x + offset.x;
            const localY = pt.y + offset.y;
            const localZ = pt.z + offset.z;

            const gocZ = georef.height !== null ? georef.height : 0;
            const vnHeight = gocZ + localY;

            const rotDegree = georef.rotation || 0;
            const theta = (rotDegree * Math.PI) / 180;
            
            const dx = localX;
            const dy = -localZ;

            const vnEasting = georef.easting + dx * Math.cos(theta) - dy * Math.sin(theta);
            const vnNorthing = georef.northing + dx * Math.sin(theta) + dy * Math.cos(theta);

            if (el) {
              el.innerHTML = `📍 VN-2000: X = ${vnNorthing.toLocaleString('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}m | Y = ${vnEasting.toLocaleString('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}m | H = ${vnHeight.toLocaleString('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}m`;
            }
          } else {
            if (el) el.innerHTML = '';
          }
        };

        containerRef.current?.addEventListener('click', handleClick);
        containerRef.current?.addEventListener('mousemove', handleMouseMove);

        (window as any).threeScene = world.scene.three;
        (window as any).components = components;

        if (active) {
          setState(prev => ({ ...prev, isReady: true, error: null }));
          console.log('🧊 BIM Viewer initialized successfully');
        }
      } catch (err: any) {
        if (active) {
          console.error('Failed to init viewer:', err);
          setState(prev => ({ ...prev, error: err.message }));
        }
      }
    };

    init();

    return () => {
      active = false;
      const canvas = containerRef.current;
      if (canvas) {
        canvas.removeEventListener('click', handleClick);
        canvas.removeEventListener('mousemove', handleMouseMove);
      }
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
      model.object.name = name;
      worldRef.current.scene.three.add(model.object);

      const nextLoadedModels = [...stateRef.current.loadedModels, name];
      const nextLocalOrigins = stateRef.current.localOrigins;

      setState(prev => ({
        ...prev,
        isLoading: false,
        loadedModels: nextLoadedModels,
        loadProgress: '',
      }));

      alignModels(nextLoadedModels, nextLocalOrigins);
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
      
      const activeProjectId = localStorage.getItem('activeProjectId');
      if (activeProjectId) {
        formData.append('projectId', activeProjectId);
      }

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
      const glbUrl = `/api/fragments/${encodeURIComponent(modelName)}`;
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
      gltf.scene.name = file.name;
      worldRef.current.scene.three.add(gltf.scene);

      const nextLoadedModels = [...stateRef.current.loadedModels, file.name];
      const nextLocalOrigins = result.fragment.localOrigin ? {
        ...stateRef.current.localOrigins,
        [file.name]: result.fragment.localOrigin
      } : stateRef.current.localOrigins;

      setState(prev => ({
        ...prev,
        isLoading: false,
        loadedModels: nextLoadedModels,
        loadProgress: '',
        localOrigins: nextLocalOrigins
      }));

      alignModels(nextLoadedModels, nextLocalOrigins);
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
        let localOrigin: any = null;
        try {
          const metaRes = await fetch(`/api/fragments/${encodeURIComponent(name)}/metadata`);
          if (metaRes.ok) {
            const meta = await metaRes.json();
            if (meta.localOrigin) {
              localOrigin = meta.localOrigin;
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
        gltf.scene.name = name;
        worldRef.current.scene.three.add(gltf.scene);

        const nextLoadedModels = [...stateRef.current.loadedModels, name];
        const nextLocalOrigins = localOrigin ? {
          ...stateRef.current.localOrigins,
          [name]: localOrigin
        } : stateRef.current.localOrigins;

        setState(prev => ({
          ...prev,
          isLoading: false,
          loadedModels: nextLoadedModels,
          loadProgress: '',
          localOrigins: nextLocalOrigins
        }));

        alignModels(nextLoadedModels, nextLocalOrigins);
        autoZoomToModel(gltf.scene);
        console.log(`⚡ Loaded GLB: ${name} (${(totalLength / 1024 / 1024).toFixed(1)} MB)`);
      } else {
        // ⚡ IFC/FRAG → IfcLoader handles full pipeline (parse + render + metadata)
        setState(prev => ({ ...prev, loadProgress: 'Đang parse và render model...' }));

        const ifcLoader = componentsRef.current.get(OBC.IfcLoader);
        const model = await ifcLoader.load(data, true, name);
        model.object.name = name;
        worldRef.current.scene.three.add(model.object);

        const nextLoadedModels = [...stateRef.current.loadedModels, name];
        const nextLocalOrigins = stateRef.current.localOrigins;

        setState(prev => ({
          ...prev,
          isLoading: false,
          loadedModels: nextLoadedModels,
          loadProgress: '',
        }));

        alignModels(nextLoadedModels, nextLocalOrigins);
        autoZoomToModel(model.object);
        console.log(`✅ Loaded model: ${name} (${(totalLength / 1024 / 1024).toFixed(1)} MB)`);
      }
    } catch (err: any) {
      console.error('Failed to load model:', err);
      setState(prev => ({ ...prev, isLoading: false, error: `Load error: ${err.message}`, loadProgress: '' }));
    }
  }, [autoZoomToModel]);

  // Zoom to fit all models safely using custom Box3 bounding box of loaded models
  const zoomToFit = useCallback(() => {
    if (!worldRef.current) return;
    try {
      const scene = worldRef.current.scene.three as THREE.Scene;
      const box = new THREE.Box3();
      let hasValidMeshes = false;

      // Only traverse objects that belong to the loaded models to avoid grids, clip planes, helpers, etc.
      const loadedModelObjects = scene.children.filter(child => 
        stateRef.current.loadedModels.includes(child.name)
      );

      if (loadedModelObjects.length > 0) {
        loadedModelObjects.forEach((modelObj) => {
          const modelBox = computeObjectBounds(modelObj);
          if (!modelBox.isEmpty()) {
            box.union(modelBox);
            hasValidMeshes = true;
          }
        });
      } else {
        // Fallback to traversing all scene elements (excluding grids/helpers) if no models matched
        scene.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const isHelper = child.name?.toLowerCase().includes('grid') || 
                             child.name?.toLowerCase().includes('helper') ||
                             child.parent?.name?.toLowerCase().includes('grid') ||
                             child.parent?.name?.toLowerCase().includes('helper') ||
                             child.parent?.constructor?.name?.toLowerCase().includes('grid') ||
                             child.parent?.constructor?.name?.toLowerCase().includes('helper');
            if (!isHelper) {
              const childBox = computeObjectBounds(child);
              if (!childBox.isEmpty()) {
                box.union(childBox);
                hasValidMeshes = true;
              }
            }
          }
        });
      }

      if (hasValidMeshes && !box.isEmpty()) {
        worldRef.current.camera.controls.fitToBox(box, true);
        console.log('📐 Safe Zoom-To-Fit using custom bounding box of loaded models:', box);
      } else {
        worldRef.current.camera.controls.fitToSphere(scene, true);
      }
    } catch (e) {
      console.warn('zoomToFit failed, trying fallback:', e);
      try {
        worldRef.current.camera.controls.fitToSphere(worldRef.current.scene.three, true);
      } catch (err) {
        console.error('Final fallback zoomToFit failed:', err);
      }
    }
  }, [computeObjectBounds]);

  // Reset camera view - now centers on the loaded models
  const resetView = useCallback(() => {
    zoomToFit();
  }, [zoomToFit]);

  // Zoom to a specific model's bounding box
  const zoomToModel = useCallback((name: string) => {
    if (!worldRef.current) return;
    try {
      const scene = worldRef.current.scene.three as THREE.Scene;
      const modelObj = scene.children.find(child => child.name === name);
      if (modelObj) {
        const box = computeObjectBounds(modelObj);
        if (!box.isEmpty()) {
          worldRef.current.camera.controls.fitToBox(box, true);
          console.log(`📐 Zoomed to model ${name}:`, box);
        }
      }
    } catch (e) {
      console.warn(`zoomToModel failed for ${name}:`, e);
    }
  }, [computeObjectBounds]);

  // Zoom to selected element
  const zoomToSelected = useCallback(() => {
    if (!worldRef.current) return;
    try {
      const selected = selectedMeshInfoRef.current;
      const controls = worldRef.current.camera.controls as any;
      
      if (selected && selected.mesh) {
        let box = new THREE.Box3();
        
        if (selected.isInstanced && selected.instanceId !== undefined) {
          const instMesh = selected.mesh as THREE.InstancedMesh;
          instMesh.updateMatrixWorld(true);
          const matrix = new THREE.Matrix4();
          instMesh.getMatrixAt(selected.instanceId, matrix);
          
          // Multiply instance matrix by instMesh world matrix to get direct world transform
          const worldMatrix = new THREE.Matrix4().multiplyMatrices(instMesh.matrixWorld, matrix);
          
          const geom = instMesh.geometry;
          if (geom.boundingBox === null) {
            geom.computeBoundingBox();
          }
          box.copy(geom.boundingBox!).applyMatrix4(worldMatrix);
        } else {
          selected.mesh.updateMatrixWorld(true);
          box.setFromObject(selected.mesh);
        }
        
        if (!box.isEmpty()) {
          // If the box is too small, expand it to at least 2 meters on each side so we don't zoom in too close
          const size = box.getSize(new THREE.Vector3());
          if (size.x < 2 || size.y < 2 || size.z < 2) {
            const center = box.getCenter(new THREE.Vector3());
            box.setFromCenterAndSize(center, new THREE.Vector3(Math.max(size.x, 2), Math.max(size.y, 2), Math.max(size.z, 2)));
          }
          controls.fitToBox(box, true);
          console.log('🎯 Zoomed to selected element using fitToBox:', box);
        }
      } else if (stateRef.current.selectedElement && stateRef.current.selectedElement['Express ID']) {
        // Fallback: search scene for the express ID
        const expressID = stateRef.current.selectedElement['Express ID'];
        const scene = worldRef.current.scene.three as THREE.Scene;
        let targetMesh: THREE.Object3D | undefined;
        let targetInstanceId: number | undefined;
        
        scene.traverse((child) => {
          if (targetMesh) return;
          if (child instanceof THREE.Mesh) {
            if (child instanceof THREE.InstancedMesh) {
              const idAttr = child.geometry?.getAttribute?.('expressID');
              if (idAttr) {
                for (let i = 0; i < child.count; i++) {
                  if (idAttr.getX(i) === expressID) {
                    targetMesh = child;
                    targetInstanceId = i;
                    return;
                  }
                }
              }
            } else {
              if (child.userData?.expressID === expressID || child.userData?.['Express ID'] === expressID || parseInt(child.name) === expressID) {
                targetMesh = child;
              }
            }
          }
        });
        
        if (targetMesh) {
          let box = new THREE.Box3();
          if (targetMesh instanceof THREE.InstancedMesh && targetInstanceId !== undefined) {
            targetMesh.updateMatrixWorld(true);
            const matrix = new THREE.Matrix4();
            targetMesh.getMatrixAt(targetInstanceId, matrix);
            
            const worldMatrix = new THREE.Matrix4().multiplyMatrices(targetMesh.matrixWorld, matrix);
            const geom = targetMesh.geometry;
            if (geom.boundingBox === null) {
              geom.computeBoundingBox();
            }
            box.copy(geom.boundingBox!).applyMatrix4(worldMatrix);
          } else {
            targetMesh.updateMatrixWorld(true);
            box.setFromObject(targetMesh);
          }
          
          if (!box.isEmpty()) {
            const size = box.getSize(new THREE.Vector3());
            if (size.x < 2 || size.y < 2 || size.z < 2) {
              const center = box.getCenter(new THREE.Vector3());
              box.setFromCenterAndSize(center, new THREE.Vector3(Math.max(size.x, 2), Math.max(size.y, 2), Math.max(size.z, 2)));
            }
            controls.fitToBox(box, true);
            console.log('🎯 Zoomed to selected element (fallback) using fitToBox:', box);
          }
        }
      }
    } catch (e) {
      console.warn('zoomToSelected failed:', e);
    }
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

  // Set background color
  const setBackgroundColor = useCallback((color: string) => {
    if (!worldRef.current) return;
    worldRef.current.scene.three.background = new THREE.Color(color);
  }, []);

  // Show visual marker in 3D scene
  const showMarker = useCallback((threeX: number, threeY: number, threeZ: number) => {
    if (!worldRef.current) return;
    const scene = worldRef.current.scene.three as THREE.Scene;

    // Clear old marker if exists
    if (markerRef.current) {
      scene.remove(markerRef.current);
      markerRef.current.geometry.dispose();
      if (Array.isArray(markerRef.current.material)) {
        markerRef.current.material.forEach(m => m.dispose());
      } else {
        markerRef.current.material.dispose();
      }
      markerRef.current = null;
    }

    // Create a 3D sphere marker
    const geometry = new THREE.SphereGeometry(0.4, 16, 16);
    const material = new THREE.MeshBasicMaterial({
      color: 0xef4444, // Red color
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.9
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(threeX, threeY, threeZ);
    mesh.renderOrder = 99999;
    scene.add(mesh);
    markerRef.current = mesh;
  }, []);

  // Clear visual marker from 3D scene
  const clearMarker = useCallback(() => {
    if (!worldRef.current || !markerRef.current) return;
    const scene = worldRef.current.scene.three as THREE.Scene;
    scene.remove(markerRef.current);
    markerRef.current.geometry.dispose();
    if (Array.isArray(markerRef.current.material)) {
      markerRef.current.material.forEach(m => m.dispose());
    } else {
      markerRef.current.material.dispose();
    }
    markerRef.current = null;
  }, []);

  // Get camera position for BCF
  const getCameraPosition = useCallback((clientX?: number, clientY?: number) => {
    if (!worldRef.current) return null;
    const camera = worldRef.current.camera.three as THREE.PerspectiveCamera;
    
    // Default target
    let target = worldRef.current.camera.controls.getTarget(new THREE.Vector3());

    // If clientX and clientY are provided, do a raycast to find the exact clicked point
    if (clientX !== undefined && clientY !== undefined && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(worldRef.current.scene.three.children, true);
      if (intersects.length > 0) {
        target = intersects[0].point;
      }
    } else if (lastPickedPointRef.current) {
      // Use the last picked point if available
      target = lastPickedPointRef.current;
    }

    let offset = { x: 0, y: 0, z: 0 };
    const origins = Object.values(state.localOrigins);
    if (origins.length > 0) offset = origins[0];

    return {
      x: camera.position.x + offset.x,
      y: -(camera.position.z + offset.z),
      z: camera.position.y + offset.y,
      tx: target.x + offset.x,
      ty: -(target.z + offset.z),
      tz: target.y + offset.y,
    };
  }, [state.localOrigins]);

  // Set camera position (BCF coordinate mapping to Three.js)
  const setCameraPosition = useCallback((pos: { x: number; y: number; z: number; tx: number; ty: number; tz: number }) => {
    if (!worldRef.current) return;
    let offset = { x: 0, y: 0, z: 0 };
    const origins = Object.values(state.localOrigins);
    if (origins.length > 0) offset = origins[0];

    const threeX = pos.x - offset.x;
    const threeY = pos.z - offset.y;
    const threeZ = -pos.y - offset.z;

    const threeTx = pos.tx - offset.x;
    const threeTy = pos.tz - offset.y;
    const threeTz = -pos.ty - offset.z;

    worldRef.current.camera.controls.setLookAt(
      threeX, threeY, threeZ,
      threeTx, threeTy, threeTz,
      true
    );

    // Render visual marker at the target coordinate on the object
    showMarker(threeTx, threeTy, threeTz);
  }, [state.localOrigins, showMarker]);

  // Take screenshot
  const takeScreenshot = useCallback(() => {
    if (!worldRef.current) return null;
    const renderer = worldRef.current.renderer.three as THREE.WebGLRenderer;
    renderer.render(worldRef.current.scene.three, worldRef.current.camera.three);
    return renderer.domElement.toDataURL('image/png');
  }, []);

  // Align loaded models based on their localOrigins relative to the first loaded model
  useEffect(() => {
    if (!worldRef.current) return;
    const scene = worldRef.current.scene.three as THREE.Scene;
    
    // Find the first model that has a localOrigin to act as the coordinate anchor
    const anchorModelName = state.loadedModels.find(name => state.localOrigins[name]);
    if (!anchorModelName) return;
    
    const anchorOrigin = state.localOrigins[anchorModelName];
    
    state.loadedModels.forEach((name) => {
      const modelObj = scene.children.find(child => child.name === name);
      if (modelObj) {
        const origin = state.localOrigins[name];
        if (origin) {
          const isModelGeoreferenced = Math.abs(origin.x) > 1000;
          const isAnchorGeoreferenced = Math.abs(anchorOrigin.x) > 1000;
          
          if (isModelGeoreferenced === isAnchorGeoreferenced) {
            const dx = origin.x - anchorOrigin.x;
            const dy = origin.y - anchorOrigin.y;
            const dz = origin.z - anchorOrigin.z;
            
            modelObj.position.set(dx, dy, dz);
            console.log(`🌐 Aligned model "${name}" position to relative offset: (${dx.toFixed(3)}, ${dy.toFixed(3)}, ${dz.toFixed(3)})`);
          } else {
            modelObj.position.set(0, 0, 0);
            console.log(`🌐 Skip relative alignment for "${name}" (mismatched georeferencing status)`);
          }
        } else {
          modelObj.position.set(0, 0, 0);
        }
      }
    });
  }, [state.loadedModels, state.localOrigins]);

  // Keyboard event listeners and update loop for Walk Mode
  useEffect(() => {
    if (!state.isReady || !worldRef.current) return;
    const camera = worldRef.current.camera;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (camera.mode.id !== 'FirstPerson') return;
      const activeEl = document.activeElement;
      if (activeEl && (
        activeEl.tagName === 'INPUT' || 
        activeEl.tagName === 'TEXTAREA' || 
        activeEl.getAttribute('contenteditable') === 'true'
      )) {
        return;
      }
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) {
        pressedKeys.current[key] = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) {
        pressedKeys.current[key] = false;
      }
    };

    const handleBlur = () => {
      pressedKeys.current = {
        w: false, a: false, s: false, d: false,
        q: false, e: false,
        arrowup: false, arrowdown: false, arrowleft: false, arrowright: false,
        shift: false
      };
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    const clock = new THREE.Clock();

    const onBeforeUpdateHandler = () => {
      if (camera.mode.id !== 'FirstPerson') return;

      const delta = Math.min(clock.getDelta(), 0.1);
      const walkSpeed = 15;
      const hasShift = pressedKeys.current.shift;
      const speed = hasShift ? walkSpeed * 2.5 : walkSpeed;
      const distance = speed * delta;

      const controls = camera.controls;
      if (!controls) return;

      if (pressedKeys.current.w || pressedKeys.current.arrowup) {
        controls.forward(distance, false);
      }
      if (pressedKeys.current.s || pressedKeys.current.arrowdown) {
        controls.forward(-distance, false);
      }
      if (pressedKeys.current.d || pressedKeys.current.arrowright) {
        controls.truck(distance, 0, false);
      }
      if (pressedKeys.current.a || pressedKeys.current.arrowleft) {
        controls.truck(-distance, 0, false);
      }
      if (pressedKeys.current.e) {
        controls.truck(0, distance, false);
      }
      if (pressedKeys.current.q) {
        controls.truck(0, -distance, false);
      }
    };

    camera.onBeforeUpdate.add(onBeforeUpdateHandler);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      if (camera && camera.onBeforeUpdate) {
        camera.onBeforeUpdate.remove(onBeforeUpdateHandler);
      }
    };
  }, [state.isReady]);

  const setNavigationMode = useCallback((mode: 'Orbit' | 'FirstPerson') => {
    if (!worldRef.current) return;
    worldRef.current.camera.set(mode);
    setState(prev => ({ ...prev, navigationMode: mode }));
  }, []);

  const toggleProjection = useCallback(async () => {
    if (!worldRef.current) return;
    await worldRef.current.camera.projection.toggle();
  }, []);

  const alignCamera = useCallback(async (face: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back') => {
    if (!worldRef.current) return;
    const camera = worldRef.current.camera;
    const controls = camera.controls;

    // Exit FirstPerson walk mode when aligning views
    if (camera.mode.id === 'FirstPerson') {
      camera.set('Orbit');
      setState(prev => ({ ...prev, navigationMode: 'Orbit' }));
    }

    const target = new THREE.Vector3();
    controls.getTarget(target);
    const distance = controls.distance || 15;

    switch (face) {
      case 'top':
        await controls.setLookAt(target.x, target.y + distance, target.z + 0.001, target.x, target.y, target.z, true);
        break;
      case 'bottom':
        await controls.setLookAt(target.x, target.y - distance, target.z - 0.001, target.x, target.y, target.z, true);
        break;
      case 'front':
        await controls.setLookAt(target.x, target.y, target.z + distance, target.x, target.y, target.z, true);
        break;
      case 'back':
        await controls.setLookAt(target.x, target.y, target.z - distance, target.x, target.y, target.z, true);
        break;
      case 'left':
        await controls.setLookAt(target.x - distance, target.y, target.z, target.x, target.y, target.z, true);
        break;
      case 'right':
        await controls.setLookAt(target.x + distance, target.y, target.z, target.x, target.y, target.z, true);
        break;
    }
  }, []);

  // Set visibility of entire loaded model
  const setModelVisibility = useCallback((name: string, visible: boolean) => {
    if (!worldRef.current) return;
    const scene = worldRef.current.scene.three as THREE.Scene;
    // Find the model root object by name in scene children
    const modelObj = scene.children.find(child => child.name === name);
    if (modelObj) {
      modelObj.visible = visible;
      console.log(`👁️ Set model visibility of "${name}" to ${visible}`);
    } else {
      // Fallback: search deep in the scene tree
      scene.traverse((child) => {
        if (child.name === name) {
          child.visible = visible;
          console.log(`👁️ Set sub-object visibility of "${name}" to ${visible}`);
        }
      });
    }
  }, []);

  // Set visibility of specific elements within a model
  const setElementsVisibility = useCallback(async (modelId: string, localIds: number[], visible: boolean) => {
    if (!componentsRef.current || !worldRef.current) return;

    // 1. Try Fragment-based hiding (for models loaded via IfcLoader/FragmentsManager)
    try {
      const fragmentsManager = componentsRef.current.get(OBC.FragmentsManager);
      if (fragmentsManager.list.has(modelId)) {
        const hider = componentsRef.current.get(OBC.Hider);
        const items = { [modelId]: new Set(localIds) };
        await hider.set(visible, items);
      }
    } catch (e) {
      console.warn("Fragment hider failed:", e);
    }

    // 2. Always traverse the Three.js scene (for models loaded via GLTFLoader/GLB paths)
    try {
      const scene = worldRef.current.scene.three as THREE.Scene;
      const idsSet = new Set(localIds.map(String));
      scene.traverse((child) => {
        // Match child name, expressID or "Express ID" in userData
        if (idsSet.has(child.name) || 
            (child.userData?.expressID && localIds.includes(child.userData.expressID)) ||
            (child.userData?.['Express ID'] && localIds.includes(child.userData['Express ID']))) {
          child.visible = visible;
        }
      });
    } catch (e) {
      console.warn("Three.js object visibility toggle failed:", e);
    }
  }, []);

  // Unload loaded model
  const unloadModel = useCallback(async (name: string) => {
    if (!worldRef.current) return;
    try {
      const scene = worldRef.current.scene.three as THREE.Scene;

      // 1. Find and remove from Three.js scene
      const modelObj = scene.children.find(child => child.name === name);
      if (modelObj) {
        scene.remove(modelObj);

        // Deep dispose geometries and materials to avoid memory leaks
        modelObj.traverse((child: any) => {
          if (child.isMesh) {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
              if (Array.isArray(child.material)) {
                child.material.forEach((mat: any) => mat.dispose());
              } else {
                child.material.dispose();
              }
            }
          }
        });
        console.log(`🗑️ Removed "${name}" from scene`);
      }

      // 2. Clean up from FragmentsManager
      if (componentsRef.current) {
        try {
          const fragmentsManager = componentsRef.current.get(OBC.FragmentsManager);
          // Find the model by checking name inside fragmentsManager.list
          for (const [id, model] of fragmentsManager.list) {
            if (model.object.name === name || id === name) {
              await fragmentsManager.core.disposeModel(id);
              console.log(`🗑️ Disposed model "${name}" (ID: ${id}) from FragmentsModels`);
              break;
            }
          }
        } catch (e) {
          console.warn("Failed to dispose model from FragmentsManager:", e);
        }
      }

      // 3. Update React state
      setState(prev => ({
        ...prev,
        loadedModels: prev.loadedModels.filter(m => m !== name),
      }));

    } catch (err) {
      console.error(`Failed to unload model ${name}:`, err);
    }
  }, []);

  // Render and update map background tiles
  const updateMapBackground = useCallback(async (
    lat: number,
    lon: number,
    zoom: number,
    style: 'satellite' | 'light' | 'dark' | 'osm',
    heightOffset: number
  ) => {
    if (!worldRef.current) return;
    const scene = worldRef.current.scene.three as THREE.Scene;

    // 1. Remove old map group if exists
    if (mapGroupRef.current) {
      scene.remove(mapGroupRef.current);
      mapGroupRef.current.traverse((child: any) => {
        if (child.isMesh) {
          if (child.geometry) child.geometry.dispose();
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach((mat: any) => mat.dispose());
            } else {
              child.material.dispose();
            }
          }
        }
      });
      mapGroupRef.current = null;
    }

    // 2. Compute WGS84 center for the model origin (0, 0) in Three.js
    const origins = Object.values(stateRef.current.localOrigins);
    const hasOrigin = origins.length > 0;
    const anchor = hasOrigin ? origins[0] : { x: 0, y: 0, z: 0 };
    
    let mapLat = lat;
    let mapLon = lon;

    if (hasOrigin && Math.abs(anchor.x) > 1000) {
      const localEasting = anchor.x;
      const localNorthing = -anchor.z;
      
      // Project the database project center to VN-2000
      const proj = findBestProjection(lat, lon, localEasting, localNorthing);
      
      // Compute differences in meters
      const dE = localEasting - proj.easting;
      const dN = localNorthing - proj.northing;
      
      // Convert to WGS84 degree offset
      const latDegreeMeters = 111132;
      const lonDegreeMeters = 111320 * Math.cos((lat * Math.PI) / 180);
      
      const dLat = dN / latDegreeMeters;
      const dLon = dE / lonDegreeMeters;
      
      mapLat = lat + dLat;
      mapLon = lon + dLon;
      
      console.log(`🌐 Model origin georeferenced to WGS84: ${mapLat.toFixed(6)}, ${mapLon.toFixed(6)} (VN-2000 Meridian ${proj.meridian} Scale ${proj.scale})`);
    } else {
      console.log(`🌐 Model is in local coordinates. Using project coordinates: ${mapLat.toFixed(6)}, ${mapLon.toFixed(6)}`);
    }

    // Compute automatic height offset to place map below the lowest point of the model (prevent overlaying)
    let mapY = heightOffset;
    if (worldRef.current && scene) {
      let minY = Infinity;
      scene.traverse((child: any) => {
        // Check if child is a mesh belonging to loaded models
        if (child.isMesh) {
          const parentName = child.parent?.name || '';
          if (stateRef.current.loadedModels.includes(child.name) || stateRef.current.loadedModels.includes(parentName)) {
            const meshChild = child as THREE.Mesh;
            if (meshChild.geometry) {
              if (!meshChild.geometry.boundingBox) meshChild.geometry.computeBoundingBox();
              const box = meshChild.geometry.boundingBox;
              if (box) {
                const worldMin = new THREE.Vector3(0, box.min.y, 0).applyMatrix4(meshChild.matrixWorld);
                if (worldMin.y < minY) {
                  minY = worldMin.y;
                }
              }
            }
          }
        }
      });
      if (minY !== Infinity) {
        // Place map at least 0.5 meters below the lowest point of the model
        mapY = Math.min(heightOffset, minY - 0.5);
        console.log(`🌐 Auto-adjusted map background height to Y=${mapY.toFixed(2)} (Model minY=${minY.toFixed(2)})`);
      }
    }

    // 3. Compute tile coordinates
    const tileX = lon2tile(mapLon, zoom);
    const tileY = lat2tile(mapLat, zoom);
    const tileSizeMeters = getTileSizeMeters(mapLat, zoom);

    // Compute fractional offsets
    const fractionalX = ((mapLon + 180) / 360) * Math.pow(2, zoom);
    const fractionalY = ((1 - Math.log(Math.tan(mapLat * Math.PI / 180) + 1 / Math.cos(mapLat * Math.PI / 180)) / Math.PI) / 2) * Math.pow(2, zoom);
    const dx_fractional = fractionalX - tileX;
    const dy_fractional = fractionalY - tileY;

    // Create map group
    const mapGroup = new THREE.Group();
    mapGroup.name = 'map-background';

    // Create texture loader with CORS enabled
    const textureLoader = new THREE.TextureLoader();
    textureLoader.setCrossOrigin('anonymous');

    // Compute dynamic grid radius based on zoom level to maintain large map coverage:
    // - Zoom <= 15: 3x3 grid (radius 1, coverage ~7.1 km)
    // - Zoom 16:    5x5 grid (radius 2, coverage ~3.0 km)
    // - Zoom 17:    7x7 grid (radius 3, coverage ~2.1 km)
    // - Zoom >= 18: 9x9 grid (radius 4, coverage ~1.3 km)
    let gridRadius = 1;
    if (zoom === 16) gridRadius = 2;
    else if (zoom === 17) gridRadius = 3;
    else if (zoom >= 18) gridRadius = 4;

    const tileRange: number[] = [];
    for (let i = -gridRadius; i <= gridRadius; i++) {
      tileRange.push(i);
    }

    for (const dx of tileRange) {
      for (const dy of tileRange) {
        const tx = tileX + dx;
        const ty = tileY + dy;

        // Construct URL based on style
        let tileUrl = '';
        if (style === 'light') {
          tileUrl = `https://basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${tx}/${ty}.png`;
        } else if (style === 'dark') {
          tileUrl = `https://basemaps.cartocdn.com/dark_all/${zoom}/${tx}/${ty}.png`;
        } else if (style === 'satellite') {
          tileUrl = `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
        } else {
          tileUrl = `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`;
        }

        // Create geometry and material
        const geometry = new THREE.PlaneGeometry(tileSizeMeters, tileSizeMeters);
        const material = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          depthWrite: false,
        });

        // Load texture asynchronously
        textureLoader.load(tileUrl, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          material.map = texture;
          material.needsUpdate = true;
        }, undefined, (err) => {
          console.warn(`Failed to load map tile at ${tx}, ${ty}:`, err);
        });

        const tileMesh = new THREE.Mesh(geometry, material);
        tileMesh.name = `tile_${tx}_${ty}`;
        tileMesh.rotateX(-Math.PI / 2);

        // Position tile mesh relative to Three.js origin (0, 0)
        const xOffset = (dx + 0.5 - dx_fractional) * tileSizeMeters;
        const zOffset = (dy + 0.5 - dy_fractional) * tileSizeMeters;

        tileMesh.position.set(xOffset, mapY, zOffset);
        mapGroup.add(tileMesh);
      }
    }

    mapGroup.position.set(stateRef.current.mapOffsetX, 0, stateRef.current.mapOffsetZ);
    mapGroup.scale.set(stateRef.current.mapScale, 1, stateRef.current.mapScale);
    scene.add(mapGroup);
    mapGroupRef.current = mapGroup;
    console.log(`🌐 Rendered 3x3 map grid around tile (${tileX}, ${tileY}) at zoom ${zoom}, Y=${mapY.toFixed(2)} with offset (${stateRef.current.mapOffsetX}, ${stateRef.current.mapOffsetZ}) and scale ${stateRef.current.mapScale}`);
  }, []);

  // Map actions
  const toggleMap = useCallback((visible: boolean, lat?: number, lon?: number) => {
    setState(prev => {
      const nextCenter = lat !== undefined && lon !== undefined ? { lat, lon } : prev.mapCenter;
      return {
        ...prev,
        mapVisible: visible,
        mapCenter: nextCenter
      };
    });
  }, []);

  const setMapStyle = useCallback((style: 'satellite' | 'light' | 'dark' | 'osm') => {
    setState(prev => ({ ...prev, mapStyle: style }));
  }, []);

  const setMapHeight = useCallback((height: number) => {
    setState(prev => ({ ...prev, mapHeight: height }));
  }, []);

  const setMapZoom = useCallback((zoom: number) => {
    setState(prev => ({ ...prev, mapZoom: zoom }));
  }, []);

  const setMapOffset = useCallback((x: number, z: number) => {
    setState(prev => ({ ...prev, mapOffsetX: x, mapOffsetZ: z }));
  }, []);

  const setMapScale = useCallback((scale: number) => {
    setState(prev => ({ ...prev, mapScale: scale }));
  }, []);

  // Update map group position when offset changes (smooth real-time translation)
  useEffect(() => {
    if (mapGroupRef.current) {
      mapGroupRef.current.position.set(state.mapOffsetX, 0, state.mapOffsetZ);
    }
  }, [state.mapOffsetX, state.mapOffsetZ]);

  // Update map group scale when scale changes (smooth real-time scaling)
  useEffect(() => {
    if (mapGroupRef.current) {
      mapGroupRef.current.scale.set(state.mapScale, 1, state.mapScale);
    }
  }, [state.mapScale]);

  // Map background update effect
  useEffect(() => {
    if (!state.isReady || !worldRef.current) return;
    const scene = worldRef.current.scene.three as THREE.Scene;

    if (!state.mapVisible || !state.mapCenter) {
      if (mapGroupRef.current) {
        scene.remove(mapGroupRef.current);
        mapGroupRef.current.traverse((child: any) => {
          if (child.isMesh) {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
              if (Array.isArray(child.material)) {
                child.material.forEach((mat: any) => mat.dispose());
              } else {
                child.material.dispose();
              }
            }
          }
        });
        mapGroupRef.current = null;
        console.log('🗑️ Removed map background');
      }
      return;
    }

    updateMapBackground(
      state.mapCenter.lat,
      state.mapCenter.lon,
      state.mapZoom,
      state.mapStyle,
      state.mapHeight
    );
  }, [
    state.isReady,
    state.mapVisible,
    state.mapCenter,
    state.mapZoom,
    state.mapStyle,
    state.mapHeight,
    state.localOrigins,
    updateMapBackground
  ]);

  // Dispose
  const dispose = useCallback(() => {
    if (worldRef.current && mapGroupRef.current) {
      try {
        const scene = worldRef.current.scene.three as THREE.Scene;
        scene.remove(mapGroupRef.current);
        mapGroupRef.current.traverse((child: any) => {
          if (child.isMesh) {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
              if (Array.isArray(child.material)) {
                child.material.forEach((mat: any) => mat.dispose());
              } else {
                child.material.dispose();
              }
            }
          }
        });
      } catch (e) {}
    }
    if (componentsRef.current) {
      componentsRef.current.dispose();
      componentsRef.current = null;
    }
  }, []);

  const getSelectedElementCenter = useCallback(() => {
    if (!selectedMeshInfoRef.current || !worldRef.current) return null;
    const { mesh, isInstanced, instanceId } = selectedMeshInfoRef.current;
    try {
      const box = new THREE.Box3();
      if (isInstanced && instanceId !== undefined && (mesh as THREE.InstancedMesh).getMatrixAt) {
        const instMesh = mesh as THREE.InstancedMesh;
        const matrix = new THREE.Matrix4();
        instMesh.getMatrixAt(instanceId, matrix);
        const tempBox = new THREE.Box3().setFromObject(mesh);
        const center = new THREE.Vector3();
        tempBox.getCenter(center);
        center.applyMatrix4(matrix);
        return center;
      } else {
        box.setFromObject(mesh);
        const center = new THREE.Vector3();
        box.getCenter(center);
        return center;
      }
    } catch (e) {
      console.warn('Failed to calculate selected element center:', e);
      return null;
    }
  }, []);

  const project3DTo2D = useCallback((vector: THREE.Vector3) => {
    if (!worldRef.current || !containerRef.current) return null;
    const camera = worldRef.current.camera.three;
    const canvas = containerRef.current;
    const projected = vector.clone().project(camera);
    
    // Check if point is behind the camera
    if (projected.z > 1) {
      return { x: -1000, y: -1000, visible: false };
    }
    
    const rect = canvas.getBoundingClientRect();
    const x = (projected.x * 0.5 + 0.5) * rect.width;
    const y = (-(projected.y * 0.5) + 0.5) * rect.height;
    
    return { x, y, visible: true };
  }, [containerRef]);

  const actions: ViewerActions = {
    loadIfc, loadIfcFile, loadFragmentFromUrl, resetView, toggleClipping,
    zoomToFit, setBackgroundColor, getCameraPosition, setCameraPosition,
    takeScreenshot, dispose,
    setNavigationMode, toggleProjection, alignCamera,
    setModelVisibility, setElementsVisibility, selectElement, unloadModel,
    zoomToModel, zoomToSelected,
    showMarker, clearMarker, setProjectGeoreference,
    toggleMap, setMapStyle, setMapHeight, setMapZoom, setMapOffset, setMapScale,
    getSelectedElementCenter, project3DTo2D
  };

  return { state, actions, componentsRef, worldRef };
}
