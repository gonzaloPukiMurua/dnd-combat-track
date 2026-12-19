-- Fase B (docs/rework/fase-b-plan.md §3): aventuras. Solo crea tipos y tablas nuevas: no toca datos.
-- CreateEnum
CREATE TYPE "AdventureStatus" AS ENUM ('DRAFT', 'PENDING', 'ACTIVE', 'FINISHED');

-- CreateEnum
CREATE TYPE "BlockKind" AS ENUM ('CHECKS', 'DEDUCTION', 'COMBAT');

-- CreateEnum
CREATE TYPE "CheckKind" AS ENUM ('SKILL', 'SAVE');

-- CreateEnum
CREATE TYPE "AttemptKind" AS ENUM ('CHECK', 'DEDUCTION', 'FATIGUE');

-- CreateTable
CREATE TABLE "Adventure" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "status" "AdventureStatus" NOT NULL DEFAULT 'DRAFT',
    "startBlockId" TEXT,
    "currentBlockId" TEXT,
    "activatedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Adventure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdventureBlock" (
    "id" TEXT NOT NULL,
    "adventureId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "BlockKind" NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "scene" TEXT NOT NULL DEFAULT '',
    "clues" TEXT,
    "consequences" TEXT,
    "rewards" TEXT,
    "expectedAnswer" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdventureBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdventureBlockLink" (
    "id" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,

    CONSTRAINT "AdventureBlockLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdventureCheck" (
    "id" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "kind" "CheckKind" NOT NULL,
    "skill" TEXT,
    "ability" TEXT,
    "dc" INTEGER NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AdventureCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdventureBlockEnemy" (
    "id" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "monsterTemplateId" TEXT,
    "templateId" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "optional" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AdventureBlockEnemy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdventurePresence" (
    "id" TEXT NOT NULL,
    "adventureId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdventurePresence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdventureVisit" (
    "id" TEXT NOT NULL,
    "adventureId" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "combatId" TEXT,
    "revealedClues" INTEGER NOT NULL DEFAULT 0,
    "enteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdventureVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdventureAttempt" (
    "id" TEXT NOT NULL,
    "adventureId" TEXT NOT NULL,
    "visitId" TEXT,
    "checkId" TEXT,
    "templateId" TEXT NOT NULL,
    "kind" "AttemptKind" NOT NULL,
    "roll" INTEGER,
    "bonus" INTEGER,
    "total" INTEGER,
    "dc" INTEGER,
    "success" BOOLEAN NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdventureAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Adventure_startBlockId_key" ON "Adventure"("startBlockId");

-- CreateIndex
CREATE UNIQUE INDEX "Adventure_currentBlockId_key" ON "Adventure"("currentBlockId");

-- CreateIndex
CREATE INDEX "Adventure_campaignId_status_idx" ON "Adventure"("campaignId", "status");

-- CreateIndex
CREATE INDEX "AdventureBlock_adventureId_idx" ON "AdventureBlock"("adventureId");

-- CreateIndex
CREATE INDEX "AdventureBlockLink_toId_idx" ON "AdventureBlockLink"("toId");

-- CreateIndex
CREATE UNIQUE INDEX "AdventureBlockLink_fromId_toId_key" ON "AdventureBlockLink"("fromId", "toId");

-- CreateIndex
CREATE INDEX "AdventureCheck_blockId_idx" ON "AdventureCheck"("blockId");

-- CreateIndex
CREATE INDEX "AdventureBlockEnemy_blockId_idx" ON "AdventureBlockEnemy"("blockId");

-- CreateIndex
CREATE UNIQUE INDEX "AdventurePresence_adventureId_templateId_key" ON "AdventurePresence"("adventureId", "templateId");

-- CreateIndex
CREATE UNIQUE INDEX "AdventureVisit_adventureId_order_key" ON "AdventureVisit"("adventureId", "order");

-- CreateIndex
CREATE INDEX "AdventureAttempt_adventureId_idx" ON "AdventureAttempt"("adventureId");

-- AddForeignKey
ALTER TABLE "Adventure" ADD CONSTRAINT "Adventure_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Adventure" ADD CONSTRAINT "Adventure_startBlockId_fkey" FOREIGN KEY ("startBlockId") REFERENCES "AdventureBlock"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Adventure" ADD CONSTRAINT "Adventure_currentBlockId_fkey" FOREIGN KEY ("currentBlockId") REFERENCES "AdventureBlock"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureBlock" ADD CONSTRAINT "AdventureBlock_adventureId_fkey" FOREIGN KEY ("adventureId") REFERENCES "Adventure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureBlockLink" ADD CONSTRAINT "AdventureBlockLink_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "AdventureBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureBlockLink" ADD CONSTRAINT "AdventureBlockLink_toId_fkey" FOREIGN KEY ("toId") REFERENCES "AdventureBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureCheck" ADD CONSTRAINT "AdventureCheck_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "AdventureBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureBlockEnemy" ADD CONSTRAINT "AdventureBlockEnemy_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "AdventureBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureBlockEnemy" ADD CONSTRAINT "AdventureBlockEnemy_monsterTemplateId_fkey" FOREIGN KEY ("monsterTemplateId") REFERENCES "MonsterTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureBlockEnemy" ADD CONSTRAINT "AdventureBlockEnemy_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CharacterTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventurePresence" ADD CONSTRAINT "AdventurePresence_adventureId_fkey" FOREIGN KEY ("adventureId") REFERENCES "Adventure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventurePresence" ADD CONSTRAINT "AdventurePresence_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CharacterTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureVisit" ADD CONSTRAINT "AdventureVisit_adventureId_fkey" FOREIGN KEY ("adventureId") REFERENCES "Adventure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureVisit" ADD CONSTRAINT "AdventureVisit_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "AdventureBlock"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureVisit" ADD CONSTRAINT "AdventureVisit_combatId_fkey" FOREIGN KEY ("combatId") REFERENCES "Combat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureAttempt" ADD CONSTRAINT "AdventureAttempt_adventureId_fkey" FOREIGN KEY ("adventureId") REFERENCES "Adventure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureAttempt" ADD CONSTRAINT "AdventureAttempt_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "AdventureVisit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureAttempt" ADD CONSTRAINT "AdventureAttempt_checkId_fkey" FOREIGN KEY ("checkId") REFERENCES "AdventureCheck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdventureAttempt" ADD CONSTRAINT "AdventureAttempt_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CharacterTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

