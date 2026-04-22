-- AlterTable
ALTER TABLE "Cliente" ADD COLUMN "direccion" TEXT,
                      ADD COLUMN "email" TEXT;

-- AlterTable
ALTER TABLE "SolicitudPEV" ADD COLUMN "email"                    TEXT,
                           ADD COLUMN "consentimientoAceptado"   BOOLEAN NOT NULL DEFAULT false,
                           ADD COLUMN "consentimientoTs"         TIMESTAMP(3),
                           ADD COLUMN "verificacionTier"         TEXT,
                           ADD COLUMN "resultadoValidaciones"    JSONB,
                           ADD COLUMN "verificacionesDisparadas" JSONB;
