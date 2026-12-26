import type { Runtime } from './runtime';

export function bayes(panel: HTMLElement, runtime: Runtime) {
  const controls = Array.from(panel.querySelectorAll('input'));
  const percent = panel.querySelectorAll('output');
  const probability = panel.querySelector('strong')!;
  const count = panel.querySelector('[role="status"]')!;
  const ctx = panel.querySelector('canvas')!.getContext('2d');
  function render() {
    const [prior, sensitivity, falseAlarm] = controls.map((control, i) => {
      percent[i].value = control.value + '%';
      return control.valueAsNumber / 100;
    });
    const chance = runtime.posterior(prior, sensitivity, falseAlarm);
    const trueFailures = Math.round(10000 * prior * sensitivity);
    const falseFailures = Math.round(10000 * (1 - prior) * falseAlarm);
    const failed = trueFailures + falseFailures;
    probability.textContent = (chance * 100).toFixed(1) + '%';
    count.textContent = 'Of 10,000 builds, ' + failed.toLocaleString('en-US') + ' fail and ' +
      trueFailures.toLocaleString('en-US') + ' of those have a bug.';
    if (!ctx) return;
    ctx.clearRect(0, 0, 1200, 300);
    for (let i = 0; i < 10000; i++) {
      if (i === 0) ctx.fillStyle = '#ff985e';
      if (i === trueFailures) ctx.fillStyle = '#9ebeff';
      if (i === failed) ctx.fillStyle = '#43424c';
      ctx.fillRect(Math.floor(i / 50) * 6, (i % 50) * 6, 4, 4);
    }
  }
  controls.forEach(input => input.addEventListener('input', render));
  render();
}
