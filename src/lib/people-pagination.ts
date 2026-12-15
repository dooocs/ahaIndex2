export const PEOPLE_PAGE_SIZE = 9;

/** Apply to the filtered list. Keep the first and last page within reach on phones. */
export function directoryPage(total: number, requested: number) {
  const pages = Math.ceil(total / PEOPLE_PAGE_SIZE);
  const page = Number.isSafeInteger(requested) && requested > 0
    ? Math.min(requested, pages || 1) : 1;
  const start = (page - 1) * PEOPLE_PAGE_SIZE;
  const end = Math.min(start + PEOPLE_PAGE_SIZE, total);
  const numbers: (number | null)[] = [];
  if (pages <= 7) {
    for (let i = 1; i <= pages; i++) numbers.push(i);
  } else if (page <= 4) {
    numbers.push(1, 2, 3, 4, 5, null, pages);
  } else if (page >= pages - 3) {
    numbers.push(1, null, pages - 4, pages - 3, pages - 2, pages - 1, pages);
  } else {
    numbers.push(1, null, page - 1, page, page + 1, null, pages);
  }
  return { page, pages, start, end, numbers };
}
