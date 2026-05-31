import * as THREE from 'three';

// Mocks for browser globals if run in pure node environment
if (typeof window === 'undefined') {
  (global as any).window = {
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}
if (typeof document === 'undefined') {
  (global as any).document = {
    activeElement: null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

// Test suite runner helper
function describe(name: string, fn: () => void) {
  console.log(`\n=== Running Test Suite: ${name} ===`);
  fn();
}

function it(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    console.error(error);
    process.exit(1);
  }
}

function expect(actual: any) {
  return {
    toBe(expected: any) {
      if (actual !== expected) {
        throw new Error(`Expected ${expected} but got ${actual}`);
      }
    },
    toBeCloseTo(expected: number, precision: number = 3) {
      const diff = Math.abs(actual - expected);
      const tolerance = Math.pow(10, -precision) / 2;
      if (diff > tolerance) {
        throw new Error(`Expected ${actual} to be close to ${expected} within tolerance ${tolerance}`);
      }
    },
    toBeTruthy() {
      if (!actual) {
        throw new Error(`Expected truthy value but got ${actual}`);
      }
    },
    toBeFalsy() {
      if (actual) {
        throw new Error(`Expected falsy value but got ${actual}`);
      }
    },
    toContain(sub: string) {
      if (typeof actual !== 'string' || !actual.includes(sub)) {
        throw new Error(`Expected ${actual} to contain "${sub}"`);
      }
    }
  };
}

// Helper to simulate the ViewCube matrix3d logic from components/ViewCube.tsx
function computeCSSMatrix3d(matrixWorld: THREE.Matrix4): string {
  const threeCameraMatrixWorldInverse = new THREE.Matrix4().copy(matrixWorld).invert();
  const elements = threeCameraMatrixWorldInverse.elements;

  const f = (x: number) => (Math.abs(x) < 1e-10 ? 0 : x);

  // Exact formula from ViewCube.tsx
  return `matrix3d(
    ${f(elements[0])}, ${f(-elements[1])}, ${f(elements[2])}, 0,
    ${f(-elements[4])}, ${f(elements[5])}, ${f(-elements[6])}, 0,
    ${f(elements[8])}, ${f(-elements[9])}, ${f(elements[10])}, 0,
    0, 0, 0, 1
  )`.replace(/\s+/g, ' ');
}

// Helper to simulate Walk Mode navigation update logic from useViewer.ts
function runWalkModeUpdate(
  pressedKeys: Record<string, boolean>,
  delta: number,
  controls: {
    forwardCalled: number[];
    truckCalled: number[][];
    forward: (distance: number, transition: boolean) => void;
    truck: (x: number, y: number, transition: boolean) => void;
  }
) {
  const walkSpeed = 15;
  const hasShift = pressedKeys.shift;
  const speed = hasShift ? walkSpeed * 2.5 : walkSpeed;
  const distance = speed * delta;

  if (pressedKeys.w || pressedKeys.arrowup) {
    controls.forward(distance, false);
  }
  if (pressedKeys.s || pressedKeys.arrowdown) {
    controls.forward(-distance, false);
  }
  if (pressedKeys.d || pressedKeys.arrowright) {
    controls.truck(distance, 0, false);
  }
  if (pressedKeys.a || pressedKeys.arrowleft) {
    controls.truck(-distance, 0, false);
  }
  if (pressedKeys.e) {
    controls.truck(0, distance, false);
  }
  if (pressedKeys.q) {
    controls.truck(0, -distance, false);
  }
}

// Helper to simulate Camera Alignment from useViewer.ts
function simulateCameraAlignment(
  face: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back',
  target: THREE.Vector3,
  distance: number
): { eye: THREE.Vector3; target: THREE.Vector3 } {
  let eye = new THREE.Vector3();
  switch (face) {
    case 'top':
      eye.set(target.x, target.y + distance, target.z + 0.001);
      break;
    case 'bottom':
      eye.set(target.x, target.y - distance, target.z - 0.001);
      break;
    case 'front':
      eye.set(target.x, target.y, target.z + distance);
      break;
    case 'back':
      eye.set(target.x, target.y, target.z - distance);
      break;
    case 'left':
      eye.set(target.x - distance, target.y, target.z);
      break;
    case 'right':
      eye.set(target.x + distance, target.y, target.z);
      break;
  }
  return { eye, target };
}

// ========================
// TEST CASES
// ========================

describe('Milestone 4: First-Person Walk Mode & 3D ViewCube Tests', () => {

  it('1. ViewCube Matrix-based CSS Rotation calculation matches camera rotation inverse', () => {
    // Test identity rotation
    const identityMatrix = new THREE.Matrix4();
    const cssIdentity = computeCSSMatrix3d(identityMatrix);
    expect(cssIdentity).toContain('matrix3d( 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 )');

    // Test a specific camera rotation (e.g. looking left - rotated 90 degrees around Y axis)
    const cameraMatrix = new THREE.Matrix4().makeRotationY(Math.PI / 2);
    const cssRotation = computeCSSMatrix3d(cameraMatrix);
    
    // The inverse rotation matrix of Y-rotation +90deg is Y-rotation -90deg.
    // cos(-90) = 0, sin(-90) = -1
    // Rotation matrix around Y:
    // [ cos,  0, sin ] -> [  0, 0, -1 ]
    // [   0,  1,   0 ] -> [  0, 1,  0 ]
    // [ -sin, 0, cos ] -> [  1, 0,  0 ]
    // Elements column-major:
    // [0] = 0, [4] = 0, [8] = -1,
    // [1] = 0, [5] = 1, [9] = 0,
    // [2] = 1, [6] = 0, [10] = 0.
    // CSS formula mapping:
    // elements[0], -elements[1], elements[2] -> 0, 0, 1
    // -elements[4], elements[5], -elements[6] -> 0, 1, 0
    // elements[8], -elements[9], elements[10] -> -1, 0, 0
    expect(cssRotation).toContain('matrix3d( 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1 )');
    console.log('    CSS transform outputs correct matrix3d values for rotation.');
  });

  it('2. Camera Controls WASD navigation matches walk speed and delta time correctly', () => {
    const controls = {
      forwardCalled: [] as number[],
      truckCalled: [] as number[][],
      forward(distance: number, transition: boolean) {
        this.forwardCalled.push(distance);
      },
      truck(x: number, y: number, transition: boolean) {
        this.truckCalled.push([x, y]);
      },
      reset() {
        this.forwardCalled = [];
        this.truckCalled = [];
      }
    };

    // Test "W" key: forward movement at base walk speed (15 units/sec)
    controls.reset();
    runWalkModeUpdate({ w: true }, 0.1, controls);
    expect(controls.forwardCalled.length).toBe(1);
    expect(controls.forwardCalled[0]).toBeCloseTo(1.5); // speed 15 * delta 0.1 = 1.5

    // Test "W" key with SHIFT: sprint speed (15 * 2.5 = 37.5 units/sec)
    controls.reset();
    runWalkModeUpdate({ w: true, shift: true }, 0.1, controls);
    expect(controls.forwardCalled.length).toBe(1);
    expect(controls.forwardCalled[0]).toBeCloseTo(3.75); // speed 37.5 * delta 0.1 = 3.75

    // Test "S" key: backward movement
    controls.reset();
    runWalkModeUpdate({ s: true }, 0.05, controls);
    expect(controls.forwardCalled.length).toBe(1);
    expect(controls.forwardCalled[0]).toBeCloseTo(-0.75); // speed 15 * delta 0.05 = 0.75, backwards = -0.75

    // Test "D" key: strafe right
    controls.reset();
    runWalkModeUpdate({ d: true }, 0.1, controls);
    expect(controls.truckCalled.length).toBe(1);
    expect(controls.truckCalled[0][0]).toBeCloseTo(1.5);
    expect(controls.truckCalled[0][1]).toBe(0);

    // Test "A" key: strafe left
    controls.reset();
    runWalkModeUpdate({ a: true }, 0.1, controls);
    expect(controls.truckCalled.length).toBe(1);
    expect(controls.truckCalled[0][0]).toBeCloseTo(-1.5);
    expect(controls.truckCalled[0][1]).toBe(0);

    // Test "E" key: raise elevation
    controls.reset();
    runWalkModeUpdate({ e: true }, 0.1, controls);
    expect(controls.truckCalled.length).toBe(1);
    expect(controls.truckCalled[0][0]).toBe(0);
    expect(controls.truckCalled[0][1]).toBeCloseTo(1.5);

    // Test "Q" key: lower elevation
    controls.reset();
    runWalkModeUpdate({ q: true }, 0.1, controls);
    expect(controls.truckCalled.length).toBe(1);
    expect(controls.truckCalled[0][0]).toBe(0);
    expect(controls.truckCalled[0][1]).toBeCloseTo(-1.5);
  });

  it('3. Top and Bottom views use Z-offsets to prevent vertical gimbal lock / singularity crashes', () => {
    const target = new THREE.Vector3(10, 5, -2);
    const distance = 25;

    // Test top view alignment
    const topView = simulateCameraAlignment('top', target, distance);
    
    // Check target is exactly preserved
    expect(topView.target.x).toBe(target.x);
    expect(topView.target.y).toBe(target.y);
    expect(topView.target.z).toBe(target.z);

    // Check camera position has offset
    expect(topView.eye.x).toBe(target.x);
    expect(topView.eye.y).toBe(target.y + distance);
    expect(topView.eye.z).toBeCloseTo(target.z + 0.001);

    // Verify singularity check: view direction must not be parallel to Y axis (0, 1, 0)
    const viewDirTop = new THREE.Vector3().subVectors(topView.target, topView.eye).normalize();
    const upVector = new THREE.Vector3(0, 1, 0);
    const crossProductTop = new THREE.Vector3().crossVectors(viewDirTop, upVector);
    
    // The cross product magnitude should be non-zero (proving they are not collinear)
    const magTop = crossProductTop.length();
    expect(magTop > 0).toBeTruthy();
    console.log(`    Top View Cross Product magnitude = ${magTop.toFixed(6)} (Non-zero, avoids singularity)`);

    // Test bottom view alignment
    const bottomView = simulateCameraAlignment('bottom', target, distance);
    expect(bottomView.eye.x).toBe(target.x);
    expect(bottomView.eye.y).toBe(target.y - distance);
    expect(bottomView.eye.z).toBeCloseTo(target.z - 0.001);

    const viewDirBottom = new THREE.Vector3().subVectors(bottomView.target, bottomView.eye).normalize();
    const crossProductBottom = new THREE.Vector3().crossVectors(viewDirBottom, upVector);
    const magBottom = crossProductBottom.length();
    expect(magBottom > 0).toBeTruthy();
    console.log(`    Bottom View Cross Product magnitude = ${magBottom.toFixed(6)} (Non-zero, avoids singularity)`);
  });

});

console.log('\n✅ All tests passed successfully!');
