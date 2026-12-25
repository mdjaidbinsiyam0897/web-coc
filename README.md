# Clans Of Battle

[![PHP](https://img.shields.io/badge/PHP-8.3-777BB4?style=flat-square&logo=php&logoColor=white)](https://www.php.net/)
[![MySQL](https://img.shields.io/badge/MySQL-InnoDB%20utf8mb4-4479A1?style=flat-square&logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Telegram Mini App](https://img.shields.io/badge/Telegram-Mini%20App-26A5E4?style=flat-square&logo=telegram&logoColor=white)](https://core.telegram.org/bots/webapps)

**Author:** MD Jaid Bin Siyam  
**Domain:** `https://clash-of-clans.sobarpay.co`

## Overview

Unified single-domain Telegram Mini App (**Clans Of Battle**) integrated with the browser strategy engine (`web-coc`) and a zero-install PHP 8.3 MVC/HMVC API backend (`/api/v1/*` and `/api/cron`) backed by a consolidated 5-table MySQL/InnoDB schema.

## Changelog

- Rebranded Mini App and backend configuration to **Clans Of Battle** with **Clans Points (CP)** and **GRAM** economy.
- Added zero-install PHP 8.3 MVC backend under `api/`, `app/`, `routes/`, and `database/schema.sql`.
- Implemented Telegram `initData` HMAC-SHA256 verification, server-side sessions, CSRF tokens, one-time request nonces, UTC timestamp checks, and sliding-window rate limiting.
- Added 1-hour atomic file caching under `storage/logs/cache/` and non-blocking `/api/cron` with a 50-second execution guard and automatic IP blocking for repeat spam.
- Restored dark top header during gameplay, redesigned the compact bottom-sheet exit confirmation, fixed Android haptic feedback, and connected native Telegram `shareMessage` invites via `/api/v1/invite/prepare`.

## Project Structure

```text
tma-shell/
├── .env.example
├── .htaccess
├── nginx.conf.example
├── index.html
├── tonconnect-manifest.json
├── api/
│   └── index.php
├── app/
│   ├── Controllers/
│   ├── Core/
│   ├── Middleware/
│   └── Models/
├── database/
│   └── schema.sql
├── routes/
│   └── api.php
├── storage/
│   └── logs/
│       ├── cache/
│       └── ratelimit/
└── tma/
    ├── css/app.css
    ├── js/app.js
    └── js/game-bridge.js
```

## Setup & Deployment

1. Import `database/schema.sql` into your MySQL database via phpMyAdmin or MySQL CLI.
2. Create `/www/wwwroot/clash-of-clans.sobarpay.co/.env` from `.env.example` with your MySQL credentials, `BOT_TOKEN`, `BOT_USERNAME`, and a 64-character hex `APP_KEY` (`chmod 600 .env`).
3. Add the rules from `nginx.conf.example` into your aaPanel site Nginx configuration and reload Nginx.
4. Schedule a 1-minute system cron calling `curl -sS https://clash-of-clans.sobarpay.co/api/cron >/dev/null 2>&1`.

---

*Developed and maintained by **MD Jaid Bin Siyam**.*
