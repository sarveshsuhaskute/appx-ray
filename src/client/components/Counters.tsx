import type { LearningStep } from "../../core/lstar.ts";

export function Counters({ step }: { readonly step: LearningStep }) {
  const { learning, testing } = step.stats;
  const split = (a: number, b: number) =>
    `${a.toLocaleString("en")} learning + ${b.toLocaleString("en")} testing`;
  const items = [
    { name: "Queries asked", value: learning.asked + testing.asked, note: split(learning.asked, testing.asked) },
    { name: "Cache hits", value: learning.cached + testing.cached, note: split(learning.cached, testing.cached) },
    { name: "States found", value: step.diagram.states.length },
    { name: "Learning rounds", value: step.round },
  ];
  return (
    <dl className="counters">
      {items.map(({ name, value, note }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            <strong>{value.toLocaleString("en")}</strong>
            {note && <span>{note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
