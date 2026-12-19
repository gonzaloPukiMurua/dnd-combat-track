-- Fase C, tramo C4 (D-16): acciones de hechizo. Agrega un valor al enum y columnas opcionales: no toca datos.
-- AlterEnum
ALTER TYPE "ActionKind" ADD VALUE 'SAVE';

-- AlterTable
ALTER TABLE "TemplateAction" ADD COLUMN     "saveAbility" TEXT,
ADD COLUMN     "saveDc" INTEGER,
ADD COLUMN     "slotLevel" INTEGER,
ADD COLUMN     "spellId" TEXT;

-- AddForeignKey
ALTER TABLE "TemplateAction" ADD CONSTRAINT "TemplateAction_spellId_fkey" FOREIGN KEY ("spellId") REFERENCES "Spell"("id") ON DELETE CASCADE ON UPDATE CASCADE;

