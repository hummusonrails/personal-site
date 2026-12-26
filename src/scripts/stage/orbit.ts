import { geoInterpolate, geoDistance } from 'd3-geo';

const radians = Math.PI / 180;
const angle = (n: number) => Math.atan2(Math.sin(n), Math.cos(n));

function position(lon: number, lat: number, yaw: number, tilt: number) {
  const x = Math.sin(lon - yaw) * Math.cos(lat);
  const y = Math.sin(lat) * Math.cos(tilt) - Math.cos(lon - yaw) * Math.cos(lat) * Math.sin(tilt);
  const z = Math.sin(lat) * Math.sin(tilt) + Math.cos(lon - yaw) * Math.cos(lat) * Math.cos(tilt);
  return { x, y: -y, z };
}

// Sample an elevated great circle once per selection. Project these same
// coordinates with the LED camera, clipping only where the Earth hides a path.
type Point = { lon: number; lat: number };
function arc(start: Point, end: Point) {
  const a: [number, number] = [start.lon / radians, start.lat / radians];
  const b: [number, number] = [end.lon / radians, end.lat / radians];
  const route = geoInterpolate(a, b);
  const altitude = Math.min(.21, geoDistance(a, b) * .14);
  return Array.from({ length: 49 }, (_, i) => {
    const t = i / 48;
    const [lon, lat] = route(t);
    return { lon: lon * radians, lat: lat * radians, height: 1 + altitude * Math.sin(t * Math.PI) };
  });
}

export function orbit(host: HTMLElement, invalidate: () => void) {
  const pins = [...host.querySelectorAll<HTMLElement>('.city')].map(el => ({
    el, lon: Number(el.dataset.lon) * radians, lat: Number(el.dataset.lat) * radians,
  }));
  const index = document.querySelector<HTMLElement>('.route-index')!;
  const stops = [...index.querySelectorAll('li')];
  const [previous, next] = index.querySelectorAll('button');
  const lines = [...host.querySelectorAll('path')];
  const flight = host.querySelector('circle')!;
  let active = 0;
  let previousCity = 0;
  let travel = 1;
  let paths: ReturnType<typeof arc>[] = [];
  let yaw = pins[0].lon - .28;
  let tilt = pins[0].lat - .31;
  let targetYaw = yaw;
  let targetTilt = tilt;
  let drag: { x: number; yaw: number; pointer: number } | undefined;

  const select = (i: number) => {
    previousCity = active;
    active = (i + pins.length) % pins.length;
    paths = pins.map((pin, n) => n === active ? [] : arc(pins[active], pin));
    travel = previousCity === active ? 1 : 0;
    pins.forEach(({ el }, n) => {
      el.classList.toggle('current', n === active);
      stops[n].hidden = n !== active;
    });
    targetYaw = pins[active].lon - .28;
    targetTilt = pins[active].lat - .31;
    invalidate();
  };
  previous.addEventListener('click', () => select(active - 1));
  next.addEventListener('click', () => select(active + 1));
  index.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    select(active + (event.key === 'ArrowLeft' ? -1 : 1));
    if (event.target instanceof HTMLAnchorElement) {
      stops[active].querySelector('a')?.focus({ preventScroll: true });
    }
  });
  index.dataset.ready = '';
  select(0);

  // Native vertical scrolling stays available even when a swipe starts on the globe.
  host.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary || !host.closest('.projecting')) return;
    drag = { x: e.clientX, yaw, pointer: e.pointerId };
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener('pointermove', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    yaw = targetYaw = drag.yaw - (e.clientX - drag.x) * 3.8 / host.offsetWidth;
    invalidate();
  });
  host.addEventListener('lostpointercapture', e => {
    if (drag?.pointer !== e.pointerId) return;
    drag = undefined;
    select(active);
  });
  host.addEventListener('pointerup', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const delta = e.clientX - drag.x;
    drag = undefined;
    if (Math.abs(delta) > 14) {
      const distance = (i: number) => Math.abs(angle(pins[i].lon - .28 - yaw));
      select(pins.reduce((best, _, i) => distance(i) < distance(best) ? i : best, active));
    } else {
      const rect = host.getBoundingClientRect();
      const x = (e.clientX - rect.left - rect.width / 2) / (rect.width * .46);
      const y = (e.clientY - rect.top - rect.height / 2) / (rect.width * .46);
      let nearest = .16;
      pins.forEach(({lon, lat}, i) => {
        const p = position(lon, lat, yaw, tilt);
        const distance = Math.hypot(p.x - x, p.y - y);
        if (p.z > 0 && distance < nearest) {
          nearest = distance;
          select(i);
        }
      });
    }
    invalidate();
  });

  return {
    get moving() { return travel < 1 || Math.abs(angle(targetYaw - yaw)) + Math.abs(targetTilt - tilt) > .0002; },
    reset() {
      host.style.removeProperty('opacity');
      for (const pin of pins) {
        pin.el.style.left = (50 + pin.lon / (2 * Math.PI) * 100) + '%';
        pin.el.style.top = (50 - pin.lat / Math.PI * 50) + '%';
        pin.el.style.removeProperty('opacity');
      }
      lines.forEach(line => line.removeAttribute('d'));
      flight.style.opacity = '0';
    },
    update(elapsed: number, motion: boolean, width: number, rotation: number): [number, number] {
      const ease = motion ? 1 - Math.exp(-elapsed * 6) : 1;
      yaw += angle(targetYaw - yaw) * ease;
      tilt += (targetTilt - tilt) * ease;
      const longitude = yaw + rotation;
      const radius = width * .46;
      pins.forEach(({el, lon, lat}) => {
        const p = position(lon, lat, longitude, tilt);
        const x = width / 2 + p.x * radius;
        const y = width / 2 + p.y * radius;
        el.style.left = x.toFixed(1) + 'px';
        el.style.top = y.toFixed(1) + 'px';
        el.style.opacity = String(Math.min(1, Math.max(0, p.z * 6)));
      });
      travel = motion ? Math.min(1, travel + elapsed / 1.08) : 1;
      flight.style.opacity = '0';
      paths.forEach((path, i) => {
        const current = i === previousCity && travel < 1;
        let d = '';
        let drawing = false;
        for (const {lon, lat, height} of path) {
          const p = position(lon, lat, longitude, tilt);
          if (p.z < 0 && (1 - p.z * p.z) * height * height < 1) {
            drawing = false;
            continue;
          }
          const x = width / 2 + p.x * radius * height;
          const y = width / 2 + p.y * radius * height;
          d += (drawing ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
          drawing = true;
        }
        lines[i].setAttribute('d', d);
        lines[i].classList.toggle('flying', current);
        if (current) {
          // The path starts at the destination. The light travels from the last city.
          const t = (1 - travel) * (path.length - 1);
          const a = path[Math.floor(t)], b = path[Math.ceil(t)];
          const f = t % 1;
          const p = position(a.lon + angle(b.lon - a.lon) * f, a.lat + (b.lat - a.lat) * f, longitude, tilt);
          const h = a.height + (b.height - a.height) * f;
          if (p.z >= 0 || (1 - p.z * p.z) * h * h >= 1) {
            flight.setAttribute('cx', String(width / 2 + p.x * radius * h));
            flight.setAttribute('cy', String(width / 2 + p.y * radius * h));
            flight.style.opacity = '1';
          }
        }
      });
      return [longitude, tilt];
    },
  };
}
