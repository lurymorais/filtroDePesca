document.addEventListener('DOMContentLoaded', () => {
  const PIX_KEY = 'm.luryhortencio@gmail.com';

  const input = document.getElementById('username');
  const saveBtn = document.getElementById('saveBtn');
  const toggleFilter = document.getElementById('toggleFilter');
  const toggleText = document.getElementById('toggleText');
  const status = document.getElementById('status');
  const storeLink = document.getElementById('storeLink');

  const filteredCountEl = document.getElementById('filteredCount');
  const trialBanner = document.getElementById('trialBanner');

  const alertModal = document.getElementById('alertModal');
  const alertTitle = document.getElementById('alertTitle');
  const alertMessage = document.getElementById('alertMessage');
  const alertOkBtn = document.getElementById('alertOkBtn');

  const howModal = document.getElementById('howModal');
  const donateModal = document.getElementById('donateModal');
  const pixKeyInput = document.getElementById('pixKeyInput');
  const copyPixBtn = document.getElementById('copyPixBtn');

  pixKeyInput.value = PIX_KEY;

  function updateToggleLabel(enabled) {
    toggleText.textContent = enabled ? 'Ativo' : 'Pausado';
    toggleText.className = enabled ? 'switch-label' : 'switch-label off';
  }

  chrome.storage.local.get(['twitchUsername', 'filterEnabled', 'filteredCount', 'installDate'], (result) => {
    if (result.twitchUsername) input.value = result.twitchUsername;

    const isEnabled = result.filterEnabled !== undefined ? result.filterEnabled : true;
    toggleFilter.checked = isEnabled;
    updateToggleLabel(isEnabled);

    filteredCountEl.textContent = (result.filteredCount || 0).toLocaleString('pt-BR');

    let installDate = result.installDate;
    if (!installDate) {
      installDate = Date.now();
      chrome.storage.local.set({ installDate });
    }
    const daysUsed = (Date.now() - installDate) / (1000 * 60 * 60 * 24);
    if (daysUsed >= 30) {
      trialBanner.classList.add('show');
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.filteredCount) {
      filteredCountEl.textContent = (changes.filteredCount.newValue || 0).toLocaleString('pt-BR');
    }
  });

  toggleFilter.addEventListener('change', () => {
    const isEnabled = toggleFilter.checked;
    updateToggleLabel(isEnabled);
    chrome.storage.local.set({ filterEnabled: isEnabled }, () => {
      alertTitle.textContent = isEnabled ? 'Filtro ativado' : 'Filtro pausado';
      alertMessage.textContent = 'Talvez seja necessário recarregar a página da Twitch para que a alteração tenha efeito.';
      alertModal.classList.add('show');
      alertOkBtn.focus();
    });
  });

  alertOkBtn.addEventListener('click', () => alertModal.classList.remove('show'));

  saveBtn.addEventListener('click', () => {
    const cleanNick = input.value.replace('@', '').trim();
    chrome.storage.local.set({ twitchUsername: cleanNick }, () => {
      status.textContent = 'Nick salvo!';
      setTimeout(() => { status.textContent = ''; }, 2000);
    });
  });

  document.getElementById('howItWorksBtn').addEventListener('click', () => {
    howModal.classList.add('show');
  });
  document.getElementById('closeHowBtn').addEventListener('click', () => {
    howModal.classList.remove('show');
  });

  document.getElementById('donateBtn').addEventListener('click', () => {
    donateModal.classList.add('show');
  });
  document.getElementById('bannerDonateBtn').addEventListener('click', () => {
    donateModal.classList.add('show');
  });
  document.getElementById('closeDonateBtn').addEventListener('click', () => {
    donateModal.classList.remove('show');
  });

  copyPixBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(PIX_KEY).then(() => {
      copyPixBtn.textContent = 'Copiado!';
      setTimeout(() => { copyPixBtn.textContent = 'Copiar chave'; }, 2000);
    });
  });

  storeLink.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.tabs.create({ 
      url: 'https://chromewebstore.google.com/detail/pfjekdkdmhpkfidkmipllkeamgnelcca?utm_source=item-share-cb' 
    });
  });
});
