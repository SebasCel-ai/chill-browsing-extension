// Los atajos de teclado actúan sobre la página que estás viendo.
chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab) chrome.tabs.sendMessage(tab.id, { type: command }, { frameId: 0 }).catch(() => {});
});

// Trae las hojas de estilo de otros dominios para el modo oscuro.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type !== 'css' || !/^https?:/.test(msg.href)) return;
  fetch(msg.href, { cache: 'force-cache', credentials: 'omit' })
    .then(async (r) => reply(r.ok && /css/.test(r.headers.get('content-type')) ? await r.text() : ''))
    .catch(() => reply(''));
  return true;
});
