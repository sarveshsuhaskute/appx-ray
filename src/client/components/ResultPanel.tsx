import type { BugReport } from "../../bugfinder/findBug.ts";

const TITLES = {
  none: "No bug found",
  confirmed: "Bug found and confirmed",
  "false-alarm": "False alarm",
} as const;

export function ResultPanel({ report }: { readonly report: BugReport }) {
  return (
    <section className={`panel report report-${report.status}`} aria-labelledby="result-title">
      <h2 id="result-title">{TITLES[report.status]}</h2>
      <p>{report.explanation}</p>
      {report.status !== "none" && (
        <div className="replay">
          <table>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Action</th>
                <th scope="col">Product state</th>
                <th scope="col">Should answer</th>
                <th scope="col">Real answer</th>
              </tr>
            </thead>
            <tbody>
              {report.steps.map((s, i) => (
                <tr key={i} className={s.expected === s.actual ? undefined : "wrong"}>
                  <td>{i + 1}</td>
                  <td>{s.action}</td>
                  <td>
                    ({s.learnedFrom}, {s.specFrom})
                  </td>
                  <td>{s.expected}</td>
                  <td>{s.actual}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
