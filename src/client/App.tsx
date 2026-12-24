import { useCallback, useEffect, useMemo, useState } from "react";
import type { BugReport, ReplayStep } from "../bugfinder/findBug.ts";
import { statesOf } from "../core/mealy.ts";
import type { AppsResponse, CompareRow, LearnResponse } from "../server/contract.ts";
import { compareMethods, findBugs, getApps, learnApp } from "./api.ts";
import { Comparison } from "./components/Comparison.tsx";
import { Controls, type Settings } from "./components/Controls.tsx";
import { Counters } from "./components/Counters.tsx";
import { Diagram } from "./components/Diagram.tsx";
import { ObservationTable } from "./components/ObservationTable.tsx";
import { Playback, SPEEDS, type Speed } from "./components/Playback.tsx";
import { ResultPanel } from "./components/ResultPanel.tsx";
import { TheoryPanel } from "./components/TheoryPanel.tsx";
import { noteFor, type StepNote } from "./theory.ts";

const NO_PATH: readonly ReplayStep[] = [];

const BUG_NOTE: StepNote = {
  topic: "product",
  text:
    "The learned machine and the specification were run side by side. Breadth-first search over " +
    "their pairs of states looks for the nearest pair that answers differently.",
  separations: [],
};

function headline(report: BugReport): string {
  if (report.status === "none") {
    return "No bug found: the learned machine behaves exactly like the specification.";
  }
  if (report.status === "false-alarm") {
    return "False alarm: the real app answered correctly. The learned machine is incomplete.";
  }
  const last = report.steps.at(-1)!;
  return `Bug: after ${report.steps.length} steps the app should answer "${last.expected}", but it answers "${last.actual}".`;
}

export function App() {
  const [info, setInfo] = useState<AppsResponse | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [run, setRun] = useState<LearnResponse | null>(null);
  const [report, setReport] = useState<BugReport | null>(null);
  const [comparison, setComparison] = useState<readonly CompareRow[] | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>("normal");
  const [showLoops, setShowLoops] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getApps()
      .then((apps) => {
        setInfo(apps);
        setSettings({
          appId: apps.apps[0]!.id,
          version: "correct",
          testing: apps.defaults.wMethod,
          counterexamples: "all-suffixes",
        });
      })
      .catch((reason: Error) => setError(reason.message));
  }, []);

  const last = run ? run.steps.length - 1 : 0;

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex(index + 1), SPEEDS[speed]);
    return () => clearTimeout(timer);
  }, [playing, index, last, speed]);

  /** Go to a step by hand. A bug belongs to the finished machine, so it is cleared. */
  const moveTo = useCallback(
    (next: number) => {
      const target = Math.max(0, Math.min(last, next));
      setPlaying(false);
      setIndex(target);
      if (target !== last) setReport(null);
    },
    [last],
  );

  useEffect(() => {
    if (!run || comparison) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, select, .table-scroll")) return;
      if (event.key === "ArrowRight") moveTo(index + 1);
      if (event.key === "ArrowLeft") moveTo(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, comparison, index, moveTo]);

  const work = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const changeSettings = (next: Settings) => {
    // The old run no longer matches the controls, so it is taken off the screen.
    setSettings(next);
    setRun(null);
    setReport(null);
    setComparison(null);
    setPlaying(false);
    setError(null);
  };

  const start = () =>
    work(async () => {
      const result = await learnApp(settings!);
      setRun(result);
      setReport(null);
      setComparison(null);
      setIndex(0);
      setPlaying(true);
    });

  const search = () =>
    work(async () => {
      const result = await findBugs(run!.runId);
      setPlaying(false);
      setIndex(last);
      setReport(result);
      setComparison(null);
    });

  const compare = () =>
    work(async () => {
      const { rows } = await compareMethods({ testing: settings!.testing });
      // The run stays in memory and comes back when the comparison is closed.
      setPlaying(false);
      setComparison(rows);
    });

  const togglePlay = () => {
    if (!playing && index === last) {
      setIndex(0);
      setReport(null);
    }
    setPlaying(!playing);
  };

  const step = run?.steps[index] ?? null;
  const note = useMemo(
    () => (report ? BUG_NOTE : step && run ? noteFor(step, run.minimalStates, run.counterexamples) : null),
    [report, step, run],
  );
  const bugPath = report?.status === "confirmed" ? report.steps : NO_PATH;
  const appInfo = info?.apps.find(({ id }) => id === settings?.appId);

  return (
    <>
      <header>
        <h1>AppX-Ray</h1>
        {info && settings && (
          <Controls
            info={info}
            settings={settings}
            busy={busy}
            canFindBugs={run !== null}
            onChange={changeSettings}
            onLearn={() => void start()}
            onFindBugs={() => void search()}
            onCompare={() => void compare()}
          />
        )}
      </header>

      <main>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {comparison && info && (
          <Comparison rows={comparison} apps={info.apps} onClose={() => setComparison(null)} />
        )}

        {!run && !comparison && !error && appInfo && (
          <section className="empty">
            <h2>{appInfo.name}</h2>
            <p>{appInfo.description}</p>
            <p>
              Press “Learn” to discover its hidden state machine. The learner sees only the list of
              actions and the message after each one.
            </p>
          </section>
        )}

        {run && !comparison && step && note && (
          <>
            <Counters step={step} />
            <div className="transport">
              <Playback
                index={index}
                last={last}
                playing={playing}
                speed={speed}
                onMove={moveTo}
                onTogglePlay={togglePlay}
                onSpeed={setSpeed}
              />
              <p className={`message message-${report?.status ?? step.kind}`} aria-live="polite">
                {report ? headline(report) : step.message}
              </p>
            </div>
            <div className="columns">
              <section className="panel" aria-labelledby="diagram-title">
                <div className="panel-head">
                  <h2 id="diagram-title">Learned state machine</h2>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={showLoops}
                      onChange={(event) => setShowLoops(event.target.checked)}
                    />
                    Show loops
                  </label>
                </div>
                <Diagram
                  step={step}
                  finalCount={statesOf(run.machine).length}
                  bugPath={bugPath}
                  showLoops={showLoops}
                />
                {!showLoops && (
                  <p className="hint">Actions that keep the app in the same state are hidden.</p>
                )}
              </section>
              <div className="side">
                {report && <ResultPanel report={report} />}
                <section className="panel table-panel" aria-labelledby="table-title">
                  <h2 id="table-title">Observation table</h2>
                  <ObservationTable step={step} />
                </section>
                {index === last && report?.status !== "none" && (
                  <p className="trust">
                    <b>Learned machine:</b> {run.guarantee.text}
                  </p>
                )}
                <TheoryPanel note={note} impostor={run.impostor} />
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}
