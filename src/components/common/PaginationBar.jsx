import React, { useState, useMemo, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function usePagination(items = [], pageSize = 50) {
  const safeItems = Array.isArray(items) ? items : [];
  const [page, setPage] = useState(1);

  const totalItems = safeItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const currentPage = Math.min(page, totalPages);
  const startIdx = totalItems === 0 ? 0 : (currentPage - 1) * pageSize;
  const endIdx = Math.min(totalItems, startIdx + pageSize);

  const paginatedItems = useMemo(
    () => safeItems.slice(startIdx, endIdx),
    [safeItems, startIdx, endIdx]
  );

  return {
    page: currentPage,
    setPage,
    totalPages,
    totalItems,
    startIdx,
    endIdx,
    paginatedItems
  };
}

export default function PaginationBar({
  page,
  totalPages,
  totalItems,
  startIdx,
  endIdx,
  onPageChange
}) {
  if (!totalItems || totalPages <= 1) return null;

  return (
    <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className="text-slate-500 font-semibold">
        Affichage <strong>{startIdx + 1}</strong>–<strong>{endIdx}</strong> sur <strong>{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold cursor-pointer transition"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Précédent</span>
        </button>
        <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-black">
          Page {page} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold cursor-pointer transition"
        >
          <span>Suivant</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
