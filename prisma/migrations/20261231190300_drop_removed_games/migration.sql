-- Destructive migration: remove game_sessions rows, tables, and enums for
-- trivia-tower, puzzle-run, brain-teasers, cipher-lab, and riddle-room.

-- Remove historical game session records for the dropped games.
DELETE FROM "game_sessions"
WHERE "game_id" IN (
  'trivia-tower',
  'puzzle-run',
  'brain-teasers',
  'cipher-lab',
  'riddle-room'
);

-- Drop Trivia Tower tables
DROP TABLE IF EXISTS "trivia_answers";
DROP TABLE IF EXISTS "trivia_runs";
DROP TABLE IF EXISTS "trivia_questions";

-- Drop Puzzle Run tables
DROP TABLE IF EXISTS "puzzle_run_attempts";
DROP TABLE IF EXISTS "puzzle_run_day_puzzles";
DROP TABLE IF EXISTS "puzzle_run_days";
DROP TABLE IF EXISTS "puzzle_run_puzzles";

-- Drop Brain Teasers tables
DROP TABLE IF EXISTS "brain_teaser_attempts";
DROP TABLE IF EXISTS "brain_teaser_day_entries";
DROP TABLE IF EXISTS "brain_teaser_days";
DROP TABLE IF EXISTS "brain_teasers";

-- Drop Cipher Lab tables
DROP TABLE IF EXISTS "cipher_attempts";
DROP TABLE IF EXISTS "cipher_challenges";

-- Drop Riddle Room tables
DROP TABLE IF EXISTS "riddle_attempts";
DROP TABLE IF EXISTS "riddle_room_members";
DROP TABLE IF EXISTS "riddle_rooms";
DROP TABLE IF EXISTS "riddle_bundle_clues";
DROP TABLE IF EXISTS "riddle_bundles";
DROP TABLE IF EXISTS "riddle_clues";

-- Drop enums
DROP TYPE IF EXISTS "TriviaDifficulty";
DROP TYPE IF EXISTS "TriviaRunStatus";
DROP TYPE IF EXISTS "PuzzleDifficulty";
DROP TYPE IF EXISTS "BrainTeaserDifficulty";
DROP TYPE IF EXISTS "CipherType";
DROP TYPE IF EXISTS "CipherDifficulty";
DROP TYPE IF EXISTS "RiddleDifficulty";
DROP TYPE IF EXISTS "RiddleRoomStatus";
