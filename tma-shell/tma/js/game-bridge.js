(function () {
  const isEmbedded = (function () {
    try {
      return window.self !== window.top;
    } catch (e) {
      return true;
    }
  })();

  function notifyParentReady() {
    if (!isEmbedded) return;
    try {
      window.parent.postMessage({ type: 'cnc-game-ready' }, window.location.origin);
    } catch (e) {}
  }

  function goBackToLobby() {
    if (isEmbedded) {
      try {
        window.parent.postMessage({ type: 'cnc-game-exit' }, window.location.origin);
      } catch (e) {}
      return;
    }
    try {
      const tg = window.Telegram && window.Telegram.WebApp;
      if (tg && tg.HapticFeedback && typeof tg.HapticFeedback.impactOccurred === 'function') {
        tg.HapticFeedback.impactOccurred('light');
      }
    } catch (e) {}
    window.location.replace('/#village');
  }

  function requestTgFullscreen(tg) {
    try {
      tg.expand();
      const supportsV8 = typeof tg.isVersionAtLeast === 'function' ? tg.isVersionAtLeast('8.0') : false;
      if (!tg.isFullscreen && supportsV8 && typeof tg.requestFullscreen === 'function') {
        tg.requestFullscreen();
      }
    } catch (e) {}
  }

  function initStandaloneTelegram() {
    if (isEmbedded) return;
    try {
      const tg = window.Telegram && window.Telegram.WebApp;
      if (!tg) return;
      tg.ready();
      requestTgFullscreen(tg);
      if (tg.BackButton && typeof tg.BackButton.show === 'function') {
        tg.BackButton.show();
        tg.BackButton.onClick(goBackToLobby);
      }
      if (typeof tg.isVersionAtLeast === 'function') {
        if (tg.isVersionAtLeast('7.7') && typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes();
        if (tg.isVersionAtLeast('6.2') && typeof tg.enableClosingConfirmation === 'function') tg.enableClosingConfirmation();
      }
      if (typeof tg.onEvent === 'function') {
        tg.onEvent('activated', () => requestTgFullscreen(tg));
      }
    } catch (e) {}
  }

  initStandaloneTelegram();
  if (document.readyState === 'complete') {
    setTimeout(notifyParentReady, 180);
  } else {
    window.addEventListener('load', () => setTimeout(notifyParentReady, 180), { once: true });
  }
})();
