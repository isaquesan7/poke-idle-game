-- Candidate only; requires reviewed activation after SQL029.
CREATE TABLE game_ranked_reward_claims (
 season varchar(7) NOT NULL,
 account_id uuid NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
 coins integer NOT NULL CHECK(coins>0),
 fragments integer NOT NULL CHECK(fragments>0),
 claimed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(season,account_id),
 FOREIGN KEY(season,account_id) REFERENCES game_ranked_standings(season,account_id) ON DELETE CASCADE
);
