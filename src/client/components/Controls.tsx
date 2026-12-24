import type { AppVersion } from "../../apps/types.ts";
import { COUNTEREXAMPLE_METHODS, type CounterexampleMethod } from "../../core/counterexample.ts";
import type { TestingOptions } from "../../core/testing.ts";
import type { AppsResponse } from "../../server/contract.ts";
import { METHOD_NAMES } from "../comparison.ts";

export interface Settings {
  readonly appId: string;
  readonly version: AppVersion;
  readonly testing: TestingOptions;
  readonly counterexamples: CounterexampleMethod;
}

interface Props {
  readonly info: AppsResponse;
  readonly settings: Settings;
  readonly busy: boolean;
  readonly canFindBugs: boolean;
  readonly onChange: (settings: Settings) => void;
  readonly onLearn: () => void;
  readonly onFindBugs: () => void;
  readonly onCompare: () => void;
}

export function Controls(props: Props) {
  const { info, settings, busy, canFindBugs, onChange, onLearn, onFindBugs, onCompare } = props;
  const { testing } = settings;
  const releases = info.apps.find(({ id }) => id === settings.appId)?.releases;
  const setTesting = (next: TestingOptions) => onChange({ ...settings, testing: next });

  return (
    <form
      className="controls"
      onSubmit={(event) => {
        event.preventDefault();
        onLearn();
      }}
    >
      <fieldset disabled={busy}>
        <label>
          App
          <select
            value={settings.appId}
            onChange={(event) => onChange({ ...settings, appId: event.target.value })}
          >
            {info.apps.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Version
          <select
            value={settings.version}
            onChange={(event) => onChange({ ...settings, version: event.target.value as AppVersion })}
          >
            <option value="correct">Correct{releases && ` (${releases.correct})`}</option>
            <option value="buggy">Buggy{releases && ` (${releases.buggy})`}</option>
          </select>
        </label>
        <label>
          Testing
          <select
            value={testing.method}
            onChange={(event) =>
              setTesting(event.target.value === "random" ? info.defaults.random : info.defaults.wMethod)
            }
          >
            <option value="w-method">W-method</option>
            <option value="random">Random</option>
          </select>
        </label>
        {testing.method === "w-method" ? (
          <label>
            Extra states
            <select
              value={testing.extraStates}
              onChange={(event) =>
                setTesting({ method: "w-method", extraStates: Number(event.target.value) })
              }
            >
              {Array.from({ length: info.maxExtraStates + 1 }, (_, k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <NumberField label="Seed" value={testing.seed} min={0} max={2 ** 32 - 1}
              onChange={(seed) => setTesting({ ...testing, seed })} />
            <NumberField label="Tests" value={testing.tests} min={1} max={100_000}
              onChange={(tests) => setTesting({ ...testing, tests })} />
            <NumberField label="Longest test" value={testing.maxLength} min={1} max={100}
              onChange={(maxLength) => setTesting({ ...testing, maxLength })} />
          </>
        )}
        <label title="What to add to the table when a counterexample is found">
          Columns
          <select
            value={settings.counterexamples}
            onChange={(event) =>
              onChange({ ...settings, counterexamples: event.target.value as CounterexampleMethod })
            }
          >
            {COUNTEREXAMPLE_METHODS.map((method) => (
              <option key={method} value={method}>
                {METHOD_NAMES[method]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="primary">
          Learn
        </button>
        <button type="button" className="danger" disabled={!canFindBugs} onClick={onFindBugs}>
          Find bugs
        </button>
        <button type="button" onClick={onCompare}>
          Compare
        </button>
      </fieldset>
    </form>
  );
}

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
}

function NumberField({ label, value, min, max, onChange }: NumberFieldProps) {
  return (
    <label>
      {label}
      <input
        type="number"
        required
        step={1}
        min={min}
        max={max}
        // An empty box is NaN, which the browser reports as "required" on submit.
        value={Number.isNaN(value) ? "" : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}
