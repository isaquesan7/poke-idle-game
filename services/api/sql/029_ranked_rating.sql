-- Candidate only; requires SQL028 and explicit reviewed activation.
CREATE TABLE game_ranked_standings (
 season varchar(7) NOT NULL CHECK(season ~ '^[0-9]{4}-[0-9]{2}$'),
 account_id uuid NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
 rating integer NOT NULL DEFAULT 1000 CHECK(rating BETWEEN 0 AND 1000000),
 wins integer NOT NULL DEFAULT 0 CHECK(wins>=0),
 losses integer NOT NULL DEFAULT 0 CHECK(losses>=0),
 draws integer NOT NULL DEFAULT 0 CHECK(draws>=0),
 PRIMARY KEY(season,account_id)
);
CREATE INDEX game_ranked_ladder ON game_ranked_standings(season,rating DESC,wins DESC,account_id);
ALTER TABLE game_ranked_matches ADD COLUMN season varchar(7),
 ADD COLUMN challenger_delta integer,
 ADD COLUMN defender_delta integer,
 ADD COLUMN challenger_rating integer,
 ADD COLUMN defender_rating integer,
 ADD CONSTRAINT ranked_rating_settlement CHECK (
 (season IS NULL AND challenger_delta IS NULL AND defender_delta IS NULL AND challenger_rating IS NULL AND defender_rating IS NULL)
 OR (season IS NOT NULL AND challenger_delta IS NOT NULL AND defender_delta IS NOT NULL
 AND challenger_rating IS NOT NULL AND defender_rating IS NOT NULL
 AND challenger_delta+defender_delta=0 AND challenger_rating BETWEEN 0 AND 1000000 AND defender_rating BETWEEN 0 AND 1000000));
