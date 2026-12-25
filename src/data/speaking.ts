interface Talk { id: string; title: string; about: string; given?: string; recording?: string }

/** Talks Ben offers, in the order /talks lists them. `/invite?talk=<id>` opens the form with that talk picked. */
export const OFFERED_TALKS: Talk[] = [
  {
    id: 'agent-payments',
    title: 'HTTP-Native Payments for the Agentic Economy',
    about: 'Every checkout page assumes a person with a credit card. I show how an AI agent pays for a request over plain HTTP with x402, and how to make your own service ready for agents that pay.',
    given: 'DEVWorld and ETHPrague, 2026',
    recording: 'https://www.youtube.com/watch?v=YNmcn-mLpv8',
  },
  {
    id: 'agent-said-it-worked',
    title: 'Your Agent Said It Worked. Did It?',
    about: 'Most agent failures I’ve seen didn’t throw an error. They returned a success. I show real ones from goose, OpenClaw and MCP Inspector, what fixed them, and the checks I now run in production.',
  },
  {
    id: 'evaluating-agent-skills',
    title: 'When the Small Model Beat the Frontier Model: Evaluating Agent Skills',
    about: 'One skill file took a small model from 58% to 90% correct and cut its token use by 93%. I run the eval live, go through the report, and show how to test your own skills.',
  },
  {
    id: 'confidential-battleship',
    title: 'Computing on Data You Can’t Read: Confidential Battleship, Live',
    about: 'You pick a square on a board nobody can see, not even the code running the game. I build it live with fully homomorphic encryption, then the audience calls the shots.',
  },
  {
    id: 'user-uncertainty',
    title: 'How to Decipher User Uncertainty with GenAI and Vector Search',
    about: 'People often can’t say what they want in a search box. I show how to generate embeddings and set up a vector index, so a vague query still finds the right result.',
    given: 'CityJS Athens and hayaData, 2024',
    recording: 'https://youtu.be/MK1MymRdrvQ',
  },
];

/** What he can build a new talk around. `/invite?talk=<id>` picks a topic the same way it picks a talk. */
export const TOPICS = [
  {
    id: 'agents-in-production',
    title: 'AI agents in production',
    about: 'Agents can report success when the work failed. I run one every day, and I show the checks that catch it.',
  },
  {
    id: 'agent-skills',
    title: 'Evaluating agent skills',
    about: 'How to measure whether a skill file makes your coding agent better, and when it isn’t worth the context.',
  },
  {
    id: 'agents-that-pay',
    title: 'Agents that pay',
    about: 'What changes in your API when the customer is an agent, from x402 to spending limits.',
  },
  {
    id: 'vector-search',
    title: 'Vector search',
    about: 'Search that finds what people mean. I wrote a book on building it with JavaScript.',
  },
  {
    id: 'confidential-apps',
    title: 'Confidential apps',
    about: 'How an app can compute on data it can’t read, and how fast that has to be before people use it.',
  },
  {
    id: 'ai-and-developers',
    title: 'What AI changes for developers',
    about: 'AI can write the code, and you still have to defend it. I also write about this in my newsletter, Code and Conduct.',
  },
  {
    id: 'developer-relations',
    title: 'Developer relations',
    about: 'How to run a DevRel program and measure it without squeezing it into a sales funnel.',
  },
];

/** The title of a talk or topic, or nothing if it isn't on offer. */
export const subjectTitle = (id: string) => [...OFFERED_TALKS, ...TOPICS].find((subject) => subject.id === id)?.title ?? '';
