-- OAuth 2.1 for the MCP server (public clients, PKCE S256, refresh rotation). Secrets are stored hashed.
CREATE TABLE oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_name TEXT,
  redirect_uris TEXT NOT NULL,           -- JSON array, each checked against the allowlist at registration
  created_at INTEGER NOT NULL
);
CREATE TABLE oauth_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  resource TEXT,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE oauth_tokens (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                    -- access | refresh
  client_id TEXT NOT NULL,
  family TEXT NOT NULL,                  -- one per authorization; reuse of a spent refresh token revokes the family
  expires_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX oauth_tokens_family ON oauth_tokens(family);
CREATE INDEX oauth_tokens_exp ON oauth_tokens(expires_at);
CREATE INDEX oauth_codes_exp ON oauth_codes(expires_at);
