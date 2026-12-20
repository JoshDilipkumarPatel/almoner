import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('runs the no-login jury preview without calling the backend', () => {
  const path = join(process.cwd(), 'docs', 'index.html');
  const parsed = new DOMParser().parseFromString(readFileSync(path, 'utf8'), 'text/html');
  const script = parsed.querySelector('script')?.textContent;
  if (!script) throw new Error('Jury preview script not found');
  const ui = parsed.body;
  const $ = (id: string) => {
    const el = ui.querySelector<HTMLElement>(`#${id}`);
    if (!el) throw new Error(`Missing preview control ${id}`);
    return el;
  };
  const neverNetwork = () => {
    throw new Error('Preview attempted a network request');
  };
  new Function('document', 'fetch', 'XMLHttpRequest', script)(parsed, neverNetwork, neverNetwork);
  expect($('available').textContent).toBe('$1.00');
  expect($('settle')).toHaveProperty('disabled', true);
  $('quote').click();
  expect($('available').textContent).toBe('$1.00');
  $('reserve').click();
  expect($('held').textContent).toBe('$0.09');
  expect($('available').textContent).toBe('$0.91');
  $('settle').click();
  expect($('held').textContent).toBe('$0.00');
  expect($('available').textContent).toBe('$0.96');
  $('retry').click();
  expect($('spent').textContent).toBe('$0.04');
  expect($('events').textContent).toContain('No second charge');
  $('reset').click();
  expect($('available').textContent).toBe('$1.00');
});
