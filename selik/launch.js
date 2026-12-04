'use strict';
const key = 'selik-projects-v1';
const names = ['aoe', 'der'];
const destination = value => {
  const input = typeof value === 'string' ? value.trim() : '';
  const match = /^https:\/\/chatgpt\.com\/g\/(g-p-[0-9a-f]{32})\/project\/?$/i.exec(input);
  return match ? 'https://chatgpt.com/g/' + match[1].toLowerCase() + '/project' : '';
};
const pick = value => Object.fromEntries(names.map(name => [name, destination(value?.[name])]));
let saved = pick({});
try { saved = pick(JSON.parse(localStorage.getItem(key))); } catch {}
const status = document.getElementById('status');
const save = () => {
  try { localStorage.setItem(key, JSON.stringify(saved)); return true; } catch { return false; }
};
if (location.hash.startsWith('#setup=')) {
  try {
    const setup = pick(JSON.parse(decodeURIComponent(location.hash.slice(7))));
    if (names.some(name => setup[name])) {
      names.forEach(name => { if (setup[name]) saved[name] = setup[name]; });
      status.textContent = save() ? 'Project shortcuts saved on this device.' : 'Shortcuts are ready for this visit only; browser storage is unavailable.';
    }
  } catch { status.textContent = 'The setup link was invalid. You can add shortcuts below.'; }
  history.replaceState(null, '', location.pathname + location.search);
}
const render = () => {
  for (const name of names) {
    const link = document.getElementById(name + '-link');
    const field = document.getElementById(name);
    link.hidden = !saved[name];
    if (saved[name]) link.href = saved[name]; else link.removeAttribute('href');
    field.value = saved[name];
  }
};
document.getElementById('settings').open = !names.some(name => saved[name]);
document.getElementById('projects').addEventListener('submit', event => {
  event.preventDefault();
  const values = Object.fromEntries(names.map(name => [name, document.getElementById(name).value.trim()]));
  const next = pick(values);
  if (names.some(name => values[name] && !next[name])) {
    status.textContent = 'Use the full ChatGPT Project link ending in /project.';
    return;
  }
  saved = next;
  status.textContent = save() ? 'Project shortcuts saved on this device.' : 'Shortcuts are ready for this visit only; browser storage is unavailable.';
  render();
});
render();
const button = document.getElementById('install');
let promptEvent;
addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  button.hidden = false;
});
button.addEventListener('click', async () => {
  if (!promptEvent) return;
  const pending = promptEvent;
  promptEvent = null;
  button.hidden = true;
  await pending.prompt();
});
