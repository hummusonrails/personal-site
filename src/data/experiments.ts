// These links always point to the original projects. The browser versions
// live here so the site can be explored without accounts or a development kit.
export const experiments = [
  {
    id: 'life', short: 'Life', title: 'Game of Life',
    repo: 'stylus-workshop-gol',
    intro: 'I teach Rust by asking a room full of developers to bring a handful of pixels to life. In the workshop we deploy the board to Arbitrum Stylus.',
    tryIt: 'Clear the board, draw three cells in a line, then step forward twice.',
  },
  {
    id: 'fleet', short: 'Battleship', title: 'Encrypted fleet',
    repo: 'confidential-battleship-arbitrum',
    intro: 'Can you fire at a ship without looking at the board? My original game uses Fhenix on Arbitrum. Here, Microsoft SEAL runs in a WebAssembly worker on your device.',
    tryIt: 'Tap a square. Each quarter hides one straight ship. The worker decrypts just the result of your shot.',
  },
  {
    id: 'algorithms', short: 'Live code', title: 'Code in motion',
    repo: 'js-algorithms',
    intro: 'These are four interview exercises from my JavaScript algorithms repo. Here you can edit them and run them in QuickJS, compiled to WebAssembly.',
    tryIt: 'Change > to < in the sort. Each call to plot records a frame. Drag the slider to step through your run.',
  },
  {
    id: 'ruby', short: 'Ruby', title: 'Pass the mic',
    repo: 'battlesnake',
    intro: 'A Battlesnake bot picks a direction each turn. Here you’ll write a Ruby method that makes the same choice to pass a microphone through an audience.',
    tryIt: 'Run the first route, then try a full room. You’ll need :left and :down to reach everyone in order. The first seat is (0, 0) at the top left.',
  },
  {
    id: 'badge', short: 'Badges', title: 'At the door',
    repo: 'wasmcloud-workshop-wasmio',
    intro: 'At Wasm I/O we built a Rust server and a Go database. I’ve wired the two languages together in your browser to run a conference check-in desk.',
    tryIt: 'Check in twice with the same name. Rust asks Go how many times you’ve been here. Give the badge a tug or save a copy.',
  },
  {
    id: 'vectors', short: 'Vector search', title: 'Search my writing',
    repo: 'vector-search-nodejs-workshop',
    intro: 'In my Node.js workshop we search a database with embeddings. Here you can search the articles I’ve written using word frequencies instead.',
    tryIt: 'Try “Ruby” or “AI agents”. The closer the cosine score is to one, the more closely the terms match.',
  },
  {
    id: 'pitgama', short: 'Pitgama', title: 'A time for words',
    repo: 'pitgama',
    intro: 'Malki Davis, Yechiel Kalmenson and I built Pitgama to explore Jewish texts with code. Here are the 14 pairs in Ecclesiastes 3, laid out like a clock.',
    tryIt: 'Tap a pair. Each band counts one Hebrew letter after “a time”. Sort by how many letters you’d add, remove or replace to turn one phrase into the other.',
  },
  {
    id: 'dilemma', short: 'Prisoner’s dilemma', title: 'Prisoner’s dilemma',
    repo: 'arbitrum-prisoners-dilemma-workshop',
    intro: 'I use this game to teach smart contracts. Play five rounds against a strategy of your choice, with the same payoffs as the workshop.',
    tryIt: 'Cooperate together and you each get one point. A lone defector gets 1½. Anyone facing a defector gets ½.',
  },
  {
    id: 'bayes', short: 'Bayes’ rule', title: 'Is the build broken?',
    repo: 'probability-cli',
    intro: 'A test just failed. Did your last commit actually break something? Start with the inputs from my Rust probability calculator.',
    tryIt: 'Turn up the false alarm rate. Of all the failed builds, how many have a real bug?',
  },
  {
    id: 'miles', short: 'Miles', title: 'Miles earned',
    repo: 'miles-earned',
    intro: 'Pick a route between cities where I’ve spoken. I built Miles Earned to show how a web app can listen to events from a Rust contract on Arbitrum.',
    tryIt: 'Check in to add the distance to your balance. This version runs locally in WebAssembly and shows your last three flights.',
  },
  {
    id: 'readability', short: 'Readability', title: 'Read it back',
    repo: 'readability-scores',
    intro: 'How hard is this paragraph to read? My JavaScript library counts words, sentences and syllables to estimate two Flesch scores for English.',
    tryIt: 'Paste a paragraph and split a long sentence in two. Higher ease scores mean simpler prose. Your text stays in this tab.',
  },
  {
    id: 'x402', short: 'HTTP 402', title: 'A request that pays',
    repo: 'x402-demo-arbitrum',
    intro: 'What should an agent do when an API asks for payment? Try the request and retry from my Arbitrum demo, one HTTP exchange at a time.',
    tryIt: 'Set a spending limit. This local simulation uses pretend credits and a mock signature. No wallet or funds are involved.',
  },
] as const;

export type Experiment = (typeof experiments)[number]['id'];
export const original = (repo: string) => 'https://github.com/hummusonrails/' + repo;
