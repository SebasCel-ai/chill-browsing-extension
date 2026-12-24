const $ = (id) => document.getElementById(id);
let tabId = null;

// Pregunta a la página su estado. Falla en páginas internas del navegador.
const ask = (type) => chrome.tabs.sendMessage(tabId, { type }, { frameId: 0 }).catch(() => null);

async function render() {
  const { dark } = await chrome.storage.local.get({ dark: true });
  const page = await ask('state');
  $('dark').checked = dark;
  $('site').hidden = !page;
  $('none').hidden = !!page;
  if (!page) return;
  $('host').textContent = page.host;
  $('siteDark').checked = page.dark;
  $('already').hidden = !page.alreadyDark;
  $('siteMinimal').checked = page.minimal;
  $('siteMinimal').disabled = !page.hasRules;
}

$('dark').onchange = (e) => chrome.storage.local.set({ dark: e.target.checked });
$('siteDark').onchange = () => ask('toggle-dark');
$('siteMinimal').onchange = () => ask('toggle-minimal');
chrome.storage.onChanged.addListener(render);

chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
  tabId = tab?.id;
  render();
});
