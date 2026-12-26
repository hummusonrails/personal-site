import { terms, type Runtime } from './runtime';

export interface Article {
  id: string;
  title: string;
  terms: string;
}

function tokenize(text: string) {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

// Precompute a sparse TF-IDF vector per article. Use only the vocabulary in
// this collection so comparisons fit in the same small Wasm scratch buffer.
export function indexArticles(articles: Article[], runtime: Runtime) {
  const frequency = new Map<string, number>();
  for (const article of articles) {
    for (const word of new Set(tokenize(article.terms))) {
      if (frequency.size < terms || frequency.has(word)) {
        frequency.set(word, (frequency.get(word) ?? 0) + 1);
      }
    }
  }

  function vector(text: string) {
    const counts = new Map<string, number>();
    for (const word of tokenize(text)) {
      if (frequency.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    for (const [word, count] of counts) {
      const idf = 1 + Math.log((articles.length + 1) / (frequency.get(word)! + 1));
      counts.set(word, (1 + Math.log(count)) * idf);
    }
    return counts;
  }

  const vectors = articles.map(article => vector(article.terms));
  return function search(text: string) {
    const query = vector(text);
    const results: { article: Article; score: number }[] = [];
    const { weights } = runtime;
    vectors.forEach((document, i) => {
      let n = 0;
      // Each term contributes exactly once to the dot product and both norms.
      for (const [term, weight] of query) {
        weights[n++] = weight;
        weights[n++] = document.get(term) ?? 0;
      }
      for (const [term, weight] of document) {
        if (query.has(term)) continue;
        weights[n++] = 0;
        weights[n++] = weight;
      }
      const score = runtime.cosine(n / 2);
      if (score > 0) results.push({ article: articles[i], score });
    });
    return results.sort((a, b) => b.score - a.score);
  };
}

// When a title doesn't contain any of the query words, show the match in
// context. Keep the user's input out of regular expressions and markup.
export function matchedExcerpt(article: Article, text: string) {
  const query = new Set(tokenize(text));
  if (tokenize(article.title).some(word => query.has(word))) return;
  const summary = article.terms.slice(article.title.length).trim();
  for (const word of summary.matchAll(/[\p{L}\p{N}]+/gu)) {
    if (!query.has(word[0].toLowerCase())) continue;
    const before = summary.slice(0, word.index);
    const after = summary.slice(word.index + word[0].length);
    return {
      before: before.length <= 40 ? before : '…' + before.slice(-40).replace(/^\S*\s+/, ''),
      match: word[0],
      after: after.length <= 52 ? after : after.slice(0, 52).replace(/\s+\S*$/, '') + '…',
    };
  }
}

export async function vectors(panel: HTMLElement, runtime: Runtime) {
  const input = panel.querySelector('input')!;
  const output = panel.querySelector('ol')!;
  const status = panel.querySelector('[role="status"]')!;
  const retry = panel.querySelector('button')!;
  retry.hidden = true;
  status.textContent = 'Indexing posts…';
  try {
    const response = await fetch('/previews/articles.json');
    if (!response.ok) throw new Error();
    const articles: Article[] = await response.json();
    const search = indexArticles(articles, runtime);

    function render() {
      const results = search(input.value).slice(0, 3);
      status.textContent = results.length
        ? 'Top ' + results.length + ' of ' + articles.length + ' articles'
        : input.value.trim() ? 'No matching terms. Try JavaScript or Arbitrum.' : 'Enter a topic.';
      output.replaceChildren();
      for (const { article, score } of results) {
        const row = document.createElement('li');
        const link = document.createElement('a');
        const value = document.createElement('span');
        link.textContent = article.title;
        link.href = '/blog/' + article.id;
        value.textContent = score.toFixed(3);
        row.style.setProperty('--match', (100 * score).toFixed(2) + '%');
        const excerpt = matchedExcerpt(article, input.value);
        if (excerpt) {
          const context = document.createElement('small');
          const match = document.createElement('mark');
          match.textContent = excerpt.match;
          context.append(excerpt.before, match, excerpt.after);
          link.append(context);
        }
        row.append(link, value);
        output.append(row);
      }
    }
    input.addEventListener('input', render);
    render();
  } catch {
    status.textContent = 'The article index didn’t load.';
    retry.hidden = false;
    retry.onclick = () => void vectors(panel, runtime);
  }
}
