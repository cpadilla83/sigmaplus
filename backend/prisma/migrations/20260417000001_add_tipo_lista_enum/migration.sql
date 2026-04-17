-- CreateEnum
CREATE TYPE "TipoLista" AS ENUM ('INTERNA', 'OFAC', 'UIAF');

-- AlterTable: add updatedAt to ListaNegra
ALTER TABLE "ListaNegra" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable: change lista column from TEXT to TipoLista enum
ALTER TABLE "ListaNegra" ALTER COLUMN "lista" TYPE "TipoLista" USING "lista"::"TipoLista";
