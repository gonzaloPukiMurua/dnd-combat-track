-- Fase C, tramo C3: armas del personaje y armadura/escudo equipados. Solo agrega una tabla y dos columnas opcionales: no toca datos.
-- AlterTable
ALTER TABLE "CharacterTemplate" ADD COLUMN     "armorId" TEXT,
ADD COLUMN     "shieldId" TEXT;

-- CreateTable
CREATE TABLE "CharacterWeapon" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "weaponId" TEXT NOT NULL,
    "proficient" BOOLEAN NOT NULL DEFAULT true,
    "actionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CharacterWeapon_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CharacterWeapon_actionId_key" ON "CharacterWeapon"("actionId");

-- CreateIndex
CREATE INDEX "CharacterWeapon_weaponId_idx" ON "CharacterWeapon"("weaponId");

-- CreateIndex
CREATE UNIQUE INDEX "CharacterWeapon_templateId_weaponId_key" ON "CharacterWeapon"("templateId", "weaponId");

-- AddForeignKey
ALTER TABLE "CharacterWeapon" ADD CONSTRAINT "CharacterWeapon_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CharacterTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterWeapon" ADD CONSTRAINT "CharacterWeapon_weaponId_fkey" FOREIGN KEY ("weaponId") REFERENCES "Weapon"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterWeapon" ADD CONSTRAINT "CharacterWeapon_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "TemplateAction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterTemplate" ADD CONSTRAINT "CharacterTemplate_armorId_fkey" FOREIGN KEY ("armorId") REFERENCES "Armor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CharacterTemplate" ADD CONSTRAINT "CharacterTemplate_shieldId_fkey" FOREIGN KEY ("shieldId") REFERENCES "Armor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

