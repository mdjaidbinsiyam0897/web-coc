(function () {
  function goBackToLobby() {
    try {
      const tg = window.Telegram && window.Telegram.WebApp;
      if (tg && tg.HapticFeedback && typeof tg.HapticFeedback.impactOccurred === 'function') {
        tg.HapticFeedback.impactOccurred('light');
      }
    } catch (e) {}
    window.location.href = '/#village';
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

  function initTelegramBridge() {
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

  function mountRightBackButton() {
    if (document.getElementById('cncGameBackFab')) return;
    const isLite = new URLSearchParams(window.location.search).get('gfx') === 'lite';
    const style = document.createElement('style');
    style.textContent = `
      #cncGameBackFab {
        position: fixed;
        right: 12px;
        top: calc(max(12px, env(safe-area-inset-top, 0px), var(--tg-safe-area-inset-top, 0px)) + var(--tg-content-safe-area-inset-top, 46px) + 12px);
        z-index: 2147483000;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 38px;
        padding: 0 13px 0 10px;
        border-radius: 9999px;
        border: 1px solid rgba(255, 226, 130, 0.45);
        background: ${isLite ? '#131c2e' : 'linear-gradient(180deg, rgba(24, 36, 58, 0.88) 0%, rgba(11, 17, 30, 0.94) 100%)'};
        ${isLite ? '' : 'backdrop-filter: blur(18px) saturate(160%); -webkit-backdrop-filter: blur(18px) saturate(160%);'}
        color: #ffe066;
        font-family: Inter, system-ui, -apple-system, sans-serif;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.01em;
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.22);
        cursor: pointer;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        touch-action: manipulation;
        transition: transform 0.14s ease, opacity 0.14s ease;
      }
      #cncGameBackFab:active {
        transform: scale(0.93);
      }
    `;
    document.head.appendChild(style);

    const btn = document.createElement('button');
    btn.id = 'cncGameBackFab';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Back to Lobby');
    btn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg><span>Back</span>';
    btn.addEventListener('click', goBackToLobby);
    document.body.appendChild(btn);
  }

  initTelegramBridge();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountRightBackButton);
  } else {
    mountRightBackButton();
  }
})();
