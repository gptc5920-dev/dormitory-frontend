import { useState } from "react";
import "./pagination.css";

// eslint-disable-next-line react-refresh/only-export-components
export function usePagination(items, resetKey = "") {
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = state.key === resetKey ? Math.min(state.page, pages) : 1;
  if (state.key !== resetKey || state.page !== page) setState({ key: resetKey, page });
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize), page, pages, total: items.length,
    start: items.length ? start + 1 : 0, end: Math.min(start + pageSize, items.length),
    setPage: (next) => setState({ key: resetKey, page: Math.min(pages, Math.max(1, next)) }),
  };
}

export function Pagination({ pagination, label }) {
  const { page, pages, start, end, total, setPage } = pagination;
  if (total <= 10) return null;
  return <nav className="table-pagination" aria-label={`${label} pagination`}>
    <span aria-live="polite">Showing {start}–{end} of {total}</span>
    <div><button className="button subtle small" type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button className="button subtle small" type="button" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button></div>
  </nav>;
}
