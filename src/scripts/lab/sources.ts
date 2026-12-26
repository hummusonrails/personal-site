import rules from './rules.ts?raw';
import life from './life.rs?raw';
import kernels from './workshop.rs?raw';
import greeting from './hello.rs?raw';
import registry from './registry.go?raw';
import binding from './register.ts?raw';
import fleet from './fleet.ts?raw';
import verses from '../../data/kohelet.ts?raw';
import pitgama from './pitgama.ts?raw';
import { rubyProgram, starter, rooms } from './microphone';
import ruby from '../../../scripts/mruby/runner.c?raw';
import miles from './miles.ts?raw';
import articles from './articles.ts?raw';
import dilemma from './dilemma.ts?raw';
import reading from './reading.ts?raw';
import payment from './payment.ts?raw';
import type { Experiment } from '@/data/experiments';

// Extract the same functions that run, without sending a second copy of the
// source or the compiler to anyone who doesn't open the code viewer.
const kernel = (name: string) => {
  const start = kernels.indexOf('pub extern "C" fn ' + name + '(');
  return kernels.slice(start, kernels.indexOf('\n}', start) + 2);
};
const snippets: Record<Exclude<Experiment, 'algorithms'>, { language: string; text: string }[]> = {
  life: [{ language: 'Rust', text: life }, { language: 'QuickJS · Rule table', text: rules }],
  fleet: [{ language: 'TypeScript · Microsoft SEAL', text: fleet }],
  pitgama: [
    { language: 'Hebrew text · Sefaria', text: verses },
    { language: 'TypeScript', text: pitgama.split('export function pitgama')[0].trim() },
    { language: 'Rust · Levenshtein distance', text: kernel('edits') },
  ],
  ruby: [
    { language: 'Ruby · One turn at a time', text: rubyProgram(starter, rooms[0].seats) },
    { language: 'C · mruby in WebAssembly', text: ruby },
  ],
  miles: [
    { language: 'Rust · Local balance', text: kernel('check_in') },
    { language: 'TypeScript · Flight path and event stream', text: miles },
  ],
  badge: [
    { language: 'Rust · Check in', text: greeting },
    { language: 'Go · Guest list', text: registry },
    { language: 'TypeScript · Linking the modules', text: binding.slice(binding.indexOf('export function linkBadge')) },
  ],
  vectors: [
    { language: 'Rust', text: kernel('cosine_squared') },
    { language: 'TypeScript', text: articles.split('export function vectors')[0].trim() },
  ],
  dilemma: [
    { language: 'Rust · Half points', text: kernel('payoff') },
    { language: 'TypeScript', text: dilemma.split('export function dilemma')[0] },
  ],
  bayes: [{ language: 'Rust', text: kernel('posterior') }],
  readability: [
    { language: 'Rust', text: kernel('reading_ease') + '\n\n' + kernel('grade_level') },
    { language: 'TypeScript', text: reading.split('export function reading')[0] },
  ],
  x402: [{ language: 'TypeScript · Local simulation', text: payment }],
};

export default snippets;
