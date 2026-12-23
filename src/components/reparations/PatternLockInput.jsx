import React, { useState, useRef, useMemo } from 'react';
import { RotateCcw } from 'lucide-react';

// Coordonnées normalisées des 9 points dans un viewBox 0..150
const NODES = [
  { id: 1, x: 25, y: 25 },
  { id: 2, x: 75, y: 25 },
  { id: 3, x: 125, y: 25 },
  { id: 4, x: 25, y: 75 },
  { id: 5, x: 75, y: 75 },
  { id: 6, x: 125, y: 75 },
  { id: 7, x: 25, y: 125 },
  { id: 8, x: 75, y: 125 },
  { id: 9, x: 125, y: 125 },
];

export function parsePattern(str) {
  if (!str) return [];
  return String(str)
    .split(/[^1-9]+/)
    .map((n) => Number(n))
    .filter((n) => n >= 1 && n <= 9);
}

export function formatPattern(arr) {
  return (arr || []).join('-');
}

export default function PatternLockInput({
  value = '',
  onChange,
  readOnly = false,
  size = 156,
  label = 'Schéma de déverrouillage (Optionnel)',
}) {
  const svgRef = useRef(null);
  const [drawing, setDrawing] = useState(false);

  const sequence = useMemo(() => parsePattern(value), [value]);

  const addNode = (nodeId) => {
    if (readOnly || !onChange) return;
    if (sequence.includes(nodeId)) return;
    onChange(formatPattern([...sequence, nodeId]));
  };

  const getHitNode = (clientX, clientY) => {
    if (!svgRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    const vx = ((clientX - rect.left) / rect.width) * 150;
    const vy = ((clientY - rect.top) / rect.height) * 150;
    for (const node of NODES) {
      const dist = Math.hypot(vx - node.x, vy - node.y);
      if (dist <= 18) return node.id;
    }
    return null;
  };

  const handlePointerDown = (e) => {
    if (readOnly) return;
    const hit = getHitNode(e.clientX, e.clientY);
    setDrawing(true);
    if (hit) {
      // Si on clique sur le premier point ou on recommence par glisser
      if (!sequence.includes(hit)) {
        addNode(hit);
      }
    }
  };

  const handlePointerMove = (e) => {
    if (readOnly || !drawing) return;
    const hit = getHitNode(e.clientX, e.clientY);
    if (hit) addNode(hit);
  };

  const handlePointerUp = () => {
    if (drawing) setDrawing(false);
  };

  const handleClear = () => {
    if (onChange) onChange('');
  };

  // Calcul des segments avec flèches directionnelles au milieu
  const segments = useMemo(() => {
    const segs = [];
    for (let i = 0; i < sequence.length - 1; i++) {
      const a = NODES.find((n) => n.id === sequence[i]);
      const b = NODES.find((n) => n.id === sequence[i + 1]);
      if (a && b) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        segs.push({ a, b, mx, my, angle, key: `${a.id}-${b.id}` });
      }
    }
    return segs;
  }, [sequence]);

  return (
    <div className="inline-flex flex-col items-center gap-1.5 select-none">
      {label && (
        <div className="w-full flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700">
          <span>{label}</span>
          {!readOnly && sequence.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 cursor-pointer"
              title="Effacer le schéma"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Effacer</span>
            </button>
          )}
        </div>
      )}

      <div
        className={`rounded-2xl border bg-slate-50 p-1.5 ${
          readOnly ? 'border-slate-200' : 'border-slate-300 hover:border-blue-400'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 150 150"
          style={{ width: size, height: size, touchAction: 'none' }}
          className={readOnly ? 'cursor-default' : 'cursor-crosshair'}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {/* Lignes & flèches directionnelles */}
          {segments.map((seg) => (
            <g key={seg.key}>
              <line
                x1={seg.a.x}
                y1={seg.a.y}
                x2={seg.b.x}
                y2={seg.b.y}
                stroke="#1e3a5f"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <polygon
                points="-4,-3.5 4,0 -4,3.5"
                fill="#1e3a5f"
                transform={`translate(${seg.mx}, ${seg.my}) rotate(${seg.angle})`}
              />
            </g>
          ))}

          {/* 9 cercles (nœuds) */}
          {NODES.map((node) => {
            const idx = sequence.indexOf(node.id);
            const active = idx !== -1;
            const isStart = idx === 0;
            return (
              <g key={node.id}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={14}
                  fill={active ? '#eff6ff' : '#ffffff'}
                  stroke={active ? '#1e3a5f' : '#cbd5e1'}
                  strokeWidth={active ? '2.2' : '1.5'}
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isStart ? 4.5 : active ? 3.5 : 2.5}
                  fill={active ? '#1e3a5f' : '#94a3b8'}
                />
              </g>
            );
          })}
        </svg>
      </div>

      <span className="text-[10px] font-mono font-bold text-slate-500">
        {sequence.length > 0 ? `Séquence : ${sequence.join(' → ')}` : readOnly ? 'Aucun schéma' : 'Glissez ou cliquez sur les points'}
      </span>
    </div>
  );
}
