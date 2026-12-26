-- Takes private and useless-for-testing rows out of a restored copy of nba-kb, before the test copies use it (docs/test-copies.md). NEVER run it on nba-kb itself.
DELETE FROM chat_users;
DELETE FROM auth_tries;
DELETE FROM login_attempts;
DELETE FROM oauth_tokens;
DELETE FROM oauth_codes;
DELETE FROM oauth_clients;
DELETE FROM chat_runs;
DELETE FROM usage_log;
DELETE FROM usage_answers;
DELETE FROM taste_runs;
DELETE FROM taste_packs;
