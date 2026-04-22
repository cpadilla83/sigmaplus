-- CreateEnum
CREATE TYPE "TipoCredito" AS ENUM ('CUPO_PLAZO', 'LINEA_CREDITO');

-- AlterTable
ALTER TABLE "SolicitudPEV" ADD COLUMN "tipoCredito" "TipoCredito";
