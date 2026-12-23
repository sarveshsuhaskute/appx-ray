import { useEffect, useRef } from "react";
import type { LearningStep } from "../../core/lstar.ts";
import { showWord } from "../../core/mealy.ts";
import type { TableRow } from "../../core/table.ts";

const keyOf = (word: readonly string[]) => JSON.stringify(word);

export function ObservationTable({ step }: { readonly step: LearningStep }) {
  const active = useRef<HTMLTableRowElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Keep the row or the new columns being discussed in view, without moving the page.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const column = box.querySelector<HTMLElement>("thead .column-new");
    const firstColumn = box.querySelector<HTMLElement>("thead th")!.offsetWidth;
    box.scrollLeft = column ? column.offsetLeft - firstColumn : 0;
    const row = active.current;
    if (!row) {
      box.scrollTop = 0;
      return;
    }
    const head = box.querySelector("thead")!.offsetHeight;
    const top = row.offsetTop - head;
    const bottom = row.offsetTop + row.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }, [step]);

  const added = new Set(step.newSuffixes.map(keyOf));
  const { suffixes, rows } = step.table;

  const renderRow = (row: TableRow) => {
    const isActive = step.row !== null && keyOf(step.row) === keyOf(row.prefix);
    const isNew = isActive && (step.kind === "new-state" || step.kind === "start");
    const className = isNew ? "row-new" : isActive ? "row-active" : undefined;
    return (
      <tr key={keyOf(row.prefix)} ref={isActive ? active : undefined} className={className}>
        <th scope="row">
          <span className={row.state ? "chip" : "chip chip-unknown"}>{row.state ?? "new?"}</span>
          {showWord(row.prefix)}
        </th>
        {row.cells.map((cell, i) => (
          <td key={i} className={added.has(keyOf(suffixes[i]!)) ? "column-new" : undefined}>
            {cell.join(" · ")}
          </td>
        ))}
      </tr>
    );
  };

  const known = rows.filter((row) => row.inS);
  const extensions = rows.filter((row) => !row.inS);
  const width = suffixes.length + 1;
  return (
    <div className="table-scroll" ref={scroller} tabIndex={0} aria-label="Observation table">
      <table>
        <thead>
          <tr>
            <th scope="col">Access word</th>
            {suffixes.map((suffix) => (
              <th
                key={keyOf(suffix)}
                scope="col"
                className={added.has(keyOf(suffix)) ? "column-new" : undefined}
              >
                {showWord(suffix)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="section">
            <th colSpan={width}>S: one row per state</th>
          </tr>
          {known.map(renderRow)}
          {extensions.length > 0 && (
            <tr className="section">
              <th colSpan={width}>S.A: one more action</th>
            </tr>
          )}
          {extensions.map(renderRow)}
        </tbody>
      </table>
    </div>
  );
}
