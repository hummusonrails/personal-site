import { geoDistance, geoEquirectangular, geoPath } from 'd3-geo';
import { stops } from '@/data/stops';
import type { Runtime } from './runtime';

// Clip great circles at the antimeridian so Pacific flights continue on the
// opposite edge of the map instead of drawing a line through every continent.
const draw = geoPath(geoEquirectangular()
  .scale(1024 / (2 * Math.PI)).translate([512, 256]).precision(.1));

// The map shares the globe's equirectangular texture. The path and length
// come from a great circle on a sphere, not the length of a line on a map.
export function flight(from: number, to: number) {
  const { city: origin, lat: latA, lon: lonA } = stops[from];
  const { city: destination, lat: latB, lon: lonB } = stops[to];
  const start: [number, number] = [lonA, latA];
  const end: [number, number] = [lonB, latB];
  const path = draw({ type: 'LineString', coordinates: [start, end] }) ?? '';
  const miles = Math.round(3958.8 * geoDistance(start, end));
  return { origin, destination, path, miles };
}

type Leg = ReturnType<typeof flight>;

// One traveler in this tab. The dashboard consumes the same kind of event
// as the original contract's MilesEarned stream. No wallet or RPC calls.
export function miles(panel: HTMLElement, runtime: Runtime, motion: () => boolean) {
  const origin = panel.querySelector('strong')!;
  const destination = panel.querySelector('select')!;
  const balance = panel.querySelector('output')!;
  const status = panel.querySelector('[role="status"]')!;
  const history = panel.querySelector('ol')!;
  const planned = panel.querySelector<SVGPathElement>('.planned')!;
  const legs = panel.querySelector('.last-legs')!;
  const dots = panel.querySelectorAll('.airport');
  const format = (n: number) => n.toLocaleString('en-US');
  let from = 0;
  let total = 0;

  function preview(to: number) {
    const leg = flight(from, to);
    origin.textContent = leg.origin;
    Array.from(destination.options).forEach((option, i) => { option.disabled = i === from; });
    destination.selectedIndex = to;
    planned.setAttribute('d', leg.path);
    if (motion()) planned.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 680, easing: 'ease-out' });
    dots.forEach((point, i) => {
      point.classList.toggle('departure', i === from);
      point.classList.toggle('arrival', i === to);
    });
    balance.value = format(total) + ' miles';
    status.textContent = leg.origin + ' to ' + leg.destination + ' adds ' + format(leg.miles) + ' miles.';
  }
  panel.addEventListener('MilesEarned', event => {
    const leg = (event as CustomEvent<Leg>).detail;
    const row = document.createElement('li');
    const amount = document.createElement('span');
    amount.textContent = '+' + format(leg.miles);
    row.append(leg.origin + ' to ' + leg.destination, amount);
    history.prepend(row);
    const route = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    route.setAttribute('d', leg.path);
    legs.prepend(route);
    if (history.children.length > 3) {
      history.lastElementChild!.remove();
      legs.lastElementChild!.remove();
    }
  });
  panel.querySelector('.run')!.addEventListener('click', () => {
    const to = destination.selectedIndex;
    const leg = flight(from, to);
    total = runtime.checkIn(total, leg.miles);
    panel.dispatchEvent(new CustomEvent('MilesEarned', { detail: leg, bubbles: true }));
    from = to;
    preview((to + 1) % stops.length);
  });
  destination.addEventListener('change', () => preview(destination.selectedIndex));
  function reset() {
    history.replaceChildren();
    legs.replaceChildren();
    total = from = 0;
    preview(1);
  }
  panel.querySelector('[data-reset]')!.addEventListener('click', reset);
  reset();
}
