import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const transactionContext = new AsyncLocalStorage();
const projectDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const sqliteSchema = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA synchronous = FULL;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS gyms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    email TEXT NOT NULL COLLATE NOCASE,
    name TEXT NOT NULL,
    phone TEXT,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin','manager','trainer','frontdesk','accountant','member')),
    member_id TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_login TEXT,
    google_sub TEXT,
    allowed_tabs TEXT,
    UNIQUE (gym_id, email)
  );

  CREATE TABLE IF NOT EXISTS app_state (
    gym_id TEXT PRIMARY KEY REFERENCES gyms(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 1,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invites (
    token_hash TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    created_by TEXT NOT NULL REFERENCES users(id),
    email TEXT NOT NULL COLLATE NOCASE,
    role TEXT NOT NULL CHECK (role IN ('manager','trainer','frontdesk','accountant','member')),
    member_id TEXT,
    allowed_tabs TEXT,
    expires_at INTEGER NOT NULL,
    accepted_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS google_oauth_states (
    state_hash TEXT PRIMARY KEY,
    nonce TEXT NOT NULL,
    code_verifier TEXT NOT NULL,
    invite_token_hash TEXT,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS phonepe_orders (
    merchant_order_id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    status TEXT NOT NULL CHECK (status IN ('pending','completed','failed')),
    redirect_url TEXT,
    payment_record_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_phonepe_orders_pending_member
    ON phonepe_orders(gym_id, member_id) WHERE status='pending';

  CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  -- WebAuthn / Passkey credentials (public keys only; never raw biometrics)
  CREATE TABLE IF NOT EXISTS webauthn_credentials (
    credential_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    public_key TEXT NOT NULL,
    counter INTEGER NOT NULL DEFAULT 0,
    transports TEXT,
    device_name TEXT NOT NULL DEFAULT 'Passkey device',
    device_type TEXT,
    backed_up INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_used_at TEXT,
    revoked_at TEXT
  );

  CREATE TABLE IF NOT EXISTS webauthn_challenges (
    challenge_hash TEXT PRIMARY KEY,
    user_id TEXT,
    gym_id TEXT,
    purpose TEXT NOT NULL CHECK (purpose IN ('register','authenticate')),
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  -- Physical biometric attendance device architecture (vendor-agnostic)
  CREATE TABLE IF NOT EXISTS biometric_devices (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    vendor TEXT NOT NULL DEFAULT 'generic',
    model TEXT NOT NULL DEFAULT '',
    protocol TEXT NOT NULL DEFAULT 'generic-webhook',
    serial_number TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    api_key_hash TEXT,
    status TEXT NOT NULL DEFAULT 'pending_config' CHECK (status IN ('pending_config','active','offline','revoked')),
    last_heartbeat TEXT,
    config_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    revoked_at TEXT
  );

  CREATE TABLE IF NOT EXISTS device_attendance_events (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL REFERENCES biometric_devices(id) ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    external_user_id TEXT,
    member_id TEXT,
    event_time TEXT NOT NULL,
    verification_method TEXT NOT NULL DEFAULT 'unknown',
    status TEXT NOT NULL CHECK (status IN ('accepted','duplicate','rejected','unmapped')),
    reason TEXT,
    raw_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (device_id, event_id)
  );

  -- WhatsApp Business Cloud API Center tables
  CREATE TABLE IF NOT EXISTS whatsapp_settings (
    gym_id TEXT PRIMARY KEY REFERENCES gyms(id) ON DELETE CASCADE,
    waba_id TEXT NOT NULL DEFAULT '',
    phone_number_id TEXT NOT NULL DEFAULT '',
    template_language TEXT NOT NULL DEFAULT 'en',
    default_country_code TEXT NOT NULL DEFAULT '91',
    webhook_verify_token_hash TEXT,
    graph_version TEXT NOT NULL DEFAULT 'v22.0',
    card_template TEXT NOT NULL DEFAULT 'membership_card_thank_you',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    member_id TEXT,
    phone TEXT NOT NULL,
    contact_name TEXT NOT NULL DEFAULT '',
    direction TEXT NOT NULL CHECK (direction IN ('inbound','outbound')),
    message_type TEXT NOT NULL DEFAULT 'text',
    template_name TEXT,
    body TEXT NOT NULL,
    wamid TEXT,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','accepted','sent','delivered','read','failed','received','draft')),
    error_code TEXT,
    error_message TEXT,
    assigned_to TEXT,
    is_read INTEGER NOT NULL DEFAULT 1,
    delivered_at TEXT,
    read_at TEXT,
    sent_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS whatsapp_templates (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    meta_id TEXT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'UTILITY',
    language TEXT NOT NULL DEFAULT 'en',
    status TEXT NOT NULL DEFAULT 'DRAFT',
    header_type TEXT NOT NULL DEFAULT 'NONE',
    body_text TEXT NOT NULL,
    variables_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    UNIQUE (gym_id, name, language)
  );

  CREATE TABLE IF NOT EXISTS whatsapp_automations (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    automation_key TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 0,
    timing_label TEXT NOT NULL DEFAULT 'Immediate',
    timing_offset_hours INTEGER NOT NULL DEFAULT 0,
    template_name TEXT NOT NULL DEFAULT '',
    custom_body TEXT NOT NULL DEFAULT '',
    last_run_at TEXT,
    sent_total INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    UNIQUE (gym_id, automation_key)
  );

  CREATE TABLE IF NOT EXISTS whatsapp_campaigns (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    template_name TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    target_filter TEXT NOT NULL DEFAULT 'active',
    plan_filter TEXT NOT NULL DEFAULT 'all',
    total_recipients INTEGER NOT NULL DEFAULT 0,
    sent_count INTEGER NOT NULL DEFAULT 0,
    delivered_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    skipped_opt_out_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('draft','scheduled','sending','completed','cancelled','paused')),
    scheduled_at TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS whatsapp_campaign_recipients (
    id TEXT PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES whatsapp_campaigns(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL,
    phone TEXT NOT NULL,
    member_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','delivered','read','failed','skipped_opt_out','cancelled')),
    wamid TEXT,
    error_message TEXT,
    sent_at TEXT
  );

  CREATE TABLE IF NOT EXISTS whatsapp_webhook_events (
    event_hash TEXT PRIMARY KEY,
    payload_type TEXT NOT NULL,
    processed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS contact_enquiries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    gym_name TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS guardian_verifications (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    minor_name TEXT NOT NULL,
    guardian_email TEXT NOT NULL DEFAULT '',
    guardian_phone TEXT NOT NULL DEFAULT '',
    otp_hash TEXT NOT NULL,
    verification_token_hash TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    verified_at TEXT,
    consumed_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_users_gym ON users(gym_id, active);
  CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS idx_invites_expiry ON invites(expires_at);
  CREATE INDEX IF NOT EXISTS idx_google_oauth_expiry ON google_oauth_states(expires_at);
  CREATE INDEX IF NOT EXISTS idx_audit_gym_date ON audit_events(gym_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_webauthn_user ON webauthn_credentials(user_id);
  CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_exp ON webauthn_challenges(expires_at);
  CREATE INDEX IF NOT EXISTS idx_devices_gym ON biometric_devices(gym_id);
  CREATE INDEX IF NOT EXISTS idx_device_events_device ON device_attendance_events(device_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_wa_messages_gym_phone ON whatsapp_messages(gym_id, phone, created_at);
  CREATE INDEX IF NOT EXISTS idx_wa_messages_wamid ON whatsapp_messages(wamid);
  CREATE INDEX IF NOT EXISTS idx_wa_campaigns_gym ON whatsapp_campaigns(gym_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_guardian_verif_token ON guardian_verifications(verification_token_hash);
`;

const postgresSchema = `
  CREATE TABLE IF NOT EXISTS gyms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin','manager','trainer','frontdesk','accountant','member')),
    member_id TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_login TEXT,
    google_sub TEXT,
    allowed_tabs TEXT,
    UNIQUE (gym_id, email)
  );
  CREATE TABLE IF NOT EXISTS app_state (
    gym_id TEXT PRIMARY KEY REFERENCES gyms(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 1,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf_token TEXT NOT NULL,
    expires_at BIGINT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS invites (
    token_hash TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    created_by TEXT NOT NULL REFERENCES users(id),
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('manager','trainer','frontdesk','accountant','member')),
    member_id TEXT,
    allowed_tabs TEXT,
    expires_at BIGINT NOT NULL,
    accepted_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS google_oauth_states (
    state_hash TEXT PRIMARY KEY,
    nonce TEXT NOT NULL,
    code_verifier TEXT NOT NULL,
    invite_token_hash TEXT,
    expires_at BIGINT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS phonepe_orders (
    merchant_order_id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL,
    amount BIGINT NOT NULL CHECK (amount > 0),
    status TEXT NOT NULL CHECK (status IN ('pending','completed','failed')),
    redirect_url TEXT,
    payment_record_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_phonepe_orders_pending_member
    ON phonepe_orders(gym_id, member_id) WHERE status='pending';
  CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS webauthn_credentials (
    credential_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    public_key TEXT NOT NULL,
    counter BIGINT NOT NULL DEFAULT 0,
    transports TEXT,
    device_name TEXT NOT NULL DEFAULT 'Passkey device',
    device_type TEXT,
    backed_up INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_used_at TEXT,
    revoked_at TEXT
  );
  CREATE TABLE IF NOT EXISTS webauthn_challenges (
    challenge_hash TEXT PRIMARY KEY,
    user_id TEXT,
    gym_id TEXT,
    purpose TEXT NOT NULL CHECK (purpose IN ('register','authenticate')),
    expires_at BIGINT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS biometric_devices (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    vendor TEXT NOT NULL DEFAULT 'generic',
    model TEXT NOT NULL DEFAULT '',
    protocol TEXT NOT NULL DEFAULT 'generic-webhook',
    serial_number TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    api_key_hash TEXT,
    status TEXT NOT NULL DEFAULT 'pending_config' CHECK (status IN ('pending_config','active','offline','revoked')),
    last_heartbeat TEXT,
    config_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    revoked_at TEXT
  );
  CREATE TABLE IF NOT EXISTS device_attendance_events (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL REFERENCES biometric_devices(id) ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    external_user_id TEXT,
    member_id TEXT,
    event_time TEXT NOT NULL,
    verification_method TEXT NOT NULL DEFAULT 'unknown',
    status TEXT NOT NULL CHECK (status IN ('accepted','duplicate','rejected','unmapped')),
    reason TEXT,
    raw_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (device_id, event_id)
  );
  CREATE TABLE IF NOT EXISTS whatsapp_settings (
    gym_id TEXT PRIMARY KEY REFERENCES gyms(id) ON DELETE CASCADE,
    waba_id TEXT NOT NULL DEFAULT '',
    phone_number_id TEXT NOT NULL DEFAULT '',
    template_language TEXT NOT NULL DEFAULT 'en',
    default_country_code TEXT NOT NULL DEFAULT '91',
    webhook_verify_token_hash TEXT,
    graph_version TEXT NOT NULL DEFAULT 'v22.0',
    card_template TEXT NOT NULL DEFAULT 'membership_card_thank_you',
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    member_id TEXT,
    phone TEXT NOT NULL,
    contact_name TEXT NOT NULL DEFAULT '',
    direction TEXT NOT NULL CHECK (direction IN ('inbound','outbound')),
    message_type TEXT NOT NULL DEFAULT 'text',
    template_name TEXT,
    body TEXT NOT NULL,
    wamid TEXT,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','accepted','sent','delivered','read','failed','received','draft')),
    error_code TEXT,
    error_message TEXT,
    assigned_to TEXT,
    is_read INTEGER NOT NULL DEFAULT 1,
    delivered_at TEXT,
    read_at TEXT,
    sent_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS whatsapp_templates (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    meta_id TEXT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'UTILITY',
    language TEXT NOT NULL DEFAULT 'en',
    status TEXT NOT NULL DEFAULT 'DRAFT',
    header_type TEXT NOT NULL DEFAULT 'NONE',
    body_text TEXT NOT NULL,
    variables_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    UNIQUE (gym_id, name, language)
  );
  CREATE TABLE IF NOT EXISTS whatsapp_automations (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    automation_key TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 0,
    timing_label TEXT NOT NULL DEFAULT 'Immediate',
    timing_offset_hours INTEGER NOT NULL DEFAULT 0,
    template_name TEXT NOT NULL DEFAULT '',
    custom_body TEXT NOT NULL DEFAULT '',
    last_run_at TEXT,
    sent_total INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    UNIQUE (gym_id, automation_key)
  );
  CREATE TABLE IF NOT EXISTS whatsapp_campaigns (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    template_name TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    target_filter TEXT NOT NULL DEFAULT 'active',
    plan_filter TEXT NOT NULL DEFAULT 'all',
    total_recipients INTEGER NOT NULL DEFAULT 0,
    sent_count INTEGER NOT NULL DEFAULT 0,
    delivered_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    skipped_opt_out_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('draft','scheduled','sending','completed','cancelled','paused')),
    scheduled_at TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS whatsapp_campaign_recipients (
    id TEXT PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES whatsapp_campaigns(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL,
    phone TEXT NOT NULL,
    member_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','delivered','read','failed','skipped_opt_out','cancelled')),
    wamid TEXT,
    error_message TEXT,
    sent_at TEXT
  );
  CREATE TABLE IF NOT EXISTS whatsapp_webhook_events (
    event_hash TEXT PRIMARY KEY,
    payload_type TEXT NOT NULL,
    processed_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS contact_enquiries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    gym_name TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at BIGINT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS guardian_verifications (
    id TEXT PRIMARY KEY,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    minor_name TEXT NOT NULL,
    guardian_email TEXT NOT NULL DEFAULT '',
    guardian_phone TEXT NOT NULL DEFAULT '',
    otp_hash TEXT NOT NULL,
    verification_token_hash TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at BIGINT NOT NULL,
    verified_at TEXT,
    consumed_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_users_gym ON users(gym_id, active);
  CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS idx_invites_expiry ON invites(expires_at);
  CREATE INDEX IF NOT EXISTS idx_google_oauth_expiry ON google_oauth_states(expires_at);
  CREATE INDEX IF NOT EXISTS idx_audit_gym_date ON audit_events(gym_id, created_at);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_gym_email_lower ON users(gym_id, lower(email));
  CREATE INDEX IF NOT EXISTS idx_webauthn_user ON webauthn_credentials(user_id);
  CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_exp ON webauthn_challenges(expires_at);
  CREATE INDEX IF NOT EXISTS idx_devices_gym ON biometric_devices(gym_id);
  CREATE INDEX IF NOT EXISTS idx_device_events_device ON device_attendance_events(device_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_wa_messages_gym_phone ON whatsapp_messages(gym_id, phone, created_at);
  CREATE INDEX IF NOT EXISTS idx_wa_messages_wamid ON whatsapp_messages(wamid);
  CREATE INDEX IF NOT EXISTS idx_wa_campaigns_gym ON whatsapp_campaigns(gym_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_guardian_verif_token ON guardian_verifications(verification_token_hash);
`;

function postgresPlaceholders(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function parsePostgresHost(connectionString) {
  try {
    return new URL(connectionString).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function stripSslModeParam(connectionString) {
  try {
    const parsed = new URL(connectionString);
    if (parsed.searchParams.has("sslmode")) {
      parsed.searchParams.delete("sslmode");
      return parsed.toString();
    }
    return connectionString;
  } catch {
    return connectionString;
  }
}

function resolveCaCertificate(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (trimmed.includes("BEGIN CERTIFICATE")) {
    return trimmed.replace(/\\n/g, "\n");
  }
  try {
    const decoded = Buffer.from(trimmed, "base64").toString("utf8");
    if (decoded.includes("BEGIN CERTIFICATE")) return decoded;
  } catch {
    // Fall through to file path
  }
  return readFileSync(resolve(projectDirectory, trimmed), "utf8");
}

function createPostgresDatabase(connectionString) {
  const explicitVerify =
    /[?&]sslmode=(verify-ca|verify-full)\b/i.test(connectionString) ||
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === "true";
  const wantsSsl =
    Boolean(process.env.DATABASE_SSL_CA) ||
    process.env.DATABASE_SSL === "true" ||
    /[?&]sslmode=(require|verify-ca|verify-full)\b/i.test(connectionString);
  const host = parsePostgresHost(connectionString);
  const isSupabaseManagedHost = host.endsWith(".supabase.co") || host.endsWith(".pooler.supabase.com");

  const poolOptions = {
    connectionString: wantsSsl ? stripSslModeParam(connectionString) : connectionString,
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };

  if (process.env.DATABASE_SSL_CA) {
    poolOptions.ssl = {
      ca: resolveCaCertificate(process.env.DATABASE_SSL_CA),
      rejectUnauthorized: true,
    };
  } else if (wantsSsl) {
    const explicitlyRelaxed = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === "false";
    const useRelaxedTls = !explicitVerify && (explicitlyRelaxed || isSupabaseManagedHost);
    poolOptions.ssl = { rejectUnauthorized: !useRelaxedTls };
    if (useRelaxedTls && isSupabaseManagedHost && !explicitlyRelaxed) {
      console.warn(
        "Postgres TLS note: connected to Supabase with encrypted TLS without CA pinning. Set DATABASE_SSL_CA to Supabase's Root CA certificate for strict verification.",
      );
    }
  }

  const pool = new Pool(poolOptions);
  const clientForQuery = () => transactionContext.getStore() || pool;
  return {
    kind: "postgres",
    async initialize() {
      try {
        await pool.query(postgresSchema);
      } catch (err) {
        if (err?.code === "SELF_SIGNED_CERT_IN_CHAIN" || /self-signed certificate/i.test(String(err?.message || ""))) {
          err.message += " — Set DATABASE_SSL_CA to your provider's root CA certificate (recommended), or set DATABASE_SSL_REJECT_UNAUTHORIZED=false for encrypted TLS with private-CA poolers.";
        }
        throw err;
      }
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS allowed_tabs TEXT");
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT");
      await pool.query("ALTER TABLE invites ADD COLUMN IF NOT EXISTS allowed_tabs TEXT");
      await pool.query("DELETE FROM google_oauth_states WHERE expires_at<=$1", [Date.now()]);
      await pool.query("DELETE FROM webauthn_challenges WHERE expires_at<=$1", [Date.now()]);
    },
    prepare(sql) {
      const statement = postgresPlaceholders(sql);
      return {
        async get(...values) {
          const result = await clientForQuery().query(statement, values);
          return result.rows[0];
        },
        async all(...values) {
          const result = await clientForQuery().query(statement, values);
          return result.rows;
        },
        async run(...values) {
          const result = await clientForQuery().query(statement, values);
          return { changes: result.rowCount };
        },
      };
    },
    async exec(sql) {
      await clientForQuery().query(sql);
    },
    async transaction(callback) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await transactionContext.run(client, callback);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

function createSqliteDatabase(dataDirectory) {
  mkdirSync(dataDirectory, { recursive: true });
  const sqlite = new DatabaseSync(resolve(dataDirectory, "black-demon-fitness.sqlite"), { timeout: 5000 });
  let transactionTail = Promise.resolve();
  let activeTransaction = null;
  const withTransactionGate = (operation) => {
    if (transactionContext.getStore() === sqlite) return operation();
    return activeTransaction ? activeTransaction.then(operation) : operation();
  };
  return {
    kind: "sqlite",
    initialize() {
      sqlite.exec(sqliteSchema);
      const userCols = sqlite.prepare("PRAGMA table_info(users)").all().map((column) => column.name);
      if (!userCols.includes("google_sub")) sqlite.exec("ALTER TABLE users ADD COLUMN google_sub TEXT");
      if (!userCols.includes("allowed_tabs")) sqlite.exec("ALTER TABLE users ADD COLUMN allowed_tabs TEXT");
      if (!userCols.includes("phone")) sqlite.exec("ALTER TABLE users ADD COLUMN phone TEXT");
      const inviteCols = sqlite.prepare("PRAGMA table_info(invites)").all().map((column) => column.name);
      if (!inviteCols.includes("allowed_tabs")) sqlite.exec("ALTER TABLE invites ADD COLUMN allowed_tabs TEXT");
      sqlite.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_gym_email_lower ON users(gym_id, lower(email));
      `);
      sqlite.prepare("DELETE FROM google_oauth_states WHERE expires_at<=?").run(Date.now());
      sqlite.prepare("DELETE FROM webauthn_challenges WHERE expires_at<=?").run(Date.now());
    },
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        get: (...values) => withTransactionGate(() => statement.get(...values)),
        all: (...values) => withTransactionGate(() => statement.all(...values)),
        run: (...values) => withTransactionGate(() => statement.run(...values)),
      };
    },
    exec(sql) {
      return sqlite.exec(sql);
    },
    async transaction(callback) {
      const previous = transactionTail;
      let release;
      transactionTail = new Promise((resolvePromise) => { release = resolvePromise; });
      await previous;
      let finish;
      activeTransaction = new Promise((resolvePromise) => { finish = resolvePromise; });
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const result = await transactionContext.run(sqlite, callback);
        sqlite.exec("COMMIT");
        return result;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      } finally {
        activeTransaction = null;
        finish();
        release();
      }
    },
    close() {
      sqlite.close();
    },
  };
}

export function createDatabase({ dataDirectory, forcePostgres = false }) {
  if ((forcePostgres || process.env.NODE_ENV !== "test") && process.env.DATABASE_URL) {
    return createPostgresDatabase(process.env.DATABASE_URL);
  }
  if (forcePostgres) throw new Error("Set DATABASE_URL in .env before migrating to PostgreSQL.");
  return createSqliteDatabase(dataDirectory);
}
