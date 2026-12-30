-- Takes private and useless-for-testing rows out of a restored copy of nba-kb, before the test copies use it (docs/test-copies.md). NEVER run it on nba-kb itself.
DELETE FROM chat_users;
DELETE FROM auth_tries;
DELETE FROM login_attempts;
DROP TABLE IF EXISTS apps;
DROP TABLE IF EXISTS test_keys;
DELETE FROM oauth_tokens;
DELETE FROM oauth_codes;
DELETE FROM oauth_clients;
DELETE FROM chat_runs;
DELETE FROM usage_log;
DELETE FROM usage_answers;
DELETE FROM taste_runs;
DELETE FROM taste_packs;
DROP TABLE IF EXISTS alert_phones; -- the addresses and keys that let the site ring a phone
DROP TABLE IF EXISTS alerts_sent;
DROP TABLE IF EXISTS alert_open;
DROP TABLE IF EXISTS push_keys;
