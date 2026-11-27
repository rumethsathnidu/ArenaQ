import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { quizSchema } from "../../server/schema";
export function Editor({
  save,
  busy,
}: {
  save: (q: unknown) => void;
  busy: boolean;
}) {
  const blank = () => ({
    text: "",
    type: "multiple" as "multiple" | "boolean",
    options: ["", "", "", ""],
    correct: 0,
    seconds: 20,
  });
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [category, setCategory] = useState("General"),
    [questions, setQuestions] = useState([blank()]),
    [error, setError] = useState("");
  const update = (i: number, change: Partial<ReturnType<typeof blank>>) =>
    setQuestions((old) =>
      old.map((q, j) => (i === j ? { ...q, ...change } : q)),
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const result = quizSchema.safeParse({
          title,
          description,
          category,
          questions,
        });
        if (!result.success) setError(result.error.issues[0].message);
        else save(result.data);
      }}
    >
      <label>
        Quiz title
        <input
          required
          minLength={3}
          maxLength={80}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="The ultimate Friday quiz"
        />
      </label>
      <div className="form-row">
        <label>
          Description
          <input
            maxLength={180}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What’s the challenge?"
          />
        </label>
        <label>
          Category
          <input
            required
            maxLength={30}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </label>
      </div>
      {questions.map((q, i) => (
        <fieldset key={i}>
          <legend>Question {i + 1}</legend>
          <label>
            Question
            <input
              required
              minLength={3}
              maxLength={240}
              value={q.text}
              onChange={(e) => update(i, { text: e.target.value })}
              placeholder="Ask something worth knowing…"
            />
          </label>
          <div className="form-row">
            <label>
              Question type
              <select
                value={q.type}
                onChange={(e) =>
                  update(
                    i,
                    e.target.value === "boolean"
                      ? {
                          type: "boolean",
                          options: ["True", "False"],
                          correct: 0,
                        }
                      : {
                          type: "multiple",
                          options: ["", "", "", ""],
                          correct: 0,
                        },
                  )
                }
              >
                <option value="multiple">Multiple choice</option>
                <option value="boolean">True / false</option>
              </select>
            </label>
            <label>
              Time limit
              <select
                value={q.seconds}
                onChange={(e) => update(i, { seconds: Number(e.target.value) })}
              >
                {[5, 10, 15, 20, 30, 45, 60, 90].map((n) => (
                  <option key={n} value={n}>
                    {n} seconds
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="field-hint">
            Select the circle beside the correct answer.
          </p>
          <div className="editor-options">
            {q.options.map((o, j) => (
              <label key={j} className="editor-option">
                <input
                  type="radio"
                  name={"correct-" + i}
                  checked={q.correct === j}
                  onChange={() => update(i, { correct: j })}
                  aria-label={`Answer ${j + 1} is correct`}
                />
                <input
                  required
                  maxLength={100}
                  aria-label={`Answer ${j + 1}`}
                  value={o}
                  readOnly={q.type === "boolean"}
                  placeholder={`Answer ${j + 1}`}
                  onChange={(e) =>
                    update(i, {
                      options: q.options.map((x, k) =>
                        j === k ? e.target.value : x,
                      ),
                    })
                  }
                />
              </label>
            ))}
          </div>
          {questions.length > 1 && (
            <button
              className="text-button"
              type="button"
              onClick={() =>
                setQuestions((old) => old.filter((_, j) => j !== i))
              }
            >
              Remove question
            </button>
          )}
        </fieldset>
      ))}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button
          className="button secondary"
          type="button"
          disabled={questions.length >= 40}
          onClick={() => setQuestions((old) => [...old, blank()])}
        >
          <Plus size={17} />
          Add question
        </button>
        <button className="button lime" disabled={busy}>
          <Check size={18} />
          Save quiz
        </button>
      </div>
    </form>
  );
}
