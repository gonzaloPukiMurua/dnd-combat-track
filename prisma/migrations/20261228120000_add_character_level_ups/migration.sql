-- Fase D, tramo D1 (H14): historial de subidas de nivel y mejora de característica. Solo crea un enum y una tabla: no toca datos.
-- CreateEnum
CREATE TYPE "ImprovementStatus" AS ENUM ('PENDING', 'APPLIED', 'RESOLVED_BY_DM');

-- CreateTable
CREATE TABLE "CharacterLevelUp" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "fromLevel" INTEGER NOT NULL,
    "toLevel" INTEGER NOT NULL,
    "hpGained" INTEGER NOT NULL,
    "improvement" "ImprovementStatus",
    "improvementChoice" JSONB,
    "improvementNote" TEXT,
    "improvementAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CharacterLevelUp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CharacterLevelUp_templateId_idx" ON "CharacterLevelUp"("templateId");

-- AddForeignKey
ALTER TABLE "CharacterLevelUp" ADD CONSTRAINT "CharacterLevelUp_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CharacterTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

