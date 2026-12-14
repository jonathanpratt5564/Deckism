export default function Pagination({
  currentPage,
  totalPages,
  totalItems,
  itemLabel = "items",
  ariaLabel = "Pages",
  onPageChange,
  onShowAll,
}: {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemLabel?: string;
  ariaLabel?: string;
  onPageChange: (page: number) => void;
  onShowAll?: () => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav className="inv-pagination" aria-label={ariaLabel}>
      <button
        type="button"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
      >
        Previous
      </button>
      <span>
        Page {currentPage} of {totalPages} ({totalItems.toLocaleString()} {itemLabel})
      </span>
      <button
        type="button"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
      >
        Next
      </button>
      {onShowAll && (
        <button type="button" onClick={onShowAll}>
          Show all
        </button>
      )}
    </nav>
  );
}
