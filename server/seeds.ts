import type { Quiz } from "./schema";
const q = (text: string, options: string[], correct: number, seconds = 20) => ({
  text,
  options,
  correct,
  seconds,
  type: "multiple" as const,
});
export const seeds: Quiz[] = [
  {
    id: "world",
    title: "A world of wonders",
    description:
      "Big discoveries. Unexpected places. How well do you know our planet?",
    category: "Geography",
    questions: [
      q(
        "Which country has the most time zones?",
        ["Russia", "France", "China", "United States"],
        1,
      ),
      q(
        "Which is the largest ocean on Earth?",
        ["Atlantic", "Indian", "Pacific", "Arctic"],
        2,
      ),
      q(
        "Where would you find Machu Picchu?",
        ["Mexico", "Peru", "Chile", "Brazil"],
        1,
      ),
      {
        text: "The Sahara is the largest hot desert in the world.",
        type: "boolean",
        options: ["True", "False"],
        correct: 0,
        seconds: 15,
      },
      q(
        "Which city sits on two continents?",
        ["Istanbul", "Cairo", "Lisbon", "Athens"],
        0,
      ),
    ],
  },
  {
    id: "science",
    title: "Think like a scientist",
    description:
      "From tiny atoms to distant galaxies. Let your curiosity take the lead.",
    category: "Science",
    questions: [
      q(
        "Which planet has the most prominent rings?",
        ["Mars", "Venus", "Saturn", "Neptune"],
        2,
      ),
      q("What is the chemical symbol for gold?", ["Ag", "Au", "Fe", "Go"], 1),
      {
        text: "Sound travels faster in water than in air.",
        type: "boolean",
        options: ["True", "False"],
        correct: 0,
        seconds: 15,
      },
      q(
        "What powers the Sun?",
        [
          "Nuclear fission",
          "Chemical reactions",
          "Nuclear fusion",
          "Gravity alone",
        ],
        2,
      ),
    ],
  },
  {
    id: "culture",
    title: "The culture club",
    description:
      "A little art, a little music, and a whole lot of “I know this one”.",
    category: "Culture",
    questions: [
      q(
        "Who painted The Starry Night?",
        ["Claude Monet", "Vincent van Gogh", "Pablo Picasso", "Frida Kahlo"],
        1,
      ),
      q(
        "How many strings does a standard guitar have?",
        ["Four", "Five", "Six", "Eight"],
        2,
      ),
      q(
        "Which instrument has keys, pedals and strings?",
        ["Flute", "Piano", "Trumpet", "Drum"],
        1,
      ),
      {
        text: "A haiku traditionally has three lines.",
        type: "boolean",
        options: ["True", "False"],
        correct: 0,
        seconds: 15,
      },
    ],
  },
];
