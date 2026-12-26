// A damped pendulum. Only the fore/aft twist and reflection are decorative.
export function lanyard(rig: HTMLElement, motion: () => boolean) {
  let angle = 0, speed = 0, last = 0, frame = 0;
  let drag: { id: number; x: number; angle: number } | undefined;

  function draw() {
    rig.style.setProperty('--turn', angle + 'rad');
    rig.style.setProperty('--twist', -angle * 1.55 + 'rad');
    rig.style.setProperty('--shine', 65 + angle * 88 + '%');
  }

  function tick(time: number) {
    frame = 0;
    const dt = Math.min((time - last) / 1000, .035);
    last = time;
    if (drag) return;
    speed -= (Math.sin(angle) * 62 + speed * 4.3) * dt;
    angle += speed * dt;
    if (motion() && rig.offsetWidth && Math.abs(angle) + Math.abs(speed) > .004) {
      frame = requestAnimationFrame(tick);
    } else angle = speed = 0;
    draw();
  }

  function swing(velocity = 1.8) {
    if (!motion()) { angle = speed = 0; draw(); return; }
    speed = velocity;
    last = performance.now();
    if (!frame) frame = requestAnimationFrame(tick);
  }

  rig.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary) return;
    drag = { id: event.pointerId, x: event.clientX, angle };
    speed = 0;
    last = event.timeStamp;
    rig.setPointerCapture(event.pointerId);
  });
  rig.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const before = angle;
    angle = drag.angle - (event.clientX - drag.x) / (rig.offsetHeight * .55);
    angle = Math.max(-.48, Math.min(.48, angle));
    speed = (angle - before) * 1000 / Math.max(10, event.timeStamp - last);
    last = event.timeStamp;
    draw();
  });
  rig.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== drag?.id) return;
    drag = undefined;
    swing(event.timeStamp - last > 90 ? 0 : Math.max(-1.4, Math.min(1.4, speed)));
  });
  return swing;
}
