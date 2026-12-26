// Simulate just the status and header exchange. The bodies are deliberately
// simplified. No fetch, signatures, facilitator, settlement or real tokens.
export const price = 3;

export function service(request: Request) {
  if (request.headers.get('Payment-Signature') !== 'demo-only') {
    return new Response(null, {
      status: 402,
      headers: { 'Payment-Required': btoa(JSON.stringify({ price })) },
    });
  }
  return new Response('Demo inference', {
    status: 200,
    headers: { 'Payment-Response': btoa(JSON.stringify({ success: true })) },
  });
}

export function payment(panel: HTMLElement) {
  const budget = panel.querySelector('input')!;
  const value = panel.querySelector('output')!;
  const action = panel.querySelector<HTMLButtonElement>('[data-send]')!;
  const lines = panel.querySelector('ol')!;
  const status = panel.querySelector('[role="status"]')!;
  let quote = 0;
  let finished = false;

  function reset() {
    lines.replaceChildren();
    quote = 0;
    finished = false;
    value.value = budget.value + ' credits';
    action.disabled = false;
    action.textContent = 'Send request';
    status.textContent = 'Ready to ask the service for a price.';
  }

  function log(direction: string, header: string) {
    const entry = document.createElement('li');
    const info = document.createElement('span');
    info.textContent = header;
    entry.append(direction, info);
    lines.append(entry);
  }

  function decide() {
    value.value = budget.value + ' credits';
    if (finished) return reset();
    if (!quote) return;
    const allowed = quote <= budget.valueAsNumber;
    status.textContent = allowed
      ? 'The price fits. Retry with a mock authorization.'
      : 'Over budget. Raise the limit or start over.';
    action.disabled = !allowed;
    action.textContent = allowed ? 'Retry request' : 'Over budget';
  }

  action.addEventListener('click', () => {
    const authorized = quote > 0 && quote <= budget.valueAsNumber;
    const request = new Request('https://example.invalid/inference', {
      method: 'POST',
      headers: authorized ? { 'Payment-Signature': 'demo-only' } : {},
    });
    log('POST /inference', authorized ? 'PAYMENT-SIGNATURE' : 'No payment');
    const reply = service(request);
    if (reply.status === 402) {
      quote = JSON.parse(atob(reply.headers.get('Payment-Required')!)).price;
      log('402 Payment Required', 'PAYMENT-REQUIRED · ' + quote + ' credits');
      decide();
    } else {
      log('200 OK', 'PAYMENT-RESPONSE');
      status.textContent = 'Success. ' + (budget.valueAsNumber - quote) + ' credits left in this run.';
      finished = true;
      action.disabled = true;
      action.textContent = 'Complete';
    }
  });
  budget.addEventListener('input', decide);
  panel.querySelector('[data-reset]')!.addEventListener('click', reset);
  reset();
}
