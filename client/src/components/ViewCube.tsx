import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface ViewCubeProps {
  world: any;
  onAlign: (face: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back') => void;
}

export default function ViewCube({ world, onAlign }: ViewCubeProps) {
  const cubeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!world || !world.camera) return;

    const camera = world.camera;
    const cube = cubeRef.current;
    if (!cube) return;

    const updateCubeRotation = () => {
      const threeCamera = camera.three;
      if (!threeCamera) return;

      // Extract rotation part of the inverse camera view matrix
      threeCamera.updateMatrixWorld();
      threeCamera.matrixWorldInverse.copy(threeCamera.matrixWorld).invert();

      const elements = threeCamera.matrixWorldInverse.elements;

      // Map Three.js Y-up to CSS Y-down by flipping signs for Y-related terms
      const transform = `matrix3d(
        ${elements[0]}, ${-elements[1]}, ${elements[2]}, 0,
        ${-elements[4]}, ${elements[5]}, ${-elements[6]}, 0,
        ${elements[8]}, ${-elements[9]}, ${elements[10]}, 0,
        0, 0, 0, 1
      )`;
      cube.style.transform = transform;
    };

    camera.onBeforeUpdate.add(updateCubeRotation);
    updateCubeRotation(); // Initial sync

    return () => {
      if (camera && camera.onBeforeUpdate) {
        camera.onBeforeUpdate.remove(updateCubeRotation);
      }
    };
  }, [world]);

  const faces = [
    { id: 'front', label: 'Trước', className: 'face-front' },
    { id: 'back', label: 'Sau', className: 'face-back' },
    { id: 'left', label: 'Trái', className: 'face-left' },
    { id: 'right', label: 'Phải', className: 'face-right' },
    { id: 'top', label: 'Trên', className: 'face-top' },
    { id: 'bottom', label: 'Dưới', className: 'face-bottom' },
  ] as const;

  return (
    <div className="viewcube-container">
      <div ref={cubeRef} className="viewcube">
        {faces.map(f => (
          <div
            key={f.id}
            className={`viewcube-face ${f.className}`}
            onClick={(e) => {
              e.stopPropagation();
              onAlign(f.id);
            }}
          >
            {f.label}
          </div>
        ))}
      </div>
    </div>
  );
}
