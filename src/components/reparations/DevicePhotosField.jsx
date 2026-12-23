import React, { useRef, useState } from 'react';
import { Camera, Plus, Trash2, RefreshCw, Maximize2, X } from 'lucide-react';

function compressImageFile(file, maxDim = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture image impossible'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function DevicePhotosField({
  photos = [],
  onChange,
  label = 'Photos de l’appareil en panne (Optionnel)',
}) {
  const addInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const [replaceIndex, setReplaceIndex] = useState(null);
  const [zoomPhoto, setZoomPhoto] = useState(null);

  const safePhotos = Array.isArray(photos) ? photos : [];

  const handleAddFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const compressed = await Promise.all(files.map((f) => compressImageFile(f)));
    if (onChange) onChange([...safePhotos, ...compressed]);
    e.target.value = '';
  };

  const handleReplaceFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file || replaceIndex === null) return;
    const dataUrl = await compressImageFile(file);
    const next = [...safePhotos];
    next[replaceIndex] = dataUrl;
    if (onChange) onChange(next);
    setReplaceIndex(null);
    e.target.value = '';
  };

  const handleDelete = (idx) => {
    if (!onChange) return;
    onChange(safePhotos.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5 text-blue-600" />
          <span>{label} ({safePhotos.length})</span>
        </label>

        <button
          type="button"
          onClick={() => addInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold transition cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Ajouter photo(s)</span>
        </button>
      </div>

      <input
        ref={addInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleAddFiles}
        className="hidden"
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*"
        onChange={handleReplaceFile}
        className="hidden"
      />

      {safePhotos.length > 0 ? (
        <div className="flex flex-wrap gap-2.5 pt-1">
          {safePhotos.map((src, idx) => (
            <div
              key={idx}
              className="group relative w-20 h-20 rounded-xl overflow-hidden border border-slate-300 bg-slate-100 shadow-2xs"
            >
              <img
                src={src}
                alt={`Appareil ${idx + 1}`}
                onClick={() => setZoomPhoto(src)}
                className="w-full h-full object-cover cursor-zoom-in"
              />
              <div className="absolute inset-x-0 bottom-0 bg-slate-950/70 flex items-center justify-around py-1 opacity-0 group-hover:opacity-100 transition">
                <button
                  type="button"
                  onClick={() => setZoomPhoto(src)}
                  className="text-white hover:text-blue-300 cursor-pointer"
                  title="Agrandir"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplaceIndex(idx);
                    replaceInputRef.current?.click();
                  }}
                  className="text-white hover:text-amber-300 cursor-pointer"
                  title="Modifier / Remplacer cette photo"
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(idx)}
                  className="text-white hover:text-rose-400 cursor-pointer"
                  title="Supprimer cette photo"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          onClick={() => addInputRef.current?.click()}
          className="border border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-3 text-center text-[11px] text-slate-500 cursor-pointer bg-slate-50/70 hover:bg-blue-50/30 transition"
        >
          Cliquez ici pour ajouter des photos de l’état de l’appareil à la réception
        </div>
      )}

      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <button
            type="button"
            onClick={() => setZoomPhoto(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomPhoto}
            alt="Aperçu appareil"
            className="max-w-4xl max-h-[88vh] rounded-xl object-contain border border-slate-700"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
