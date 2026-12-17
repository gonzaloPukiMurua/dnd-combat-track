-- Fase C, tramo C2: hechizos asignados al personaje. Solo crea una tabla: no toca datos.
-- CreateTable
CREATE TABLE "CharacterSpell" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "spellId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CharacterSpell_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CharacterSpell_spellId_idx" ON "CharacterSpell"("spellId");

-- CreateIndex
CREATE UNIQUE INDEX "CharacterSpell_templateId_spellId_key" ON "CharacterSpell"("templateId", "spellId");

-- AddForeignKey
ALTER TABLE "CharacterSpell" ADD CONSTRAINT "CharacterSpell_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CharacterTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterSpell" ADD CONSTRAINT "CharacterSpell_spellId_fkey" FOREIGN KEY ("spellId") REFERENCES "Spell"("id") ON DELETE CASCADE ON UPDATE CASCADE;

