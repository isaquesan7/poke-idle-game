-- Candidate only. Explicit activation after integration review.
CREATE TABLE game_ranked_matches (
 id uuid PRIMARY KEY,
 challenger_id uuid NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
 defender_id uuid NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
 action_id varchar(96) NOT NULL,
 challenger_name varchar(32) NOT NULL,
 defender_name varchar(32) NOT NULL,
 challenger_revision bigint NOT NULL CHECK(challenger_revision>=0),
 defender_revision bigint NOT NULL CHECK(defender_revision>=0),
 revenge_of uuid UNIQUE REFERENCES game_ranked_matches(id) ON DELETE CASCADE,
 outcome text NOT NULL CHECK(outcome IN ('win','loss','draw')),
 replay jsonb NOT NULL CHECK(jsonb_typeof(replay)='object'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 defender_read_at timestamptz,
 UNIQUE(challenger_id,action_id),
 CHECK(challenger_id<>defender_id),
 CHECK(revenge_of IS NULL OR revenge_of<>id)
);
CREATE INDEX game_ranked_challenger_history ON game_ranked_matches(challenger_id,created_at DESC,id DESC);
CREATE INDEX game_ranked_defender_history ON game_ranked_matches(defender_id,created_at DESC,id DESC);
CREATE INDEX game_ranked_unread ON game_ranked_matches(defender_id,created_at DESC) WHERE defender_read_at IS NULL;
