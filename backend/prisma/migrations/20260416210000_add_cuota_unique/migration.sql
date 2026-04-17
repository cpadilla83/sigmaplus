-- AlterTable: Add unique constraint to CuotaAmortizacion
CREATE UNIQUE INDEX "CuotaAmortizacion_creditoId_numero_key" ON "CuotaAmortizacion"("creditoId", "numero");
