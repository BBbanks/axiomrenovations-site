'use strict';
const installed = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches;
if (new URLSearchParams(location.search).has('launch') || installed()) {
  location.replace('https://chatgpt.com/dots');
}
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
