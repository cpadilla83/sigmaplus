-- AlterTable
ALTER TABLE "SolicitudPEV" ADD COLUMN     "mockScenario" TEXT NOT NULL DEFAULT 'aprobado',
ADD COLUMN     "resultadoBiometria" JSONB,
ADD COLUMN     "resultadoCedula" JSONB,
ADD COLUMN     "resultadoEquifax" JSONB,
ADD COLUMN     "resultadoFirma" JSONB,
ADD COLUMN     "resultadoListas" JSONB,
ADD COLUMN     "resultadoOtp" JSONB,
ADD COLUMN     "resultadoRecover" JSONB,
ADD COLUMN     "resultadoVerificacion" JSONB;

-- CreateTable
CREATE TABLE "MatrizRiesgo" (
    "id" TEXT NOT NULL,
    "variable" TEXT NOT NULL,
    "umbralBajo" DOUBLE PRECISION NOT NULL,
    "umbralMedio" DOUBLE PRECISION NOT NULL,
    "umbralAlto" DOUBLE PRECISION NOT NULL,
    "descripcion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatrizRiesgo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListaNegra" (
    "id" TEXT NOT NULL,
    "cedula" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "lista" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListaNegra_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MatrizRiesgo_variable_key" ON "MatrizRiesgo"("variable");

-- CreateIndex
CREATE UNIQUE INDEX "ListaNegra_cedula_key" ON "ListaNegra"("cedula");
