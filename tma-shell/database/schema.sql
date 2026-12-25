SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `settings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `key` VARCHAR(100) NOT NULL,
  `value` TEXT NULL,
  `data` LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_settings_key` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `squads` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `tag` VARCHAR(24) NOT NULL,
  `leader_user_id` BIGINT UNSIGNED NOT NULL,
  `member_count` SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  `total_points` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `data` LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_squads_tag` (`tag`),
  KEY `idx_squads_leader` (`leader_user_id`),
  KEY `idx_squads_ranking` (`status`, `total_points` DESC, `id` ASC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `telegram_id` BIGINT UNSIGNED NOT NULL,
  `first_name` VARCHAR(120) NOT NULL,
  `last_name` VARCHAR(120) NULL,
  `username` VARCHAR(64) NULL,
  `balance` DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  `referred_by` BIGINT UNSIGNED NULL,
  `refer_id` VARCHAR(16) NOT NULL,
  `points` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `lifetime_earned` DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  `squad_id` BIGINT UNSIGNED NULL,
  `wallet_address` VARCHAR(128) NULL,
  `town_hall_level` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `trophies` INT UNSIGNED NOT NULL DEFAULT 0,
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `joined_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_seen_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ip_address` VARCHAR(45) NULL,
  `data` LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_telegram_id` (`telegram_id`),
  UNIQUE KEY `uq_users_refer_id` (`refer_id`),
  KEY `idx_users_username` (`username`),
  KEY `idx_users_referred_by` (`referred_by`),
  KEY `idx_users_squad_id` (`squad_id`),
  KEY `idx_users_wallet_address` (`wallet_address`),
  KEY `idx_users_last_seen` (`last_seen_at`),
  KEY `idx_users_leaderboard` (`status`, `points` DESC, `id` ASC),
  CONSTRAINT `fk_users_squad` FOREIGN KEY (`squad_id`) REFERENCES `squads` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `asset` VARCHAR(16) NOT NULL,
  `amount` DECIMAL(18,4) NOT NULL,
  `fee` DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  `net_amount` DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  `balance_after` DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  `status` VARCHAR(24) NOT NULL DEFAULT 'completed',
  `ref_code` VARCHAR(64) NULL,
  `wallet_address` VARCHAR(128) NULL,
  `ip_address` VARCHAR(45) NULL,
  `data` LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tx_ref_code` (`ref_code`),
  KEY `idx_tx_user_created` (`user_id`, `created_at` DESC),
  KEY `idx_tx_type_status_created` (`type`, `status`, `created_at` DESC),
  CONSTRAINT `fk_tx_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `security_records` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `record_type` VARCHAR(24) NOT NULL,
  `lookup_key` VARCHAR(128) NOT NULL,
  `user_id` BIGINT UNSIGNED NULL,
  `csrf_token` VARCHAR(128) NULL,
  `ip_address` VARCHAR(45) NULL,
  `ua_hash` CHAR(64) NULL,
  `hits` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `expires_at` TIMESTAMP NULL,
  `data` LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sec_type_key` (`record_type`, `lookup_key`),
  KEY `idx_sec_user_type` (`user_id`, `record_type`),
  KEY `idx_sec_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `settings` (`key`, `value`, `data`) VALUES
('app_name', 'Clans Of Battle', NULL),
('app_url', 'https://clash-of-clans.sobarpay.co', NULL),
('bot_token', '', NULL),
('bot_username', 'CrownAndClansBot', NULL),
('cp_per_gram', '10', NULL),
('withdraw_enabled', '1', NULL),
('withdraw_open_hours', '24', NULL),
('auto_payment_enabled', '0', NULL),
('min_withdraw_gram', '100', NULL),
('withdraw_fee_gram', '5', NULL),
('referral_bonus_cp', '500', NULL),
('referral_bonus_gram', '50', NULL),
('referral_commission_pct', '10', NULL)
ON DUPLICATE KEY UPDATE `updated_at` = CURRENT_TIMESTAMP;

SET FOREIGN_KEY_CHECKS = 1;
