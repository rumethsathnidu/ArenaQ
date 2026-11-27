import { useState } from "react";
import { Rocket } from "lucide-react";
import { joinSchema } from "../../server/schema";
export function Join({
  submit,
  busy,
  initialCode = "",
}: {
  submit: (d: unknown) => void;
  busy: boolean;
  initialCode?: string;
}) {
  const [code, setCode] = useState(initialCode),
    [name, setName] = useState(""),
    [error, setError] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const r = joinSchema.safeParse({ code, name });
        if (!r.success) setError(r.error.issues[0].message);
        else {
          setError("");
          submit(r.data);
        }
      }}
    >
      <label>
        Game code
        <input
          className="code-input"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]{6}"
          maxLength={6}
          minLength={6}
          required
          placeholder="000 000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      <label>
        Your nickname
        <input
          minLength={2}
          maxLength={20}
          required
          placeholder="What should we call you?"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button lime full" disabled={busy}>
        <Rocket size={18} />
        Join game
      </button>
      <p className="modal-note">
        Choose a nickname everyone in the room can see.
      </p>
    </form>
  );
}
