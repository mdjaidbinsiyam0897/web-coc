const Prefs = {
  load() {
    try {
      const raw = localStorage.getItem('cnc_prefs_v2');
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { sound: true, haptics: true, mode: 'pro' };
  },
  save(p) {
    try { localStorage.setItem('cnc_prefs_v2', JSON.stringify(p)); } catch (e) {}
  }
};

const userPrefs = Prefs.load();

const GameSFX = {
  ctx: null,
  noiseBuf: null,
  enabled: userPrefs.sound !== false,
  hapticsEnabled: userPrefs.haptics !== false,
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    if (this.ctx && !this.noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 0.03);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      this.noiseBuf = buf;
    }
  },
  haptic(kind = 'light') {
    if (!this.hapticsEnabled) return;
    try {
      const tg = window.Telegram && window.Telegram.WebApp;
      const impactStyle = kind === 'medium' ? 'heavy' : (kind === 'selection' ? 'light' : 'medium');
      if (tg && tg.HapticFeedback) {
        if ((kind === 'success' || kind === 'error' || kind === 'warning') && typeof tg.HapticFeedback.notificationOccurred === 'function') {
          tg.HapticFeedback.notificationOccurred(kind);
        } else if (kind === 'selection' && typeof tg.HapticFeedback.selectionChanged === 'function') {
          tg.HapticFeedback.selectionChanged();
        } else if (typeof tg.HapticFeedback.impactOccurred === 'function') {
          tg.HapticFeedback.impactOccurred(impactStyle);
        }
      }
      if (window.Telegram && window.Telegram.WebView && typeof window.Telegram.WebView.postEvent === 'function') {
        const params = (kind === 'success' || kind === 'error' || kind === 'warning')
          ? { type: 'notification', notification_type: kind }
          : (kind === 'selection' ? { type: 'selection_change' } : { type: 'impact', impact_style: impactStyle });
        window.Telegram.WebView.postEvent('web_app_trigger_haptic_feedback', false, params);
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(kind === 'error' ? [18, 28, 18] : (kind === 'success' || kind === 'medium' ? 18 : 11));
      }
    } catch (e) {}
  },
  glide(fStart, fEnd, dur, type = 'sine', vol = 0.055, delay = 0) {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(fStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.015);
    } catch (e) {}
  },
  tickNoise(vol = 0.022) {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900, now);
      filter.Q.setValueAtTime(1.4, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    } catch (e) {}
  },
  tap() {
    this.haptic('light');
    this.tickNoise(0.02);
    this.glide(560, 290, 0.036, 'sine', 0.052, 0);
  },
  tab() {
    this.haptic('selection');
    this.glide(420, 640, 0.045, 'sine', 0.045, 0);
  },
  toggle(isOn) {
    this.haptic('light');
    if (isOn) this.glide(460, 740, 0.048, 'sine', 0.05, 0);
    else this.glide(560, 340, 0.048, 'sine', 0.045, 0);
  },
  claim() {
    this.haptic('success');
    this.glide(784, 792, 0.11, 'sine', 0.055, 0);
    this.glide(1046.5, 1054, 0.13, 'sine', 0.06, 0.055);
    this.glide(1318.5, 1326, 0.2, 'sine', 0.065, 0.11);
  },
  play() {
    this.haptic('medium');
    this.glide(330, 334, 0.16, 'triangle', 0.045, 0);
    this.glide(495, 500, 0.18, 'sine', 0.055, 0.045);
    this.glide(660, 668, 0.24, 'sine', 0.06, 0.095);
  },
  modal() {
    this.haptic('light');
    this.glide(310, 490, 0.055, 'sine', 0.04, 0);
  },
  error() {
    this.haptic('error');
    this.glide(230, 175, 0.085, 'sine', 0.06, 0);
    this.glide(185, 140, 0.11, 'sine', 0.055, 0.085);
  }
};

function applyGraphicsMode(mode) {
  const next = mode === 'lite' ? 'lite' : 'pro';
  userPrefs.mode = next;
  document.body.classList.toggle('mode-lite', next === 'lite');
  document.body.classList.toggle('mode-pro', next === 'pro');
  Prefs.save(userPrefs);
}
applyGraphicsMode(userPrefs.mode || 'pro');

function spawnFloatReward(text, targetEl) {
  if (userPrefs.mode === 'lite') return;
  try {
    const el = document.createElement('div');
    el.className = 'float-reward';
    el.textContent = text;
    let x = window.innerWidth / 2;
    let y = window.innerHeight * 0.42;
    if (targetEl && targetEl.getBoundingClientRect) {
      const r = targetEl.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top + 4;
    }
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 780);
  } catch (e) {}
}


const ApiClient = {
  sessionToken: '',
  csrfToken: '',
  ready: false,
  config: {
    app_name: 'Clans Of Battle',
    bot_username: 'CrownAndClansBot',
    cp_per_gram: 10,
    min_withdraw_gram: 100,
    withdraw_fee_gram: 5,
    withdraw_enabled: true
  },
  makeNonce() {
    const arr = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  },
  formatLocalTime(utcInput) {
    if (!utcInput) return 'Just now';
    try {
      const normalized = String(utcInput).includes('T') ? String(utcInput) : String(utcInput).replace(' ', 'T') + 'Z';
      const d = new Date(normalized);
      if (Number.isNaN(d.getTime())) return String(utcInput);
      return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
    } catch (e) {
      return String(utcInput);
    }
  },
  async verifyTelegram() {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (!tg || !tg.initData) return false;
    try {
      const res = await fetch('/api/v1/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ initData: tg.initData })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) return false;
      this.sessionToken = data.session_token || '';
      this.csrfToken = data.csrf_token || '';
      this.ready = Boolean(this.sessionToken && this.csrfToken);
      if (data.config) Object.assign(this.config, data.config);
      if (data.user) {
        state.cp = Number(data.user.points ?? state.cp);
        state.gram = Number(data.user.balance ?? state.gram);
        if (data.user.wallet_address) {
          state.walletConnected = true;
          state.walletAddress = data.user.wallet_address;
        }
        if (data.user.refer_id) {
          state.referId = data.user.refer_id;
          state.referralLink = 'https://t.me/' + this.config.bot_username + '?start=ref_' + data.user.refer_id;
        }
        if (typeof data.user.referred_count === 'number') state.invitedCount = data.user.referred_count;
        if (data.user.village_save && !localStorage.getItem('crown-clan-save-v1')) {
          try { localStorage.setItem('crown-clan-save-v1', JSON.stringify(data.user.village_save)); } catch (e) {}
        }
      }
      if (Array.isArray(data.transactions) && data.transactions.length > 0) {
        state.ledger = data.transactions.map((t) => ({
          id: 'tx_' + t.id,
          icon: t.asset === 'CP' ? 'tma/images/icons/cp-coin.png' : 'tma/images/icons/gram-coin.png',
          title: String(t.type || 'Activity').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          sub: (t.status || 'completed') + ' · ' + this.formatLocalTime(t.created_at),
          amt: (t.type === 'withdraw' ? '-' : '+') + Number(t.amount).toFixed(t.asset === 'CP' ? 0 : 2) + ' ' + t.asset,
          tone: t.type === 'withdraw' ? 'amber' : 'emerald'
        }));
      }
      renderAll();
      return true;
    } catch (e) {
      return false;
    }
  },
  async post(path, payload = {}) {
    if (!this.ready) {
      const ok = await this.verifyTelegram();
      if (!ok) return null;
    }
    try {
      const res = await fetch('/api/v1' + path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-Token': this.sessionToken,
          'X-CSRF-Token': this.csrfToken,
          'X-Request-Nonce': this.makeNonce(),
          'X-Request-Timestamp': String(Math.floor(Date.now() / 1000))
        },
        body: JSON.stringify(payload)
      });
      return await res.json().catch(() => null);
    } catch (e) {
      return null;
    }
  },
  syncVillageToServer() {
    if (!this.ready) return;
    try {
      const raw = localStorage.getItem('crown-clan-save-v1');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      this.post('/village/sync', { village_save: parsed }).catch(() => {});
    } catch (e) {}
  }
};

const REFERRAL_LINK = 'https://t.me/CrownAndClansBot?start=ref_siyam';

const FLAG_SVGS = {
  en: '<svg class="lang-flag" viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#012169"/><path d="M0 0L60 40M60 0L0 40" stroke="#fff" stroke-width="7"/><path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" stroke-width="3.5"/><path d="M30 0V40M0 20H60" stroke="#fff" stroke-width="11"/><path d="M30 0V40M0 20H60" stroke="#C8102E" stroke-width="6.5"/></svg>',
  zh: '<svg class="lang-flag" viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#DE2910"/><polygon fill="#FFDE00" points="12,6 13.8,11.5 19.5,11.5 14.9,14.8 16.6,20.2 12,16.9 7.4,20.2 9.1,14.8 4.5,11.5 10.2,11.5"/><circle cx="23" cy="7" r="1.6" fill="#FFDE00"/><circle cx="26" cy="11.5" r="1.6" fill="#FFDE00"/><circle cx="26" cy="17.5" r="1.6" fill="#FFDE00"/><circle cx="23" cy="22" r="1.6" fill="#FFDE00"/></svg>',
  ru: '<svg class="lang-flag" viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="13.4" fill="#FFFFFF"/><rect y="13.3" width="60" height="13.4" fill="#0039A6"/><rect y="26.6" width="60" height="13.4" fill="#D52B1E"/></svg>',
  ar: '<svg class="lang-flag" viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#006C35"/><rect x="14" y="13" width="32" height="5" rx="2" fill="#FFFFFF"/><rect x="18" y="21" width="24" height="2.4" rx="1.2" fill="#FFFFFF"/><rect x="16" y="26.5" width="28" height="2.2" rx="1.1" fill="#FFFFFF"/></svg>',
  fr: '<svg class="lang-flag" viewBox="0 0 60 40" aria-hidden="true"><rect width="20" height="40" fill="#002395"/><rect x="20" width="20" height="40" fill="#FFFFFF"/><rect x="40" width="20" height="40" fill="#ED2939"/></svg>',
  hi: '<svg class="lang-flag" viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="13.4" fill="#FF9933"/><rect y="13.3" width="60" height="13.4" fill="#FFFFFF"/><rect y="26.6" width="60" height="13.4" fill="#138808"/><circle cx="30" cy="20" r="4.5" fill="none" stroke="#000080" stroke-width="1.3"/><circle cx="30" cy="20" r="1.2" fill="#000080"/></svg>'
};

const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', active: true },
  { code: 'zh', name: 'Chinese', native: '中文', active: false },
  { code: 'ru', name: 'Russian', native: 'Русский', active: false },
  { code: 'ar', name: 'Arabic', native: 'العربية', active: false },
  { code: 'fr', name: 'French', native: 'Français', active: false },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', active: false }
];

const state = {
  tab: 'village',
  overlay: null,
  qFilter: 'village',
  cFilter: 'leaderboard',
  cp: 1250,
  gram: 4850.00,
  thLevel: 2,
  thProgress: 60,
  walletConnected: false,
  walletConnecting: false,
  walletAddress: '',
  streakDay: 3,
  streakClaimedToday: false,
  clanCp: 65800,
  quests: [
    { id: 'q_raid', cat: 'village', home: true, icon: 'tma/images/icons/medal.png', title: 'Win 1 Practice Raid', reward: 200, unit: 'CP', progress: 1, target: 1, status: 'claim' },
    { id: 'q_th3', cat: 'village', home: false, icon: 'tma/images/icons/castle.png', title: 'Upgrade to Town Hall 3', reward: 500, unit: 'CP', progress: 2, target: 3, status: 'progress' },
    { id: 'q_troops', cat: 'village', home: false, icon: 'tma/images/icons/swords.png', title: 'Train 30 Troops', reward: 150, unit: 'CP', progress: 22, target: 30, status: 'go' },
    { id: 'q_wallet', cat: 'social', home: true, icon: 'tma/images/icons/gram-coin.png', title: 'Connect GRAM Wallet', reward: 350, unit: 'CP', progress: 0, target: 1, status: 'go' },
    { id: 'q_daily', cat: 'social', home: true, icon: 'tma/images/icons/daily.png', title: 'Daily Check-in Streak', reward: 100, unit: 'CP', progress: 1, target: 1, status: 'claim' },
    { id: 'q_invite', cat: 'social', home: true, icon: 'tma/images/clans/clan-01.png', title: 'Invite 1 Friend', reward: 50, unit: 'GRAM', progress: 0, target: 1, status: 'go' }
  ],
  unlocks: [
    { id: 'u_builder', icon: 'tma/images/icons/castle.png', title: '3rd Builder Boost (7d)', desc: '2x faster village upgrades', cost: 250, cur: 'GRAM', label: '250 GRAM', owned: false },
    { id: 'u_shield', icon: 'tma/images/icons/swords.png', title: 'Golden Village Shield', desc: '+25% Raid Clans Points', cost: 400, cur: 'GRAM', label: '400 GRAM', owned: false },
    { id: 'u_royal', icon: 'tma/images/icons/medal.png', title: 'Royal Chief Pass', desc: 'VIP badge & exclusive quests', cost: 800, cur: 'CP', label: '800 CP', owned: false }
  ],
  ledger: [
    { id: 'tx1', icon: 'tma/images/icons/gram-coin.png', title: 'GRAM Deposit', sub: 'Memo #CC-8841 · Confirmed', amt: '+1,200 GRAM', tone: 'emerald' },
    { id: 'tx2', icon: 'tma/images/icons/cp-coin.png', title: 'Practice Raid Reward', sub: 'Synced · Today', amt: '+200 CP', tone: 'amber' },
    { id: 'tx3', icon: 'tma/images/icons/withdraw.png', title: 'GRAM Withdrawal', sub: 'Completed · Yesterday', amt: '-500 GRAM', tone: 'rose' }
  ],
  clans: [
    { rank: 1, name: 'Valhalla Kings', logo: 'tma/images/clans/clan-02.png', members: '50/50 · Global', cp: 148400 },
    { rank: 2, name: 'Emerald Dragons', logo: 'tma/images/clans/clan-03.png', members: '49/50 · Global', cp: 139200 },
    { rank: 3, name: 'Solar Phoenix', logo: 'tma/images/clans/clan-04.png', members: '48/50 · Global', cp: 131850 },
    { rank: 4, name: 'Thunder Titans', logo: 'tma/images/clans/clan-05.png', members: '50/50 · Global', cp: 124600 },
    { rank: 5, name: 'Shadow Blades', logo: 'tma/images/clans/clan-06.png', members: '47/50 · Global', cp: 118900 },
    { rank: 6, name: 'Golden Lions', logo: 'tma/images/clans/clan-07.png', members: '49/50 · Global', cp: 112400 },
    { rank: 7, name: 'Venom Cobras', logo: 'tma/images/clans/clan-08.png', members: '46/50 · Global', cp: 105300 },
    { rank: 8, name: 'Iron Vikings', logo: 'tma/images/clans/clan-09.png', members: '48/50 · Global', cp: 98750 },
    { rank: 9, name: 'Crimson Axes', logo: 'tma/images/clans/clan-10.png', members: '45/50 · Global', cp: 92400 },
    { rank: 10, name: 'Mystic Owls', logo: 'tma/images/clans/clan-11.png', members: '44/50 · Global', cp: 86900 },
    { rank: 11, name: 'Golem Crushers', logo: 'tma/images/clans/clan-12.png', members: '46/50 · Global', cp: 81200 },
    { rank: 12, name: 'Arcane Shards', logo: 'tma/images/clans/clan-13.png', members: '43/50 · Global', cp: 75400 },
    { rank: 13, name: 'Skyward Guard', logo: 'tma/images/clans/clan-14.png', members: '44/50 · Global', cp: 70900 },
    { rank: 14, name: 'Royal Citadel', logo: 'tma/images/clans/clan-01.png', members: '42/50 · Global', cp: 65800, isYou: true },
    { rank: 15, name: 'Blood Ravens', logo: 'tma/images/clans/clan-15.png', members: '41/50 · Global', cp: 61400 },
    { rank: 16, name: 'Jade Samurai', logo: 'tma/images/clans/clan-16.png', members: '40/50 · Global', cp: 57900 }
  ],
  squad: [
    { name: 'Chief Siyam (You)', role: 'Leader · TH 2', logo: 'tma/images/clans/clan-01.png', cp: 1250 },
    { name: 'Arif_Warrior', role: 'Co-Leader · TH 6', logo: 'tma/images/clans/clan-05.png', cp: 3420 },
    { name: 'NovaKnight', role: 'Elder · TH 5', logo: 'tma/images/clans/clan-07.png', cp: 2890 },
    { name: 'GramArcher', role: 'Member · TH 4', logo: 'tma/images/clans/clan-11.png', cp: 1940 },
    { name: 'BlazeSamurai', role: 'Member · TH 4', logo: 'tma/images/clans/clan-16.png', cp: 1680 }
  ]
};

const $ = (id) => document.getElementById(id);

let toastTimer = null;
function showToast(msg, tone = 'success') {
  const wrap = $('toastWrap');
  const pill = $('toastPill');
  const icon = $('toastIcon');
  const text = $('toastText');
  const t = tone === 'error' ? 'error' : (tone === 'info' ? 'info' : 'success');
  pill.className = 'toast-pill tone-' + t;
  if (t === 'error') {
    icon.innerHTML = '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  } else if (t === 'info') {
    icon.innerHTML = '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
  } else {
    icon.innerHTML = '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  }
  text.textContent = msg;
  wrap.classList.remove('is-visible');
  void wrap.offsetWidth;
  wrap.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    wrap.classList.remove('is-visible');
  }, 2100);
}

function openModal(html, tall = false, inPlace = false) {
  if (!inPlace) GameSFX.modal();
  const card = $('modalCard');
  card.className = (tall ? 'sheet-card sheet-tall no-scrollbar' : 'sheet-card no-scrollbar') + (inPlace ? ' no-anim' : '');
  card.innerHTML = '<div class="w-10 h-1 rounded-full bg-slate-600/80 mx-auto mb-3 shrink-0"></div>' + html;
  $('modalOverlay').classList.remove('hidden');
  if ($('settingsOpenBtn')) $('settingsOpenBtn').classList.toggle('is-open', state.overlay === 'settings');
}

let gameCacheWarmed = false;
let gameExitApproved = false;

function setTelegramHeaderTheme(headerHex, bgHex) {
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (!tg || typeof tg.isVersionAtLeast !== 'function' || !tg.isVersionAtLeast('6.1')) return;
    if (typeof tg.setHeaderColor === 'function') tg.setHeaderColor(headerHex);
    if (typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor(bgHex);
  } catch (e) {}
}

function warmGameCache() {
  if (gameCacheWarmed) return;
  gameCacheWarmed = true;
  try {
    fetch('/game.html', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.text() : ''))
      .then((html) => {
        if (!html) return;
        const urls = new Set();
        const re = /(?:src|href)=["']([^"']+\.(?:js|css|mjs)(?:\?[^"']*)?)["']/gi;
        let m;
        while ((m = re.exec(html)) !== null) {
          const u = m[1];
          if (u && !u.startsWith('http') && !u.startsWith('//')) {
            urls.add(u.startsWith('/') ? u : '/' + u.replace(/^\.\//, ''));
          }
        }
        urls.forEach((u) => {
          fetch(u, { credentials: 'same-origin' }).catch(() => {});
        });
      })
      .catch(() => {});
  } catch (e) {}
}

function isGameExitModalOpen() {
  const m = $('gameExitModal');
  return Boolean(m && !m.classList.contains('hidden'));
}

function openGameExitModal() {
  const m = $('gameExitModal');
  if (!m) return;
  GameSFX.modal();
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (userPrefs.haptics && tg && tg.HapticFeedback && typeof tg.HapticFeedback.impactOccurred === 'function') {
      tg.HapticFeedback.impactOccurred('medium');
    }
  } catch (e) {}
  m.classList.remove('hidden');
}

function closeGameExitModal() {
  const m = $('gameExitModal');
  if (m) m.classList.add('hidden');
}

function confirmLeaveGame() {
  gameExitApproved = true;
  closeGameExitModal();
  closeActiveOverlay();
}

function openGameStage() {
  const stage = $('gameStage');
  const host = $('gameStageHost');
  if (!stage || !host) return;
  gameExitApproved = false;
  closeGameExitModal();
  $('modalOverlay').classList.add('hidden');
  if ($('settingsOpenBtn')) $('settingsOpenBtn').classList.remove('is-open');
  setTelegramHeaderTheme('#0e1627', '#0b111e');
  stage.classList.remove('hidden');
  stage.setAttribute('aria-hidden', 'false');
  const existing = $('gameStageFrame');
  if (!existing) {
    const iframe = document.createElement('iframe');
    iframe.id = 'gameStageFrame';
    iframe.className = 'game-stage-frame';
    iframe.setAttribute('allow', 'autoplay; fullscreen; accelerometer; gyroscope');
    iframe.setAttribute('allowfullscreen', 'true');
    const gfx = userPrefs.mode === 'lite' ? '&gfx=lite' : '';
    iframe.src = '/game.html?embed=1' + gfx;
    host.innerHTML = '';
    host.appendChild(iframe);
  }
}

function closeGameStage() {
  ApiClient.syncVillageToServer();
  gameExitApproved = false;
  closeGameExitModal();
  const stage = $('gameStage');
  const host = $('gameStageHost');
  if (stage) {
    stage.classList.add('hidden');
    stage.setAttribute('aria-hidden', 'true');
  }
  setTelegramHeaderTheme('#0e1627', '#0b111e');
  if (host) {
    const frame = $('gameStageFrame');
    if (frame) {
      try { frame.src = 'about:blank'; } catch (e) {}
    }
    host.innerHTML = '';
  }
}

window.addEventListener('message', (ev) => {
  if (!ev || !ev.data || typeof ev.data !== 'object') return;
  if (ev.origin && window.location && ev.origin !== window.location.origin) return;
  if (ev.data.type === 'cnc-game-exit') {
    if (state.overlay === 'play') openGameExitModal();
  }
});

function hideOverlaysUI() {
  $('modalOverlay').classList.add('hidden');
  if ($('settingsOpenBtn')) $('settingsOpenBtn').classList.remove('is-open');
  closeGameStage();
}

function copyStr(text, label) {
  GameSFX.tap();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(label + ' copied', 'info')).catch(() => fallbackCopy(text, label));
  } else {
    fallbackCopy(text, label);
  }
}

function fallbackCopy(text, label) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); showToast(label + ' copied', 'info'); } catch (e) {}
  document.body.removeChild(ta);
}

function shortAddr(addr) {
  if (!addr) return 'Not Connected';
  return addr.slice(0, 6) + '...' + addr.slice(-6);
}

const TAB_ORDER = ['village', 'quests', 'wallet', 'clans'];
const OVERLAY_ROUTES = ['deposit', 'swap', 'withdraw', 'settings', 'play'];

function syncTelegramBackButton() {
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (!tg || !tg.BackButton) return;
    if (state.overlay || state.tab !== 'village') tg.BackButton.show();
    else tg.BackButton.hide();
  } catch (e) {}
}

function applyTabUI(nextTab, playSound = false) {
  if (!TAB_ORDER.includes(nextTab)) nextTab = 'village';
  if (playSound && state.tab !== nextTab) GameSFX.tab();
  state.tab = nextTab;
  const idx = Math.max(0, TAB_ORDER.indexOf(nextTab));
  const slider = $('dockSlider');
  if (slider) {
    slider.style.transform = 'translate3d(' + (idx * 100) + '%, 0, 0)';
    slider.classList.toggle('is-purple', nextTab === 'wallet');
  }
  for (let i = 0; i < TAB_ORDER.length; i++) {
    const t = TAB_ORDER[i];
    const sec = $('page-' + t);
    if (sec) sec.classList.toggle('hidden', t !== nextTab);
  }
  document.querySelectorAll('.dock-btn').forEach((b) => {
    const active = b.dataset.tab === nextTab;
    b.classList.toggle('is-active-gold', active && nextTab !== 'wallet');
    b.classList.toggle('is-active-purple', active && nextTab === 'wallet');
  });
  $('mainScroll').scrollTop = 0;
}

function navigateToTab(nextTab, push = true) {
  if (!TAB_ORDER.includes(nextTab)) nextTab = 'village';
  const changed = state.tab !== nextTab || state.overlay !== null;
  state.overlay = null;
  hideOverlaysUI();
  applyTabUI(nextTab, changed);
  if (push) {
    try { history.pushState({ tab: nextTab, overlay: null }, '', '#' + nextTab); } catch (e) {}
  }
  syncTelegramBackButton();
}

function openOverlayRoute(kind, push = true) {
  state.overlay = kind;
  if (kind === 'deposit') renderDepositSheet();
  else if (kind === 'swap') renderSwapSheet();
  else if (kind === 'withdraw') renderWithdrawSheet();
  else if (kind === 'settings') renderSettingsSheet();
  else if (kind === 'play') openGameStage();
  if (push) {
    try { history.pushState({ tab: state.tab, overlay: kind }, '', '#' + kind); } catch (e) {}
  }
  syncTelegramBackButton();
}

function closeActiveOverlay() {
  if (!state.overlay) return;
  GameSFX.tap();
  if (window.history && window.history.length > 1 && window.location.hash === '#' + state.overlay) {
    window.history.back();
  } else {
    state.overlay = null;
    hideOverlaysUI();
    try { history.replaceState({ tab: state.tab, overlay: null }, '', '#' + state.tab); } catch (e) {}
    syncTelegramBackButton();
  }
}

window.addEventListener('popstate', (ev) => {
  if (state.overlay === 'play' && !gameExitApproved) {
    try { history.pushState({ tab: state.tab, overlay: 'play' }, '', '#play'); } catch (e) {}
    if (!isGameExitModalOpen()) openGameExitModal();
    syncTelegramBackButton();
    return;
  }
  const hash = (window.location.hash || '#village').replace('#', '');
  const st = ev.state || {};
  if (OVERLAY_ROUTES.includes(hash)) {
    if (st.tab && TAB_ORDER.includes(st.tab)) applyTabUI(st.tab, false);
    openOverlayRoute(hash, false);
  } else {
    state.overlay = null;
    hideOverlaysUI();
    const targetTab = TAB_ORDER.includes(hash) ? hash : (TAB_ORDER.includes(st.tab) ? st.tab : 'village');
    applyTabUI(targetTab, false);
    syncTelegramBackButton();
  }
});

let tonConnectUI = null;
let pendingAfterConnect = null;

function initTonConnect() {
  try {
    if (window.TON_CONNECT_UI && window.TON_CONNECT_UI.TonConnectUI) {
      const origin = (window.location && window.location.origin && window.location.origin.startsWith('http'))
        ? window.location.origin
        : 'https://clash-of-clans.sobarpay.co';
      tonConnectUI = new window.TON_CONNECT_UI.TonConnectUI({
        manifestUrl: origin + '/tonconnect-manifest.json'
      });
      tonConnectUI.onStatusChange((wallet) => {
        state.walletConnecting = false;
        if (wallet && wallet.account && wallet.account.address) {
          state.walletConnected = true;
          state.walletAddress = wallet.account.address;
          const wq = state.quests.find((x) => x.id === 'q_wallet');
          if (wq && wq.status === 'go') { wq.progress = 1; wq.status = 'claim'; }
          GameSFX.claim();
          showToast('Wallet connected · Claim +350 CP');
          if (pendingAfterConnect) {
            const nextAction = pendingAfterConnect;
            pendingAfterConnect = null;
            openOverlayRoute(nextAction, true);
          } else if (state.overlay === 'withdraw') {
            renderWithdrawSheet();
          }
        } else {
          state.walletConnected = false;
          state.walletAddress = '';
        }
        renderNumbers();
        renderHomeQuests();
        renderQuestsPage();
      });
    }
  } catch (e) {}
}

async function handleWalletConnectClick(afterAction = null) {
  if (state.walletConnected) {
    if (afterAction) openOverlayRoute(afterAction, true);
    return;
  }
  if (state.walletConnecting) return;
  if (afterAction) pendingAfterConnect = afterAction;
  GameSFX.tap();
  state.walletConnecting = true;
  renderNumbers();
  try {
    if (tonConnectUI) {
      await tonConnectUI.openModal();
      setTimeout(() => {
        if (!state.walletConnected) {
          state.walletConnecting = false;
          renderNumbers();
        }
      }, 900);
    } else {
      setTimeout(() => {
        state.walletConnecting = false;
        renderNumbers();
        showToast('Connect TON Wallet inside Telegram', 'info');
      }, 650);
    }
  } catch (e) {
    state.walletConnecting = false;
    renderNumbers();
  }
}

function renderNumbers() {
  $('homeCpVal').textContent = state.cp.toLocaleString();
  $('homeGramVal').textContent = state.gram.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  $('questsCpPill').textContent = state.cp.toLocaleString() + ' CP';
  $('walletGramHero').textContent = state.gram.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' GRAM';
  $('walletCpCard').textContent = state.cp.toLocaleString() + ' CP';
  $('walletCpEquiv').textContent = '≈ ' + (state.cp / 10).toFixed(2) + ' GRAM';
  $('homeThBadge').textContent = 'TH ' + state.thLevel;
  $('nextThLabel').textContent = state.thLevel + 1;
  $('thPctLabel').textContent = state.thProgress + '%';
  $('thBarFill').style.width = state.thProgress + '%';
  $('dailyPingDot').classList.toggle('hidden', state.streakClaimedToday);

  const btn = $('tonConnectBtn');
  const icon = $('tonConnectIcon');
  const label = $('tonConnectLabel');
  if (state.walletConnected) {
    btn.classList.add('is-connected');
    icon.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-400"></span>';
    label.textContent = shortAddr(state.walletAddress);
    $('walletStatusDot').className = 'w-2 h-2 rounded-full bg-emerald-400';
    $('walletAddrShort').textContent = shortAddr(state.walletAddress);
  } else if (state.walletConnecting) {
    btn.classList.remove('is-connected');
    icon.innerHTML = '<span class="spin-ring"></span>';
    label.textContent = 'Connecting...';
  } else {
    btn.classList.remove('is-connected');
    icon.innerHTML = '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 21L3.5 7.2C2.9 6.2 3.6 5 4.8 5h14.4c1.2 0 1.9 1.2 1.3 2.2L12 21z"/><path d="M12 5v16"/></svg>';
    label.textContent = 'Connect Wallet';
    $('walletStatusDot').className = 'w-2 h-2 rounded-full bg-slate-500';
    $('walletAddrShort').textContent = 'Not Connected';
  }
}

function questRowHtml(q, showProgress = false) {
  let actionHtml = '';
  if (q.status === 'claimed') {
    actionHtml = '<span class="px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-800 text-emerald-400 border border-emerald-500/25 shrink-0">Claimed</span>';
  } else if (q.status === 'claim') {
    actionHtml = '<button type="button" data-qclaim="' + q.id + '" class="game-btn-gold px-4 py-1.5 rounded-full text-xs shrink-0">Claim</button>';
  } else if (q.status === 'progress') {
    actionHtml = '<span class="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-800/90 text-slate-300 border border-slate-700 shrink-0">' + q.progress + '/' + q.target + '</span>';
  } else {
    actionHtml = '<button type="button" data-qgo="' + q.id + '" class="game-btn-blue px-4 py-1.5 rounded-full text-xs shrink-0">Go</button>';
  }
  const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
  const barHtml = showProgress ? (
    '<div class="mt-1.5 w-full h-1.5 rounded-full bg-slate-800 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300" style="width:' + pct + '%"></div></div>'
  ) : '';
  const rewardColor = q.unit === 'GRAM' ? 'text-purple-300' : 'text-amber-400';
  return (
    '<div class="surface-row rounded-2xl p-3 flex items-center justify-between gap-3">' +
      '<div class="flex items-center gap-3 min-w-0 flex-1">' +
        '<div class="w-11 h-11 rounded-xl bg-slate-900/90 border border-slate-700/60 flex items-center justify-center shrink-0 p-1">' +
          '<img src="' + q.icon + '" alt="" class="w-full h-full object-contain" />' +
        '</div>' +
        '<div class="min-w-0 flex-1">' +
          '<div class="text-sm font-bold text-white truncate">' + q.title + '</div>' +
          '<div class="text-xs font-extrabold ' + rewardColor + '">+' + q.reward + ' ' + q.unit + '</div>' +
          barHtml +
        '</div>' +
      '</div>' +
      actionHtml +
    '</div>'
  );
}

function renderHomeQuests() {
  $('homeQuestsList').innerHTML = state.quests.filter((q) => q.home).map((q) => questRowHtml(q, false)).join('');
}

function renderQuestsPage() {
  const days = [50, 75, 100, 150, 200, 300, 500];
  const checkSvg = '<span class="w-4 h-4 rounded-full bg-emerald-500/25 border border-emerald-400/60 flex items-center justify-center"><svg class="w-2.5 h-2.5 text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>';
  $('streakGrid').innerHTML = days.map((val, idx) => {
    const day = idx + 1;
    const done = day < state.streakDay || (day === state.streakDay && state.streakClaimedToday);
    const active = day === state.streakDay && !state.streakClaimedToday;
    const cls = active
      ? 'streak-active'
      : (done ? 'bg-emerald-500/12 border border-emerald-400/35' : 'bg-slate-900/80 border border-slate-800');
    const bottomContent = done
      ? checkSvg
      : (day === 7
          ? '<span class="text-[10px] font-black text-amber-300">500</span>'
          : '<span class="text-[10px] font-black ' + (active ? 'text-amber-300' : 'text-slate-300') + '">' + val + '</span>');
    return (
      '<div class="rounded-xl py-2 px-1 flex flex-col items-center justify-center gap-1 ' + cls + '">' +
        '<span class="text-[9px] font-bold ' + (done ? 'text-emerald-300' : 'text-slate-400') + '">D' + day + '</span>' +
        bottomContent +
      '</div>'
    );
  }).join('');

  const sBtn = $('claimStreakBtn');
  if (state.streakClaimedToday) {
    sBtn.innerHTML = '<span class="inline-flex items-center justify-center gap-1.5"><svg class="w-3.5 h-3.5 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg><span>Day 3 Claimed</span></span>';
    sBtn.disabled = true;
    sBtn.className = 'w-full py-2.5 rounded-full text-xs font-extrabold bg-emerald-500/12 text-emerald-300 border border-emerald-400/35';
  }

  if (state.qFilter === 'unlocks') {
    $('questsContentList').innerHTML = state.unlocks.map((u) => (
      '<div class="surface-row rounded-2xl p-3 flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-3 min-w-0">' +
          '<div class="w-11 h-11 rounded-xl bg-slate-900/90 border border-slate-700/60 p-1.5 shrink-0"><img src="' + u.icon + '" alt="" class="w-full h-full object-contain" /></div>' +
          '<div class="min-w-0">' +
            '<div class="text-sm font-bold text-white truncate">' + u.title + '</div>' +
            '<div class="text-[11px] text-slate-400 truncate">' + u.desc + '</div>' +
          '</div>' +
        '</div>' +
        (u.owned
          ? '<span class="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-800 text-emerald-400 border border-emerald-500/25 shrink-0">Active</span>'
          : '<button type="button" data-buyunlock="' + u.id + '" class="game-btn-gold px-3.5 py-1.5 rounded-full text-xs shrink-0">' + u.label + '</button>') +
      '</div>'
    )).join('');
  } else {
    $('questsContentList').innerHTML = state.quests
      .filter((q) => q.cat === state.qFilter)
      .map((q) => questRowHtml(q, true))
      .join('');
  }
}

function renderWalletLedger() {
  $('walletLedgerList').innerHTML = state.ledger.map((tx) => {
    const color = tx.tone === 'emerald' ? 'text-emerald-400' : (tx.tone === 'amber' ? 'text-amber-300' : 'text-rose-400');
    return (
      '<div class="surface-row rounded-2xl p-3 flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-3 min-w-0">' +
          '<div class="w-10 h-10 rounded-xl bg-slate-900/90 border border-slate-700/60 p-1.5 shrink-0"><img src="' + tx.icon + '" alt="" class="w-full h-full object-contain" /></div>' +
          '<div class="min-w-0">' +
            '<div class="text-sm font-bold text-white truncate">' + tx.title + '</div>' +
            '<div class="text-[11px] text-slate-400 truncate">' + tx.sub + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="text-xs font-black tabular-nums shrink-0 ' + color + '">' + tx.amt + '</div>' +
      '</div>'
    );
  }).join('');
}

function renderClansPage() {
  if (state.cFilter === 'leaderboard') {
    $('clansContentList').innerHTML = state.clans.map((c) => {
      const rankPillCls = c.rank === 1 ? 'bg-amber-400 text-slate-950' : (c.rank === 2 ? 'bg-slate-200 text-slate-950' : (c.rank === 3 ? 'bg-orange-400 text-slate-950' : 'bg-slate-800 text-slate-200 border border-slate-600'));
      return (
        '<div class="' + (c.isYou ? 'clan-you-row' : 'surface-row') + ' rounded-2xl p-2.5 flex items-center justify-between gap-3">' +
          '<div class="flex items-center gap-3 min-w-0">' +
            '<div class="relative w-12 h-12 shrink-0">' +
              '<img src="' + c.logo + '" alt="' + c.name + '" class="w-12 h-12 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.65)]" />' +
              '<span class="absolute -bottom-0.5 -right-1 px-1.5 py-[1px] rounded-full text-[9px] font-black leading-tight shadow ' + rankPillCls + '">#' + c.rank + '</span>' +
            '</div>' +
            '<div class="min-w-0">' +
              '<div class="flex items-center gap-1.5">' +
                '<span class="text-sm font-extrabold text-white truncate">' + c.name + '</span>' +
                (c.isYou ? '<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40 shrink-0">Your Clan</span>' : '') +
              '</div>' +
              '<div class="text-[11px] text-slate-400">' + c.members + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="text-xs font-black text-amber-300 tabular-nums shrink-0">' + (c.isYou ? state.clanCp : c.cp).toLocaleString() + ' CP</div>' +
        '</div>'
      );
    }).join('');
  } else if (state.cFilter === 'squad') {
    $('clansContentList').innerHTML = state.squad.map((m) => (
      '<div class="surface-row rounded-2xl p-2.5 flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-3 min-w-0">' +
          '<img src="' + m.logo + '" alt="' + m.name + '" class="w-10 h-10 object-contain shrink-0" />' +
          '<div class="min-w-0">' +
            '<div class="text-sm font-bold text-white truncate">' + m.name + '</div>' +
            '<div class="text-[11px] text-slate-400">' + m.role + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="text-xs font-extrabold text-amber-300 tabular-nums shrink-0">' + m.cp.toLocaleString() + ' CP</div>' +
      '</div>'
    )).join('');
  } else {
    $('clansContentList').innerHTML =
      '<div class="modern-glass-card rounded-3xl p-4 space-y-3">' +
        '<div class="flex items-center justify-between"><span class="text-sm font-black text-white">Season 1 · Frost &amp; Gold War</span><span class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>Live</span></div>' +
        '<p class="text-xs text-slate-400 leading-relaxed">Top 10 global clans split the <span class="text-purple-300 font-bold">50,000 GRAM</span> Season Pool automatically based on total verified raid CP.</p>' +
        '<div class="grid grid-cols-3 gap-2 pt-0.5 text-center">' +
          '<div class="rounded-2xl bg-amber-500/10 py-2.5 px-1.5 border border-amber-400/35"><div class="text-[10px] font-bold text-amber-300">1st Place</div><div class="text-xs font-black text-white mt-1 whitespace-nowrap">20K GRAM</div></div>' +
          '<div class="rounded-2xl bg-slate-800/70 py-2.5 px-1.5 border border-slate-500/35"><div class="text-[10px] font-bold text-slate-300">2nd Place</div><div class="text-xs font-black text-white mt-1 whitespace-nowrap">12K GRAM</div></div>' +
          '<div class="rounded-2xl bg-orange-500/10 py-2.5 px-1.5 border border-orange-400/35"><div class="text-[10px] font-bold text-orange-300">3rd Place</div><div class="text-xs font-black text-white mt-1 whitespace-nowrap">8K GRAM</div></div>' +
        '</div>' +
      '</div>';
  }
}

function renderDepositSheet() {
  const memo = 'CC-' + Math.floor(1000 + Math.random() * 9000);
  openModal(
    '<div class="space-y-3.5">' +
      '<div class="flex items-center justify-between">' +
        '<div class="flex items-center gap-2.5">' +
          '<img src="tma/images/icons/gram-coin.png" alt="GRAM" class="w-8 h-8 object-contain" />' +
          '<div><h3 class="text-base font-black text-white leading-tight">Deposit GRAM</h3><div class="text-[11px] text-slate-400">Instant on-chain TON Jetton credit</div></div>' +
        '</div>' +
        '<button type="button" data-closemodal="1" class="w-8 h-8 rounded-full bg-slate-800/90 text-slate-300 flex items-center justify-center font-bold">✕</button>' +
      '</div>' +

      '<div class="rounded-2xl bg-slate-950/80 border border-emerald-500/25 px-3.5 py-2.5 flex items-center justify-between">' +
        '<div class="flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-emerald-400"></span><span class="text-xs font-bold text-slate-300">Connected Wallet</span></div>' +
        '<span class="text-xs font-mono font-bold text-emerald-300">' + shortAddr(state.walletAddress) + '</span>' +
      '</div>' +

      '<div>' +
        '<label class="text-[11px] text-slate-400 font-semibold">Deposit Amount (GRAM)</label>' +
        '<input id="depAmt" type="number" step="10" min="50" value="500" class="mt-1.5 w-full rounded-2xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-base font-black text-white focus:outline-none focus:border-purple-400" />' +
        '<div class="grid grid-cols-4 gap-2 mt-2">' +
          '<button type="button" data-depchip="100" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">100</button>' +
          '<button type="button" data-depchip="500" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">500</button>' +
          '<button type="button" data-depchip="1000" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">1,000</button>' +
          '<button type="button" data-depchip="2500" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">2,500</button>' +
        '</div>' +
      '</div>' +

      '<div class="rounded-2xl bg-slate-950/90 border border-white/10 p-3 space-y-1.5 text-xs">' +
        '<div class="flex justify-between"><span class="text-slate-400">Order Memo</span><span class="font-mono font-bold text-amber-300">' + memo + '</span></div>' +
        '<div class="flex justify-between"><span class="text-slate-400">Deposit Fee</span><span class="font-bold text-emerald-400">0 GRAM (Free)</span></div>' +
      '</div>' +

      '<label class="flex items-start gap-2.5 rounded-2xl bg-slate-900/70 border border-white/10 p-2.5 cursor-pointer">' +
        '<input id="depAgreeChk" type="checkbox" class="mt-0.5 w-4 h-4 accent-purple-500 rounded shrink-0" />' +
        '<span class="text-[11px] text-slate-300 leading-relaxed">I have read and agree to send <strong class="text-white">GRAM</strong> only from my connected wallet with the exact order memo above.</span>' +
      '</label>' +

      '<button type="button" id="submitDepBtn" data-memo="' + memo + '" disabled class="game-btn-purple w-full py-3 rounded-full text-xs opacity-50 pointer-events-none">Confirm GRAM Deposit</button>' +
    '</div>',
    false
  );
  const chk = $('depAgreeChk');
  const btn = $('submitDepBtn');
  if (chk && btn) {
    chk.addEventListener('change', () => {
      GameSFX.toggle(chk.checked);
      btn.disabled = !chk.checked;
      btn.classList.toggle('opacity-50', !chk.checked);
      btn.classList.toggle('pointer-events-none', !chk.checked);
    });
  }
}

function renderSwapSheet() {
  const defaultVal = Math.min(500, state.cp);
  openModal(
    '<div class="space-y-3.5">' +
      '<div class="flex items-center justify-between">' +
        '<div class="flex items-center gap-2.5">' +
          '<img src="tma/images/icons/cp-coin.png" alt="CP" class="w-8 h-8 object-contain" />' +
          '<div><h3 class="text-base font-black text-white leading-tight">Swap CP → GRAM</h3><div class="text-[11px] text-amber-300 font-semibold">Rate: 10 CP = 1 GRAM · Instant</div></div>' +
        '</div>' +
        '<button type="button" data-closemodal="1" class="w-8 h-8 rounded-full bg-slate-800/90 text-slate-300 flex items-center justify-center font-bold">✕</button>' +
      '</div>' +

      '<div class="rounded-2xl bg-slate-950/80 border border-white/10 p-3.5 space-y-2.5">' +
        '<div class="flex items-center justify-between text-[11px]">' +
          '<span class="text-slate-400 font-semibold">Clans Points to Convert</span>' +
          '<span class="text-slate-300">Available: <strong class="text-amber-300">' + state.cp.toLocaleString() + ' CP</strong></span>' +
        '</div>' +
        '<div class="flex items-center gap-2">' +
          '<input id="swapCpAmt" type="number" step="50" min="100" max="' + state.cp + '" value="' + defaultVal + '" class="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 text-base font-black text-white focus:outline-none focus:border-amber-400" />' +
          '<button type="button" id="swapMaxBtn" class="game-btn-gold px-3.5 py-2.5 rounded-xl text-xs font-black shrink-0">MAX</button>' +
        '</div>' +
        '<div class="grid grid-cols-4 gap-1.5">' +
          '<button type="button" data-swappct="25" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">25%</button>' +
          '<button type="button" data-swappct="50" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">50%</button>' +
          '<button type="button" data-swappct="75" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">75%</button>' +
          '<button type="button" data-swappct="100" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold text-amber-300">MAX</button>' +
        '</div>' +
      '</div>' +

      '<div class="rounded-2xl bg-purple-500/10 border border-purple-400/30 p-3 flex items-center justify-between">' +
        '<div class="flex items-center gap-2.5">' +
          '<img src="tma/images/icons/gram-coin.png" alt="GRAM" class="w-8 h-8 object-contain" />' +
          '<div><div class="text-[10px] text-slate-400 font-semibold">You Will Receive</div><div id="swapOutPreview" class="text-lg font-black text-purple-200 tabular-nums">' + (defaultVal / 10).toFixed(2) + ' GRAM</div></div>' +
        '</div>' +
        '<span class="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">0% Fee</span>' +
      '</div>' +

      '<button type="button" id="submitSwapBtn" class="game-btn-gold w-full py-3 rounded-full text-xs">Convert to GRAM Instantly</button>' +
    '</div>',
    false
  );
  const inp = $('swapCpAmt');
  if (inp) inp.addEventListener('input', updateSwapPreview);
}

function updateSwapPreview() {
  const inp = $('swapCpAmt');
  const out = $('swapOutPreview');
  if (!inp || !out) return;
  const val = Math.max(0, parseInt(inp.value, 10) || 0);
  out.textContent = (val / 10).toFixed(2) + ' GRAM';
}

const WITHDRAW_FEE = 5.0;

function renderWithdrawSheet() {
  const defaultAmt = Math.min(500, Math.floor(state.gram));
  const netReceive = Math.max(0, defaultAmt - WITHDRAW_FEE);
  openModal(
    '<div class="sheet-tall-body space-y-3.5 no-scrollbar">' +
      '<div class="flex items-center justify-between">' +
        '<div class="flex items-center gap-2.5">' +
          '<img src="tma/images/icons/withdraw.png" alt="Withdraw" class="w-8 h-8 object-contain" />' +
          '<div><h3 class="text-base font-black text-white leading-tight">Withdraw GRAM</h3><div class="text-[11px] text-slate-400">Direct TON Jetton payout</div></div>' +
        '</div>' +
        '<button type="button" data-closemodal="1" class="w-8 h-8 rounded-full bg-slate-800/90 text-slate-300 flex items-center justify-center font-bold">✕</button>' +
      '</div>' +

      '<div class="modern-glass-card rounded-2xl p-3.5 flex items-center justify-between">' +
        '<div class="flex items-center gap-3">' +
          '<img src="tma/images/icons/gram-coin.png" alt="GRAM" class="w-10 h-10 object-contain" />' +
          '<div>' +
            '<div class="text-[10.5px] text-slate-400 font-semibold">Available Balance</div>' +
            '<div class="text-xl font-black text-white tabular-nums">' + state.gram.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' GRAM</div>' +
          '</div>' +
        '</div>' +
        '<span class="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 text-[10px] font-extrabold">GRAM</span>' +
      '</div>' +

      '<div class="rounded-2xl bg-slate-950/80 border border-emerald-500/25 px-3.5 py-2.5 flex items-center justify-between gap-2">' +
        '<div class="flex items-center gap-2 min-w-0">' +
          '<span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>' +
          '<span class="text-xs font-bold text-slate-300 truncate">Destination Wallet</span>' +
        '</div>' +
        '<span class="text-xs font-mono font-bold text-emerald-300 shrink-0">' + shortAddr(state.walletAddress) + '</span>' +
      '</div>' +

      '<div class="rounded-2xl bg-slate-950/80 border border-white/10 p-3.5 space-y-2.5">' +
        '<div class="flex items-center justify-between text-[11px]">' +
          '<span class="text-slate-400 font-semibold">Withdrawal Amount (GRAM)</span>' +
          '<span class="text-slate-400">Min: <strong class="text-white">100 GRAM</strong></span>' +
        '</div>' +
        '<div class="flex items-center gap-2">' +
          '<input id="wdAmt" type="number" step="10" min="100" max="' + Math.floor(state.gram) + '" value="' + defaultAmt + '" class="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 text-base font-black text-white focus:outline-none focus:border-amber-400" />' +
          '<button type="button" id="wdMaxBtn" class="game-btn-gold px-3.5 py-2.5 rounded-xl text-xs font-black shrink-0">MAX</button>' +
        '</div>' +
        '<div class="grid grid-cols-4 gap-1.5">' +
          '<button type="button" data-wdpct="25" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">25%</button>' +
          '<button type="button" data-wdpct="50" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">50%</button>' +
          '<button type="button" data-wdpct="75" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold">75%</button>' +
          '<button type="button" data-wdpct="100" class="game-btn-dark py-1.5 rounded-xl text-[11px] font-bold text-amber-300">MAX</button>' +
        '</div>' +
      '</div>' +

      '<div class="rounded-2xl bg-slate-950/90 border border-white/10 p-3 space-y-1.5 text-xs">' +
        '<div class="flex justify-between"><span class="text-slate-400">Network</span><span class="font-bold text-white">TON · GRAM Jetton</span></div>' +
        '<div class="flex justify-between"><span class="text-slate-400">Network Fee</span><span class="font-bold text-slate-200">' + WITHDRAW_FEE.toFixed(2) + ' GRAM</span></div>' +
        '<div class="border-t border-white/10 pt-1.5 flex justify-between items-center"><span class="text-slate-300 font-bold">You Will Receive</span><span id="wdNetPreview" class="text-sm font-black text-emerald-400 tabular-nums">' + netReceive.toFixed(2) + ' GRAM</span></div>' +
      '</div>' +
    '</div>' +

    '<div class="sheet-tall-footer shrink-0">' +
      '<div id="wdSwipeTrack" class="swipe-track">' +
        '<div id="wdSwipeFill" class="swipe-fill"></div>' +
        '<div id="wdSwipeLabel" class="swipe-label">Slide to Confirm Withdrawal  ›››</div>' +
        '<div id="wdSwipeThumb" class="swipe-thumb">' +
          '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>' +
        '</div>' +
      '</div>' +
    '</div>',
    true
  );
  const inp = $('wdAmt');
  if (inp) inp.addEventListener('input', updateWithdrawPreview);
  initWithdrawSlider();
}

function updateWithdrawPreview() {
  const inp = $('wdAmt');
  const net = $('wdNetPreview');
  if (!inp || !net) return;
  const val = Math.max(0, parseFloat(inp.value) || 0);
  net.textContent = Math.max(0, val - WITHDRAW_FEE).toFixed(2) + ' GRAM';
}

function initWithdrawSlider() {
  const track = $('wdSwipeTrack');
  const thumb = $('wdSwipeThumb');
  const fill = $('wdSwipeFill');
  const label = $('wdSwipeLabel');
  if (!track || !thumb || !fill || !label) return;

  let dragging = false;
  let startX = 0;
  let currentX = 0;
  let passedMid = false;

  const maxX = () => Math.max(0, track.clientWidth - thumb.clientWidth - 8);

  function setPos(px, animate = false) {
    const clamped = Math.max(0, Math.min(maxX(), px));
    currentX = clamped;
    thumb.style.transition = animate ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    fill.style.transition = animate ? 'width 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    thumb.style.transform = 'translate3d(' + clamped + 'px, 0, 0)';
    fill.style.width = (clamped + thumb.clientWidth + 8) + 'px';
    const ratio = maxX() > 0 ? clamped / maxX() : 0;
    label.style.opacity = String(Math.max(0.15, 1 - ratio * 1.25));
  }

  thumb.addEventListener('pointerdown', (e) => {
    dragging = true;
    passedMid = false;
    startX = e.clientX - currentX;
    thumb.setPointerCapture(e.pointerId);
    GameSFX.tap();
  });

  thumb.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    setPos(dx, false);
    if (!passedMid && maxX() > 0 && currentX / maxX() >= 0.5) {
      passedMid = true;
      GameSFX.haptic('light');
    }
  });

  function finishDrag() {
    if (!dragging) return;
    dragging = false;
    const ratio = maxX() > 0 ? currentX / maxX() : 0;
    if (ratio >= 0.86) {
      const amt = parseFloat($('wdAmt').value);
      if (!amt || amt < 100 || amt > state.gram) {
        GameSFX.error();
        showToast('Min 100 GRAM (check balance)', 'error');
        setPos(0, true);
        return;
      }
      setPos(maxX(), true);
      label.textContent = 'Processing Withdrawal...';
      label.style.opacity = '1';
      GameSFX.claim();
      setTimeout(() => {
        state.gram -= amt;
        state.ledger.unshift({
          id: 'tx_' + Date.now(),
          icon: 'tma/images/icons/withdraw.png',
          title: 'GRAM Withdrawal',
          sub: 'To ' + shortAddr(state.walletAddress) + ' · Processing',
          amt: '-' + amt.toFixed(2) + ' GRAM',
          tone: 'rose'
        });
        renderAll();
        showToast('Withdrew ' + amt.toFixed(2) + ' GRAM');
        closeActiveOverlay();
      }, 360);
    } else {
      setPos(0, true);
    }
  }

  thumb.addEventListener('pointerup', finishDrag);
  thumb.addEventListener('pointercancel', finishDrag);
}

function renderSettingsSheet(inPlace = false) {
  const langGrid = LANGUAGES.map((l) => (
    '<button type="button" data-langcode="' + l.code + '" class="lang-chip' + (l.active ? ' is-selected' : '') + '">' +
      FLAG_SVGS[l.code] +
      '<span class="truncate">' + l.native + '</span>' +
    '</button>'
  )).join('');

  const isPro = userPrefs.mode !== 'lite';

  openModal(
    '<div class="space-y-3.5">' +
      '<div class="flex items-center justify-between">' +
        '<div class="flex items-center gap-2.5">' +
          '<div class="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-300">' +
            '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' +
          '</div>' +
          '<div><h3 class="text-base font-black text-white leading-tight">Settings</h3><div class="text-[11px] text-slate-400">Audio, haptics &amp; display preferences</div></div>' +
        '</div>' +
        '<button type="button" data-closemodal="1" class="w-8 h-8 rounded-full bg-slate-800/90 text-slate-300 flex items-center justify-center font-bold">✕</button>' +
      '</div>' +

      '<div class="rounded-2xl bg-slate-950/80 border border-white/10 divide-y divide-white/10">' +
        '<div class="px-3.5 py-3 flex items-center justify-between gap-3">' +
          '<div><div class="text-xs font-extrabold text-white">Sound Effects</div><div class="text-[10.5px] text-slate-400">Tactile button &amp; reward audio</div></div>' +
          '<button type="button" id="toggleSoundSwitch" class="switch-track' + (GameSFX.enabled ? ' is-on' : '') + '" role="switch" aria-checked="' + GameSFX.enabled + '"><span class="switch-knob"></span></button>' +
        '</div>' +
        '<div class="px-3.5 py-3 flex items-center justify-between gap-3">' +
          '<div><div class="text-xs font-extrabold text-white">Haptic Feedback</div><div class="text-[10.5px] text-slate-400">Subtle vibration on taps &amp; claims</div></div>' +
          '<button type="button" id="toggleHapticSwitch" class="switch-track' + (GameSFX.hapticsEnabled ? ' is-on' : '') + '" role="switch" aria-checked="' + GameSFX.hapticsEnabled + '"><span class="switch-knob"></span></button>' +
        '</div>' +
      '</div>' +

      '<div class="rounded-2xl bg-slate-950/80 border border-white/10 p-3 space-y-2">' +
        '<div class="flex items-center justify-between">' +
          '<span class="text-xs font-extrabold text-white">Visual Mode</span>' +
          '<span id="gfxModeStatus" class="text-[10.5px] text-slate-400">' + (isPro ? 'Full Graphics &amp; FX' : 'Ultra-Light · Low RAM') + '</span>' +
        '</div>' +
        '<div class="seg-bar rounded-full p-1 grid grid-cols-2 gap-1">' +
          '<button type="button" data-gfxmode="lite" class="py-1.5 rounded-full text-xs font-extrabold transition-colors ' + (!isPro ? 'seg-active' : 'text-slate-400') + '">Lite Version</button>' +
          '<button type="button" data-gfxmode="pro" class="py-1.5 rounded-full text-xs font-extrabold transition-colors ' + (isPro ? 'seg-active' : 'text-slate-400') + '">Pro Version</button>' +
        '</div>' +
      '</div>' +

      '<div class="space-y-2">' +
        '<div class="flex items-center justify-between px-0.5">' +
          '<span class="text-xs font-extrabold text-white">Language</span>' +
          '<span class="text-[10px] font-semibold text-slate-400">English (UK)</span>' +
        '</div>' +
        '<div class="grid grid-cols-3 gap-2">' + langGrid + '</div>' +
      '</div>' +
    '</div>',
    false,
    inPlace
  );
}

function renderAll() {
  renderNumbers();
  renderHomeQuests();
  renderQuestsPage();
  renderWalletLedger();
  renderClansPage();
}

document.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) {
    navigateToTab(tabBtn.dataset.tab, true);
    return;
  }

  const qf = e.target.closest('[data-qfilter]');
  if (qf) {
    GameSFX.tap();
    state.qFilter = qf.dataset.qfilter;
    document.querySelectorAll('.qfilter-btn').forEach((b) => {
      b.className = 'qfilter-btn py-2 rounded-full text-xs font-bold ' + (b.dataset.qfilter === state.qFilter ? 'seg-active' : 'text-slate-400');
    });
    renderQuestsPage();
    return;
  }

  const cf = e.target.closest('[data-cfilter]');
  if (cf) {
    GameSFX.tap();
    state.cFilter = cf.dataset.cfilter;
    document.querySelectorAll('.cfilter-btn').forEach((b) => {
      b.className = 'cfilter-btn py-2 rounded-full text-xs font-bold ' + (b.dataset.cfilter === state.cFilter ? 'seg-active' : 'text-slate-400');
    });
    renderClansPage();
    return;
  }

  const claimBtn = e.target.closest('[data-qclaim]');
  if (claimBtn) {
    const q = state.quests.find((x) => x.id === claimBtn.dataset.qclaim);
    if (q && q.status === 'claim') {
      q.status = 'claimed';
      if (q.unit === 'GRAM') state.gram += q.reward;
      else { state.cp += q.reward; state.clanCp += q.reward; }
      if (q.id === 'q_daily') state.streakClaimedToday = true;
      state.ledger.unshift({ id: 'tx_' + Date.now(), icon: q.icon, title: q.title, sub: 'Quest Claim · Just now', amt: '+' + q.reward + ' ' + q.unit, tone: q.unit === 'GRAM' ? 'emerald' : 'amber' });
      GameSFX.claim();
      spawnFloatReward('+' + q.reward + ' ' + q.unit, claimBtn);
      showToast('Claimed +' + q.reward + ' ' + q.unit);
      renderAll();
    }
    return;
  }

  const goBtn = e.target.closest('[data-qgo]');
  if (goBtn) {
    const q = state.quests.find((x) => x.id === goBtn.dataset.qgo);
    if (!q) return;
    if (q.id === 'q_wallet') {
      handleWalletConnectClick();
    } else if (q.id === 'q_invite') {
      navigateToTab('clans', true);
      showToast('Share your invite link below', 'info');
    } else {
      GameSFX.claim();
      q.progress = q.target;
      q.status = 'claim';
      showToast(q.title + ' ready to claim');
      renderAll();
    }
    return;
  }

  if (e.target.closest('[data-claimstreak]')) {
    if (state.streakClaimedToday) return;
    state.streakClaimedToday = true;
    state.cp += 100;
    state.clanCp += 100;
    const dq = state.quests.find((x) => x.id === 'q_daily');
    if (dq) dq.status = 'claimed';
    state.ledger.unshift({ id: 'tx_' + Date.now(), icon: 'tma/images/icons/daily.png', title: 'Daily Streak (Day 3)', sub: 'Check-in · Just now', amt: '+100 CP', tone: 'amber' });
    GameSFX.claim();
    spawnFloatReward('+100 CP', e.target.closest('[data-claimstreak]'));
    showToast('Day 3 Streak · +100 CP claimed');
    renderAll();
    return;
  }

  const buyBtn = e.target.closest('[data-buyunlock]');
  if (buyBtn) {
    const u = state.unlocks.find((x) => x.id === buyBtn.dataset.buyunlock);
    if (!u || u.owned) return;
    if ((u.cur === 'GRAM' && state.gram < u.cost) || (u.cur === 'CP' && state.cp < u.cost)) {
      GameSFX.error();
      showToast('Insufficient ' + u.cur + ' balance', 'error');
      return;
    }
    if (u.cur === 'GRAM') state.gram -= u.cost;
    if (u.cur === 'CP') state.cp -= u.cost;
    u.owned = true;
    state.ledger.unshift({ id: 'tx_' + Date.now(), icon: u.icon, title: u.title, sub: 'Store Unlock · Just now', amt: '-' + u.label, tone: 'rose' });
    GameSFX.claim();
    showToast(u.title + ' unlocked');
    renderAll();
    return;
  }

  const quick = e.target.closest('[data-quick]');
  if (quick) {
    const act = quick.dataset.quick;
    if (act === 'deposit') {
      if (!state.walletConnected) handleWalletConnectClick('deposit');
      else openOverlayRoute('deposit', true);
    } else if (act === 'withdraw') {
      if (!state.walletConnected) handleWalletConnectClick('withdraw');
      else openOverlayRoute('withdraw', true);
    } else if (act === 'swap') {
      openOverlayRoute('swap', true);
    } else if (act === 'daily') {
      navigateToTab('quests', true);
    } else if (act === 'store') {
      state.qFilter = 'unlocks';
      navigateToTab('quests', true);
      document.querySelectorAll('.qfilter-btn').forEach((b) => {
        b.className = 'qfilter-btn py-2 rounded-full text-xs font-bold ' + (b.dataset.qfilter === 'unlocks' ? 'seg-active' : 'text-slate-400');
      });
      renderQuestsPage();
    }
    return;
  }

  const sndSw = e.target.closest('#toggleSoundSwitch');
  if (sndSw) {
    GameSFX.enabled = !GameSFX.enabled;
    userPrefs.sound = GameSFX.enabled;
    Prefs.save(userPrefs);
    sndSw.classList.toggle('is-on', GameSFX.enabled);
    sndSw.setAttribute('aria-checked', String(GameSFX.enabled));
    if (GameSFX.enabled) GameSFX.toggle(true);
    else GameSFX.haptic('light');
    showToast(GameSFX.enabled ? 'Sound Effects On' : 'Sound Effects Muted', 'info');
    return;
  }

  const hapSw = e.target.closest('#toggleHapticSwitch');
  if (hapSw) {
    GameSFX.hapticsEnabled = !GameSFX.hapticsEnabled;
    userPrefs.haptics = GameSFX.hapticsEnabled;
    Prefs.save(userPrefs);
    hapSw.classList.toggle('is-on', GameSFX.hapticsEnabled);
    hapSw.setAttribute('aria-checked', String(GameSFX.hapticsEnabled));
    GameSFX.toggle(GameSFX.hapticsEnabled);
    showToast(GameSFX.hapticsEnabled ? 'Haptic Feedback On' : 'Haptic Feedback Off', 'info');
    return;
  }

  const gfxBtn = e.target.closest('[data-gfxmode]');
  if (gfxBtn) {
    const nextMode = gfxBtn.dataset.gfxmode;
    if (userPrefs.mode === nextMode) return;
    requestAnimationFrame(() => applyGraphicsMode(nextMode));
    document.querySelectorAll('[data-gfxmode]').forEach((b) => {
      const active = b.dataset.gfxmode === nextMode;
      b.className = 'py-1.5 rounded-full text-xs font-extrabold transition-colors ' + (active ? 'seg-active' : 'text-slate-400');
    });
    const statusEl = $('gfxModeStatus');
    if (statusEl) statusEl.textContent = nextMode === 'pro' ? 'Full Graphics & FX' : 'Ultra-Light · Low RAM';
    GameSFX.toggle(nextMode === 'pro');
    showToast(nextMode === 'pro' ? 'Pro Version active' : 'Lite Version active', 'info');
    return;
  }

  const langBtn = e.target.closest('[data-langcode]');
  if (langBtn) {
    GameSFX.tap();
    if (langBtn.dataset.langcode === 'en') {
      showToast('English is active', 'info');
    } else {
      showToast('Language pack coming soon', 'info');
    }
    return;
  }

  const depChip = e.target.closest('[data-depchip]');
  if (depChip) {
    GameSFX.tap();
    if ($('depAmt')) $('depAmt').value = depChip.dataset.depchip;
    return;
  }

  if (e.target.closest('#swapMaxBtn')) {
    GameSFX.tap();
    if ($('swapCpAmt')) { $('swapCpAmt').value = state.cp; updateSwapPreview(); }
    return;
  }

  const swapPct = e.target.closest('[data-swappct]');
  if (swapPct) {
    GameSFX.tap();
    const pct = parseInt(swapPct.dataset.swappct, 10);
    if ($('swapCpAmt')) { $('swapCpAmt').value = Math.floor((state.cp * pct) / 100); updateSwapPreview(); }
    return;
  }

  if (e.target.closest('#wdMaxBtn')) {
    GameSFX.tap();
    if ($('wdAmt')) { $('wdAmt').value = Math.floor(state.gram); updateWithdrawPreview(); }
    return;
  }

  const wdPct = e.target.closest('[data-wdpct]');
  if (wdPct) {
    GameSFX.tap();
    const pct = parseInt(wdPct.dataset.wdpct, 10);
    if ($('wdAmt')) { $('wdAmt').value = Math.floor((state.gram * pct) / 100); updateWithdrawPreview(); }
    return;
  }

  if (e.target.closest('#submitDepBtn')) {
    const chk = $('depAgreeChk');
    if (chk && !chk.checked) { GameSFX.error(); return showToast('Please agree to the deposit terms', 'error'); }
    const amt = parseFloat($('depAmt').value);
    const memo = e.target.closest('#submitDepBtn').dataset.memo;
    if (!amt || amt < 50) { GameSFX.error(); return showToast('Minimum 50 GRAM deposit', 'error'); }
    state.gram += amt;
    state.ledger.unshift({ id: 'tx_' + Date.now(), icon: 'tma/images/icons/gram-coin.png', title: 'GRAM Deposit', sub: 'Memo #' + memo + ' · Confirmed', amt: '+' + amt.toFixed(2) + ' GRAM', tone: 'emerald' });
    GameSFX.claim();
    showToast('+' + amt.toFixed(2) + ' GRAM deposited');
    renderAll();
    closeActiveOverlay();
    return;
  }

  if (e.target.closest('#submitSwapBtn')) {
    const amt = parseInt($('swapCpAmt').value, 10);
    if (!amt || amt < 100 || amt > state.cp) { GameSFX.error(); return showToast('Min 100 CP (check balance)', 'error'); }
    const gramOut = amt / 10;
    state.cp -= amt;
    state.gram += gramOut;
    state.ledger.unshift({ id: 'tx_' + Date.now(), icon: 'tma/images/icons/gram-coin.png', title: 'CP → GRAM Swap', sub: amt + ' CP converted', amt: '+' + gramOut.toFixed(2) + ' GRAM', tone: 'emerald' });
    GameSFX.claim();
    showToast('Swapped ' + amt + ' CP → +' + gramOut.toFixed(2) + ' GRAM');
    renderAll();
    closeActiveOverlay();
    return;
  }

  if (e.target.closest('[data-closemodal]') || e.target === $('modalOverlay')) {
    closeActiveOverlay();
  }
});

$('tonConnectBtn').addEventListener('click', () => handleWalletConnectClick(null));

$('playNowBtn').addEventListener('click', () => {
  GameSFX.play();
  openOverlayRoute('play', true);
});

$('settingsOpenBtn').addEventListener('click', () => {
  if (state.overlay === 'settings') closeActiveOverlay();
  else openOverlayRoute('settings', true);
});

$('copyWalletBtn').addEventListener('click', () => {
  if (!state.walletConnected) { handleWalletConnectClick(null); return; }
  copyStr(state.walletAddress, 'Wallet address');
});
$('inviteFriendsBtn').addEventListener('click', () => copyStr(REFERRAL_LINK, 'Invite link'));
let shareInviteBusy = false;

function fallbackShareInvite() {
  const text = encodeURIComponent('Join me in Clans Of Battle! Build your village, raid & earn GRAM rewards:');
  const shareUrl = 'https://t.me/share/url?url=' + encodeURIComponent(REFERRAL_LINK) + '&text=' + text;
  if (window.Telegram && window.Telegram.WebApp && typeof window.Telegram.WebApp.openTelegramLink === 'function') {
    window.Telegram.WebApp.openTelegramLink(shareUrl);
  } else if (navigator.share) {
    navigator.share({ title: 'Clans Of Battle', text: 'Join me in Clans Of Battle!', url: REFERRAL_LINK }).catch(() => {});
  } else {
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
  }
}

$('shareInviteBtn').addEventListener('click', async () => {
  if (shareInviteBusy) return;
  GameSFX.claim();
  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg && typeof tg.shareMessage === 'function' && tg.initData) {
    shareInviteBusy = true;
    try {
      const data = await ApiClient.post('/invite/prepare', {});
      const res = { ok: Boolean(data && data.ok) };
      if (res.ok && data && data.ok && data.id) {
        tg.shareMessage(data.id, (sent) => {
          if (sent) {
            GameSFX.claim();
            showToast('Invite sent to chat!', 'success');
          }
        });
        shareInviteBusy = false;
        return;
      }
    } catch (e) {}
    shareInviteBusy = false;
  }
  fallbackShareInvite();
});

if ($('gameExitStayBtn')) {
  $('gameExitStayBtn').addEventListener('click', () => {
    GameSFX.tap();
    closeGameExitModal();
  });
}
if ($('gameExitLeaveBtn')) {
  $('gameExitLeaveBtn').addEventListener('click', () => {
    GameSFX.tap();
    confirmLeaveGame();
  });
}
if ($('gameExitModal')) {
  $('gameExitModal').addEventListener('click', (e) => {
    if (e.target === $('gameExitModal')) {
      GameSFX.tap();
      closeGameExitModal();
    }
  });
}

function requestTelegramFullscreen(tg) {
  try {
    tg.expand();
    const supportsV8 = typeof tg.isVersionAtLeast === 'function' ? tg.isVersionAtLeast('8.0') : false;
    if (!tg.isFullscreen && supportsV8 && typeof tg.requestFullscreen === 'function') {
      tg.requestFullscreen();
    } else if (!tg.isFullscreen && window.Telegram && window.Telegram.WebView && typeof window.Telegram.WebView.postEvent === 'function' && supportsV8) {
      window.Telegram.WebView.postEvent('web_app_request_fullscreen');
    }
  } catch (e) {}
}

try {
  if (window.Telegram && window.Telegram.WebApp) {
    const tg = window.Telegram.WebApp;
    tg.ready();
    requestTelegramFullscreen(tg);

    if (tg.BackButton && typeof tg.BackButton.onClick === 'function') {
      tg.BackButton.onClick(() => {
        if (state.overlay === 'play') {
          if (isGameExitModalOpen()) closeGameExitModal();
          else openGameExitModal();
        } else if (state.overlay) {
          closeActiveOverlay();
        } else if (state.tab !== 'village') {
          navigateToTab('village', true);
        }
      });
    }

    if (tg.SettingsButton && typeof tg.SettingsButton.show === 'function') {
      tg.SettingsButton.show();
      tg.SettingsButton.onClick(() => {
        if (state.overlay === 'settings') closeActiveOverlay();
        else openOverlayRoute('settings', true);
      });
    }

    if (typeof tg.isVersionAtLeast === 'function') {
      if (tg.isVersionAtLeast('7.7') && typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes();
      if (tg.isVersionAtLeast('6.2') && typeof tg.enableClosingConfirmation === 'function') tg.enableClosingConfirmation();
      if (tg.isVersionAtLeast('6.1')) {
        if (typeof tg.setHeaderColor === 'function') tg.setHeaderColor('#0e1627');
        if (typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor('#0b111e');
      }
    }

    if (typeof tg.onEvent === 'function') {
      tg.onEvent('activated', () => requestTelegramFullscreen(tg));
    }

    window.addEventListener('pointerdown', () => {
      if (window.Telegram && window.Telegram.WebApp && !window.Telegram.WebApp.isFullscreen) {
        requestTelegramFullscreen(window.Telegram.WebApp);
      }
    }, { once: true, passive: true });
  }
} catch (e) {}

(function initRoute() {
  const initialHash = (window.location.hash || '#village').replace('#', '');
  const initialTab = TAB_ORDER.includes(initialHash) ? initialHash : 'village';
  try { history.replaceState({ tab: initialTab, overlay: null }, '', '#' + initialTab); } catch (e) {}
  applyTabUI(initialTab, false);
  syncTelegramBackButton();
})();

initTonConnect();
renderAll();
ApiClient.verifyTelegram();
