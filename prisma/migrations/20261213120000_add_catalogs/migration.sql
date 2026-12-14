-- Fase C, tramo C1: catálogos de hechizos, armas y armaduras (fase-c-plan.md). Solo crea tablas: no toca datos.
-- CreateTable
CREATE TABLE "Spell" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT,
    "name" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "school" TEXT NOT NULL,
    "castingTime" TEXT NOT NULL,
    "range" TEXT NOT NULL,
    "components" TEXT NOT NULL,
    "duration" TEXT NOT NULL,
    "concentration" BOOLEAN NOT NULL DEFAULT false,
    "ritual" BOOLEAN NOT NULL DEFAULT false,
    "classes" "CharacterClass"[],
    "damage" TEXT,
    "damageType" TEXT,
    "save" TEXT,
    "description" TEXT NOT NULL,
    "cantripUpgrade" TEXT,
    "higherLevels" TEXT,
    "source" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Spell_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Weapon" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "weaponType" TEXT NOT NULL,
    "damage" TEXT NOT NULL,
    "damageType" TEXT NOT NULL,
    "properties" TEXT[],
    "mastery" TEXT,
    "range" TEXT,
    "weight" DOUBLE PRECISION,
    "priceSilver" INTEGER,
    "source" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Weapon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Armor" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT,
    "name" TEXT NOT NULL,
    "armorType" TEXT NOT NULL,
    "baseAc" INTEGER NOT NULL,
    "dexCap" INTEGER,
    "dexApplies" BOOLEAN NOT NULL DEFAULT true,
    "strengthMin" INTEGER,
    "stealthDisadvantage" BOOLEAN NOT NULL DEFAULT false,
    "weight" DOUBLE PRECISION,
    "priceSilver" INTEGER,
    "source" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Armor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Spell_campaignId_idx" ON "Spell"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "Spell_campaignId_name_key" ON "Spell"("campaignId", "name");

-- CreateIndex
CREATE INDEX "Weapon_campaignId_idx" ON "Weapon"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "Weapon_campaignId_name_key" ON "Weapon"("campaignId", "name");

-- CreateIndex
CREATE INDEX "Armor_campaignId_idx" ON "Armor"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "Armor_campaignId_name_key" ON "Armor"("campaignId", "name");

-- AddForeignKey
ALTER TABLE "Spell" ADD CONSTRAINT "Spell_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Weapon" ADD CONSTRAINT "Weapon_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Armor" ADD CONSTRAINT "Armor_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

