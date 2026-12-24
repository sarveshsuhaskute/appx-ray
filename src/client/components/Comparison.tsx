import { useState } from "react";
import type { AppInfo } from "../../apps/types.ts";
import { COUNTEREXAMPLE_METHODS } from "../../core/counterexample.ts";
import type { CompareRow } from "../../server/contract.ts";
import { difference, METHOD_NAMES, rowName, testingDominates, valueOf, type Measure } from "../comparison.ts";

interface Props {
  readonly rows: readonly CompareRow[];
  readonly apps: readonly AppInfo[];
  readonly onClose: () => void;
}

const show = (value: number): string => value.toLocaleString("en");

/** Both ways of using a counterexample, measured on every app with the same testing settings. */
export function Comparison({ rows, apps, onClose }: Props) {
  return (
    <>
      <div className="compare-head">
        <h2>Two ways to use a counterexample</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="compare-text">
        “All suffixes” adds every suffix of a counterexample to the table. “One suffix” (Rivest and
        Schapire) uses binary search to find one that is enough. Over all apps it asks{" "}
        <b>{difference(rows, "learning")} learning queries</b>. Together with testing it asks{" "}
        <b>{difference(rows, "total")} queries</b>.
        {testingDominates(rows) && " Testing asks most of them, so the total changes less."}
      </p>
      <ul className="legend">
        {COUNTEREXAMPLE_METHODS.map((method) => (
          <li key={method}>
            <span className={`swatch ${method}`} />
            {METHOD_NAMES[method]}
          </li>
        ))}
      </ul>
      <div className="charts">
        <Bars title="Learning queries" measure="learning" rows={rows} apps={apps} />
        <Bars title="All queries: learning and testing" measure="total" rows={rows} apps={apps} />
      </div>
      <details className="panel">
        <summary>All numbers</summary>
        <div className="replay">
          <table>
            <thead>
              <tr>
                <th scope="col">App</th>
                <th scope="col">Method</th>
                <th scope="col">Learning queries</th>
                <th scope="col">Testing queries</th>
                <th scope="col">States</th>
                <th scope="col">Rounds</th>
                <th scope="col">Columns</th>
              </tr>
            </thead>
            <tbody>
              {rows.flatMap((row) =>
                COUNTEREXAMPLE_METHODS.map((method) => {
                  const cost = row.costs[method];
                  return (
                    <tr key={`${row.appId} ${row.version} ${method}`}>
                      <td>{rowName(row, apps)}</td>
                      <td>{METHOD_NAMES[method]}</td>
                      <td className="number">{show(cost.learning)}</td>
                      <td className="number">{show(cost.testing)}</td>
                      <td className="number">{cost.states}</td>
                      <td className="number">{cost.rounds}</td>
                      <td className="number">{cost.columns}</td>
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

interface BarsProps {
  readonly title: string;
  readonly measure: Measure;
  readonly rows: readonly CompareRow[];
  readonly apps: readonly AppInfo[];
}

function Bars({ title, measure, rows, apps }: BarsProps) {
  const [active, setActive] = useState<string | null>(null);
  const longest = Math.max(
    ...rows.flatMap(({ costs }) => COUNTEREXAMPLE_METHODS.map((m) => valueOf(costs[m], measure))),
  );
  return (
    <section className="panel" aria-label={title}>
      <h3>{title}</h3>
      <div className="bars">
        {rows.map((row) => {
          const name = rowName(row, apps);
          const label = COUNTEREXAMPLE_METHODS.map(
            (m) => `${METHOD_NAMES[m]}: ${show(valueOf(row.costs[m], measure))}`,
          ).join(", ");
          return (
            <div
              key={name}
              className="bar-row"
              role="img"
              tabIndex={0}
              aria-label={`${name}. ${label}`}
              onPointerEnter={() => setActive(name)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(name)}
              onBlur={() => setActive(null)}
            >
              <span className="bar-name">{name}</span>
              <span className="bar-pair">
                {COUNTEREXAMPLE_METHODS.map((method) => {
                  const value = valueOf(row.costs[method], measure);
                  return (
                    <span key={method} className="bar-line">
                      <span
                        className={`bar ${method}`}
                        // The end of the row is kept free for the longest number.
                        style={{ width: `calc((100% - 3.5rem) * ${value / longest})` }}
                      />
                      {show(value)}
                    </span>
                  );
                })}
              </span>
              {active === name && (
                <span className="tooltip">
                  {COUNTEREXAMPLE_METHODS.map((method) => {
                    const cost = row.costs[method];
                    return (
                      <span key={method}>
                        <span className={`swatch ${method}`} />
                        <b>{show(cost.learning)}</b> learning + <b>{show(cost.testing)}</b> testing,{" "}
                        {cost.states} states, {cost.columns} columns
                      </span>
                    );
                  })}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
