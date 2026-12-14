import { guideReply } from '@/lib/site-guide';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

async function index(path: string) {
  const response = await fetch(path, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('Missing index');
  return response.json();
}

export async function answer(thread: HTMLElement, question: string) {
  const request = element('div', 'chat-message');
  request.append(element('div', 'chat-avatar chat-avatar-user', 'You'), element('p', '', question));
  thread.append(request);
  thread.scrollTop = thread.scrollHeight;

  const reply = await guideReply(question, {
    posts: () => index('/api/posts.json').catch(() => []),
    talks: () => index('/api/talks.json').catch(() => []),
  });

  const message = element('div', 'chat-message');
  const body = element('div', 'chat-message-content');
  body.append(element('p', 'chat-lede', reply.text));
  if (reply.items.length) {
    const list = element('ul', 'chat-list');
    for (const item of reply.items) {
      const row = element('li', '');
      const link = element('a', 'chat-link', item.label);
      link.href = item.url;
      row.append(link);
      if (item.description) row.append(element('span', 'chat-list-meta', item.description));
      list.append(row);
    }
    body.append(list);
  }
  const buttons = element('div', 'chat-suggestions');
  for (const prompt of reply.suggestions) {
    const button = element('button', 'chat-suggestion', prompt);
    button.type = 'button';
    buttons.append(button);
  }
  body.append(buttons);
  message.append(element('div', 'chat-avatar chat-avatar-assistant', 'BG'), body);
  thread.append(message);
  thread.scrollTop = message.offsetTop - thread.offsetTop;
}
