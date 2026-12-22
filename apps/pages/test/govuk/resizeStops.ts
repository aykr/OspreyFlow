// The table pattern's resize handles in a page's Tab order (adviser hand-off 059, D-239): with scripts on, `modules/list-table-columns.ts`
// puts a handle on each column's header of every table on the pattern, a stop each ("span: Resize column <header>"), in the columns' order,
// right after the table's frame. With scripts off there is none, so a walk shared by both kinds of spec adds them only in its scripts-on one.

/** The stops of a table's handles, one per column. */
export const resizeStops = (columns: string[]): string[] => columns.map((name) => "span: Resize column " + name);

/** `order` with the handles of the table whose frame is the stop `frame` put right after it (the `nth` such frame, from 1). */
export function withResizeStops(order: string[], frame: string, columns: string[], nth = 1): string[] {
  let at = -1;
  for (let seen = 0; seen < nth; seen += 1) {
    at = order.indexOf(frame, at + 1);
    if (at < 0) throw new Error(`no stop ${frame} (${nth}) in the walk`);
  }
  return [...order.slice(0, at + 1), ...resizeStops(columns), ...order.slice(at + 1)];
}
