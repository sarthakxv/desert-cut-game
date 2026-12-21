const $ = id => document.getElementById(id);

export function setupSettings(audio) {
  for (const [channel, level] of Object.entries(audio.levels)) {
    const range = $(channel);
    range.value = level;
    range.nextElementSibling.value = level + '%';
    range.oninput = () => {
      audio.setLevel(channel, range.valueAsNumber);
      range.nextElementSibling.value = range.value + '%';
    };
  }
  function updateSound() {
    $('sound').textContent = audio.enabled ? 'SOUND ON' : 'SOUND OFF';
    $('sound').setAttribute('aria-pressed', String(!audio.enabled));
    $('sound').setAttribute('aria-label', audio.enabled ? 'Mute sound' : 'Unmute sound');
    $('mute').textContent = audio.enabled ? 'MUTE AUDIO' : 'UNMUTE AUDIO';
  }
  $('mute').onclick = $('sound').onclick = () => { audio.toggle(); updateSound(); };
  updateSound();

  function updateDisplay() {
    const full = !!document.fullscreenElement;
    const label = full ? 'Exit fullscreen' : 'Enter fullscreen';
    $('fullscreen').title = label + ' (F)';
    $('fullscreen').setAttribute('aria-label', label);
    $('display').textContent = full ? 'EXIT FULLSCREEN' : 'FULLSCREEN';
    $('fullscreen').hidden = $('display').hidden = !document.fullscreenEnabled;
  }
  let timer;
  async function fullscreen() {
    if (!document.fullscreenEnabled) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      const message = $('display-error');
      ($('pause-menu').open ? $('pause-menu') : $('game')).append(message);
      message.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => message.hidden = true, 2500);
    }
  }
  $('fullscreen').onclick = $('display').onclick = fullscreen;
  document.addEventListener('fullscreenchange', updateDisplay);
  updateDisplay();
  addEventListener('keydown', e => {
    if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.code === 'KeyF') fullscreen();
    if (e.code === 'KeyM') $('mute').click();
  });
}
