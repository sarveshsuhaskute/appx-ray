import { useEffect, useState } from "react";
import { showWord } from "../../core/mealy.ts";
import { TOPICS, type StepNote, type TopicId } from "../theory.ts";

export function TheoryPanel({ note }: { readonly note: StepNote }) {
  const [topicId, setTopicId] = useState<TopicId>(note.topic);
  // Follow the run, but let the reader open another topic until the next step.
  useEffect(() => setTopicId(note.topic), [note]);
  const topic = TOPICS[topicId];

  return (
    <section className="panel theory" aria-labelledby="theory-title">
      <div>
        <h2 id="theory-title">Theory of this step</h2>
        <p>{note.text}</p>
        {note.separations.length > 0 && (
          <ul className="separations">
            {note.separations.map(({ state, suffix, here, there }) => (
              <li key={state}>
                Not {state}: <b>{showWord(suffix)}</b> gives “{here}” here, “{there}” in {state}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <div className="topics" role="group" aria-label="Topics">
          {(Object.keys(TOPICS) as TopicId[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === topicId}
              onClick={() => setTopicId(id)}
            >
              {TOPICS[id].title}
            </button>
          ))}
        </div>
        <p>{topic.idea}</p>
        <p className="example">Example: {topic.example}</p>
      </div>
    </section>
  );
}
