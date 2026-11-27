import type { Quiz } from "../../server/schema";
import type { Engine } from "../../server/engine";
export type LibraryQuiz = Omit<Quiz, "questions"> & {
  questions: Omit<Quiz["questions"][number], "correct">[];
};
export type State = ReturnType<Engine["view"]>;
export type Session = { code: string; token: string; role: "host" | "player" };
