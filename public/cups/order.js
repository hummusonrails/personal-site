// Order form: show the fields for the chosen cup, keep the preview and totals current, and carry the visit's source.
(() => {
  const form = document.querySelector("form.order");
  if (!form) return;
  const ss = window.sessionStorage;
  const shekel = (n) => "₪" + n.toLocaleString("en-US");
  const pct = +form.dataset.depositPercent;
  const val = (name) => form.querySelector(`[name="${name}"]:checked`)?.value;

  for (const k of ["utm_source", "utm_medium", "utm_campaign"]) form.elements[k].value = ss.getItem("ns_" + k) || "";
  form.elements.first_referrer.value = ss.getItem("ns_ref") || "";

  // Custom starts on white letters, so choosing it shows a change, until the buyer picks a color themselves.
  let colorPicked = form.dataset.option === "custom";
  form.querySelectorAll('[name="color"]').forEach((r) => r.addEventListener("change", () => { colorPicked = true; }));
  const cup = form.querySelector("[data-cup]"), cupName = form.querySelector("[data-cup-name]");
  for (const id of ["white", "gold"]) new Image().src = cup.dataset[id];

  function update() {
    form.dataset.option = val("option");
    const custom = form.dataset.option === "custom";
    if (custom && !colorPicked && val("color") === "galaxy") form.querySelector('[name="color"][value="white"]').checked = true;
    const other = form.querySelector('[name="pasuk_id"][value="other"]');
    if (!custom && other.checked) form.querySelector('[name="pasuk_id"][data-he]').checked = true;
    other.disabled = !custom;
    form.elements.pasuk_other.disabled = !custom;
    const price = +form.querySelector('[name="option"]:checked').dataset.price;
    const deposit = Math.round((price * pct) / 100);
    form.querySelectorAll("[data-total]").forEach((e) => (e.textContent = shekel(price)));
    form.querySelectorAll("[data-deposit]").forEach((e) => (e.textContent = shekel(deposit)));
    form.querySelectorAll("[data-balance]").forEach((e) => (e.textContent = shekel(price - deposit)));
    const p = form.querySelector('[name="pasuk_id"]:checked');
    const pasuk = p?.value === "other" ? form.elements.pasuk_other.value.trim() : p?.dataset.he || "";
    form.querySelector("[data-p-pasuk]").textContent = pasuk || "…";
    form.querySelector("[data-p-line]").textContent = custom ? form.elements.custom_line.value.trim() : "";
    const color = custom ? form.querySelector('[name="color"]:checked') : null;
    const preview = form.querySelector("[data-preview]");
    preview.dataset.color = color?.value || "galaxy";
    preview.style.setProperty("--letter", color?.dataset.hex || "#2a2a2e");
    const shown = color?.value || "galaxy";
    if (cup.dataset.shown !== shown) {
      cup.dataset.shown = shown;
      cup.src = cup.dataset[shown];
      cup.style.animation = "none"; void cup.offsetWidth; cup.style.animation = "";
      const name = form.querySelector(`[name="color"][value="${shown}"]`).parentElement.textContent.trim();
      cup.alt = `Cup with ${name.toLowerCase()} letters`;
      cupName.textContent = `${name} letters`;
    }
  }
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  form.elements.pasuk_other.addEventListener("focus", () => {
    form.querySelector('[name="pasuk_id"][value="other"]').checked = true; update();
  });
  update();

  let started = false;
  form.addEventListener("input", () => { if (!started && window.nsTrack) { started = true; window.nsTrack("form_started"); } });
  window.addEventListener("load", () => window.nsTrack && window.nsTrack("order_form"));
  form.addEventListener("submit", () => {
    const b = form.querySelector("[data-submit]");
    setTimeout(() => { b.disabled = true; b.textContent = "Sending…"; }, 0);
  });
})();
