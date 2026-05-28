import React, { useState, useRef, useCallback, useEffect, useImperativeHandle, forwardRef } from 'react';

type Point = { x: number; y: number };

type DrawingItem =
  | { type: 'freehand'; points: Point[] }
  | { type: 'arrow'; start: Point; end: Point }
  | { type: 'rectangle'; start: Point; end: Point }
  | { type: 'circle'; start: Point; end: Point }
  | { type: 'cloud'; start: Point; end: Point }
  | { type: 'text'; x: number; y: number; text: string };

interface Props {
  tool: string;
  color?: string;
  lineWidth?: number;
}

export interface CanvasMarkupRef {
  clear: () => void;
  undo: () => void;
  getCanvas: () => HTMLCanvasElement | null;
}

const DRAWING_TOOLS = ['freehand', 'arrow', 'rectangle', 'circle', 'cloud', 'text'];

export const CanvasMarkupOverlay = forwardRef<CanvasMarkupRef, Props>(
  ({ tool, color = '#ef4444', lineWidth = 3 }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);

    const [history, setHistory] = useState<DrawingItem[]>([]);
    const [activeDraw, setActiveDraw] = useState<DrawingItem | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);

    // Text input state
    const [showInput, setShowInput] = useState(false);
    const [inputPos, setInputPos] = useState<Point>({ x: 0, y: 0 });
    const [inputValue, setInputValue] = useState('');

    const isDrawingToolActive = DRAWING_TOOLS.includes(tool);

    const clear = useCallback(() => {
      setHistory([]);
      setActiveDraw(null);
      setShowInput(false);
      setInputValue('');
    }, []);

    const undo = useCallback(() => {
      setHistory(prev => prev.slice(0, -1));
      setActiveDraw(null);
      setShowInput(false);
      setInputValue('');
    }, []);

    const getCanvas = useCallback(() => {
      return canvasRef.current;
    }, []);

    useImperativeHandle(ref, () => ({
      clear,
      undo,
      getCanvas,
    }));

    const redraw = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);

      const drawItem = (item: DrawingItem) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (item.type === 'freehand') {
          if (item.points.length > 0) {
            ctx.beginPath();
            ctx.moveTo(item.points[0].x * rect.width, item.points[0].y * rect.height);
            for (let i = 1; i < item.points.length; i++) {
              ctx.lineTo(item.points[i].x * rect.width, item.points[i].y * rect.height);
            }
            ctx.stroke();
          }
        } else if (item.type === 'arrow') {
          const start = { x: item.start.x * rect.width, y: item.start.y * rect.height };
          const end = { x: item.end.x * rect.width, y: item.end.y * rect.height };
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);
          ctx.stroke();

          const angle = Math.atan2(end.y - start.y, end.x - start.x);
          const headLength = 15;
          ctx.beginPath();
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(
            end.x - headLength * Math.cos(angle - Math.PI / 6),
            end.y - headLength * Math.sin(angle - Math.PI / 6)
          );
          ctx.lineTo(
            end.x - headLength * Math.cos(angle + Math.PI / 6),
            end.y - headLength * Math.sin(angle + Math.PI / 6)
          );
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();
        } else if (item.type === 'rectangle') {
          const start = { x: item.start.x * rect.width, y: item.start.y * rect.height };
          const end = { x: item.end.x * rect.width, y: item.end.y * rect.height };
          const x = Math.min(start.x, end.x);
          const y = Math.min(start.y, end.y);
          const w = Math.abs(end.x - start.x);
          const h = Math.abs(end.y - start.y);
          ctx.beginPath();
          ctx.rect(x, y, w, h);
          ctx.stroke();
        } else if (item.type === 'circle') {
          const start = { x: item.start.x * rect.width, y: item.start.y * rect.height };
          const end = { x: item.end.x * rect.width, y: item.end.y * rect.height };
          const cx = (start.x + end.x) / 2;
          const cy = (start.y + end.y) / 2;
          const rx = Math.abs(end.x - start.x) / 2;
          const ry = Math.abs(end.y - start.y) / 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI);
          ctx.stroke();
        } else if (item.type === 'cloud') {
          const start = { x: item.start.x * rect.width, y: item.start.y * rect.height };
          const end = { x: item.end.x * rect.width, y: item.end.y * rect.height };
          const x = Math.min(start.x, end.x);
          const y = Math.min(start.y, end.y);
          const w = Math.abs(end.x - start.x);
          const h = Math.abs(end.y - start.y);

          const drawSide = (xStart: number, yStart: number, xEnd: number, yEnd: number, nx: number, ny: number) => {
            const dx = xEnd - xStart;
            const dy = yEnd - yStart;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const bumpLength = 20;
            const numBumps = Math.max(1, Math.round(dist / bumpLength));
            let prevX = xStart;
            let prevY = yStart;
            for (let i = 1; i <= numBumps; i++) {
              const t = i / numBumps;
              const currX = xStart + dx * t;
              const currY = yStart + dy * t;
              const mx = (prevX + currX) / 2;
              const my = (prevY + currY) / 2;
              const bumpHeight = 8;
              const cx = mx + nx * bumpHeight;
              const cy = my + ny * bumpHeight;
              ctx.quadraticCurveTo(cx, cy, currX, currY);
              prevX = currX;
              prevY = currY;
            }
          };

          ctx.beginPath();
          ctx.moveTo(x, y);
          drawSide(x, y, x + w, y, 0, -1);
          drawSide(x + w, y, x + w, y + h, 1, 0);
          drawSide(x + w, y + h, x, y + h, 0, 1);
          drawSide(x, y + h, x, y, -1, 0);
          ctx.stroke();
        } else if (item.type === 'text') {
          ctx.font = 'bold 16px Arial, sans-serif';
          ctx.fillStyle = color;
          ctx.textBaseline = 'top';
          ctx.fillText(item.text, item.x * rect.width, item.y * rect.height);
        }
      };

      history.forEach(drawItem);
      if (activeDraw) {
        drawItem(activeDraw);
      }
    }, [history, activeDraw, color, lineWidth]);

    // Track redraw ref for ResizeObserver to prevent stale closure
    const redrawRef = useRef(redraw);
    useEffect(() => {
      redrawRef.current = redraw;
    }, [redraw]);

    // Handle ResizeObserver
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const handleResize = (entries: ResizeObserverEntry[]) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          const dpr = window.devicePixelRatio || 1;
          canvas.width = width * dpr;
          canvas.height = height * dpr;
          canvas.style.width = `${width}px`;
          canvas.style.height = `${height}px`;

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.resetTransform?.();
            ctx.scale(dpr, dpr);
          }
          redrawRef.current();
        }
      };

      const observer = new ResizeObserver(handleResize);
      observer.observe(canvas.parentElement || canvas);

      return () => {
        observer.disconnect();
      };
    }, []);

    // Redraw whenever history or activeDraw changes
    useEffect(() => {
      redraw();
    }, [history, activeDraw, redraw]);

    // Helper to get relative coordinates
    const getMousePos = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || 1;
      const height = rect.height || 1;
      return {
        x: (e.clientX - rect.left) / width,
        y: (e.clientY - rect.top) / height,
      };
    };

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isDrawingToolActive || tool === 'text') return;
      if (e.button !== 0) return; // Left click only

      const pos = getMousePos(e);
      setIsDrawing(true);

      if (tool === 'freehand') {
        setActiveDraw({ type: 'freehand', points: [pos] });
      } else {
        setActiveDraw({ type: tool as any, start: pos, end: pos });
      }
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isDrawing || !activeDraw) return;
      const pos = getMousePos(e);

      if (activeDraw.type === 'freehand') {
        setActiveDraw({
          ...activeDraw,
          points: [...activeDraw.points, pos],
        });
      } else if (activeDraw.type !== 'text') {
        setActiveDraw({
          ...activeDraw,
          end: pos,
        });
      }
    };

    const handleMouseUp = () => {
      if (!isDrawing || !activeDraw) return;
      setIsDrawing(false);

      if (activeDraw.type === 'freehand') {
        if (activeDraw.points.length > 1) {
          setHistory(prev => [...prev, activeDraw]);
        }
      } else if (activeDraw.type !== 'text') {
        const rect = canvasRef.current?.getBoundingClientRect() || { width: 1, height: 1 };
        const dx = (activeDraw.end.x - activeDraw.start.x) * rect.width;
        const dy = (activeDraw.end.y - activeDraw.start.y) * rect.height;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 3) {
          setHistory(prev => [...prev, activeDraw]);
        }
      }
      setActiveDraw(null);
    };

    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (tool !== 'text') return;
      if (e.button !== 0) return;

      const pos = getMousePos(e);
      setInputPos(pos);
      setInputValue('');
      setShowInput(true);
    };

    const commitText = () => {
      if (!showInput) return;
      const val = inputValue.trim();
      if (val) {
        const height = canvasRef.current?.getBoundingClientRect().height || 1;
        setHistory(prev => [
          ...prev,
          { type: 'text', x: inputPos.x, y: inputPos.y + 2 / height, text: val },
        ]);
      }
      setShowInput(false);
      setInputValue('');
    };

    const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        commitText();
      } else if (e.key === 'Escape') {
        setInputValue('');
        setShowInput(false);
      }
    };

    useEffect(() => {
      if (showInput && inputRef.current) {
        inputRef.current.focus();
      }
    }, [showInput]);

    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: isDrawingToolActive ? 'auto' : 'none',
          zIndex: 10,
        }}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onClick={handleCanvasClick}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
          }}
        />
        {showInput && (
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={handleInputKeyDown}
            onBlur={commitText}
            style={{
              position: 'absolute',
              left: `${inputPos.x * (canvasRef.current?.getBoundingClientRect().width || 1)}px`,
              top: `${inputPos.y * (canvasRef.current?.getBoundingClientRect().height || 1)}px`,
              border: `1px dashed ${color}`,
              outline: 'none',
              background: 'rgba(0,0,0,0.1)',
              color: color,
              font: 'bold 16px Arial, sans-serif',
              padding: '2px 4px',
              margin: 0,
              zIndex: 20,
              pointerEvents: 'auto',
            }}
          />
        )}
      </div>
    );
  }
);

CanvasMarkupOverlay.displayName = 'CanvasMarkupOverlay';

export default CanvasMarkupOverlay;
