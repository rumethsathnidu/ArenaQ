import { z } from "zod";
export const questionSchema = z
  .object({
    text: z.string().trim().min(3).max(240),
    type: z.enum(["multiple", "boolean"]),
    options: z.array(z.string().trim().min(1).max(100)).min(2).max(4),
    correct: z.number().int().min(0).max(3),
    seconds: z.number().int().min(5).max(90),
  })
  .superRefine((q, c) => {
    if (
      q.correct >= q.options.length ||
      (q.type === "boolean" &&
        (q.options.length !== 2 ||
          q.options[0] !== "True" ||
          q.options[1] !== "False")) ||
      (q.type === "multiple" && q.options.length !== 4)
    )
      c.addIssue({
        code: "custom",
        message:
          "Use four choices or True / False, and select a valid correct answer.",
      });
  });
export const quizSchema = z.object({
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().max(180).default(""),
  category: z.string().trim().min(1).max(30),
  questions: z.array(questionSchema).min(1).max(40),
});
export type Quiz = z.infer<typeof quizSchema> & { id: string };
export const joinSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
  name: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(
      /^[\p{L}\p{N} _-]+$/u,
      "Use letters, numbers, spaces, hyphens or underscores.",
    ),
});
