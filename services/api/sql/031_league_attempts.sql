-- LIGA06: disposable CI or explicit --league-homologation maintenance only.
-- Never part of default or public release migrations.
CREATE TABLE game_league_attempts (
 id uuid PRIMARY KEY,
 account_id uuid NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
 phase text NOT NULL CHECK (phase IN ('battle','between','defeated','champion','abandoned')),
 state jsonb NOT NULL CHECK (jsonb_typeof(state)='object'),
 last_turn jsonb,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (state ? 'phase' AND state->>'phase'=phase)
);
CREATE UNIQUE INDEX game_league_one_active ON game_league_attempts(account_id)
 WHERE phase IN ('battle','between');
CREATE INDEX game_league_history ON game_league_attempts(account_id,created_at DESC);
