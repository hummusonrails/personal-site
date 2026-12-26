import { expect } from '@playwright/test';

// Native focus restoration is synchronous. The close event runs later, by
// which time the visitor may already be using a different control.
export async function checkFocusAfterClose(page, trigger, dialog, next) {
  await page.evaluate(async ([trigger, dialog, next]) => {
    const modal = document.querySelector(dialog);
    document.querySelector(trigger).click();
    if (!modal.open) throw Error('Dialog did not open');
    const closed = new Promise(resolve => modal.addEventListener('close', resolve, { once: true }));
    modal.close();
    document.querySelector(next).focus({ preventScroll: true });
    await closed;
  }, [trigger, dialog, next]);
  await expect(page.locator(next)).toBeFocused();
}
