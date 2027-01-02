CREATE TABLE IF NOT EXISTS trial_license (
  openid VARCHAR(128) NOT NULL PRIMARY KEY,
  trial_start_at BIGINT NOT NULL,
  activated_at BIGINT NULL,
  activated_code_hash CHAR(64) NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS license_code_usage (
  code_hash CHAR(64) NOT NULL PRIMARY KEY,
  openid VARCHAR(128) NOT NULL,
  activated_at BIGINT NOT NULL,
  KEY idx_openid (openid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS experience_license (
  openid VARCHAR(128) NOT NULL PRIMARY KEY,
  used_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;