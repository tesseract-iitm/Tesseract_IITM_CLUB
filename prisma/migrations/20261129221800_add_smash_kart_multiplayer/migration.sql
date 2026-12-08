-- CreateEnum
CREATE TYPE "SmashKartRaceStatus" AS ENUM ('LOBBY', 'COUNTDOWN', 'RACING', 'FINISHED', 'ABORTED');

-- CreateTable
CREATE TABLE "smash_kart_races" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "host_id" TEXT NOT NULL,
    "status" "SmashKartRaceStatus" NOT NULL DEFAULT 'LOBBY',
    "max_players" INTEGER NOT NULL DEFAULT 8,
    "laps" INTEGER NOT NULL DEFAULT 3,
    "fill_bots" BOOLEAN NOT NULL DEFAULT true,
    "is_public" BOOLEAN NOT NULL DEFAULT true,
    "started_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "smash_kart_races_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "smash_kart_participants" (
    "id" TEXT NOT NULL,
    "race_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "rank" INTEGER,
    "score" INTEGER NOT NULL DEFAULT 0,
    "best_lap_ms" INTEGER,
    "finish_time_ms" INTEGER,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "smash_kart_participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "smash_kart_races_code_key" ON "smash_kart_races"("code");

-- CreateIndex
CREATE INDEX "smash_kart_races_status_is_public_created_at_idx" ON "smash_kart_races"("status", "is_public", "created_at");

-- CreateIndex
CREATE INDEX "smash_kart_participants_race_id_idx" ON "smash_kart_participants"("race_id");

-- CreateIndex
CREATE UNIQUE INDEX "smash_kart_participants_race_id_user_id_key" ON "smash_kart_participants"("race_id", "user_id");

-- AddForeignKey
ALTER TABLE "smash_kart_races" ADD CONSTRAINT "smash_kart_races_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "smash_kart_participants" ADD CONSTRAINT "smash_kart_participants_race_id_fkey" FOREIGN KEY ("race_id") REFERENCES "smash_kart_races"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "smash_kart_participants" ADD CONSTRAINT "smash_kart_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

