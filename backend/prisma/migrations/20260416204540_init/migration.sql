-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('ANALISTA_PEV', 'JEFE_CARTERA', 'ADMIN');

-- CreateEnum
CREATE TYPE "TipoCliente" AS ENUM ('nuevo', 'reiterativo');

-- CreateEnum
CREATE TYPE "EstadoListas" AS ENUM ('OK', 'BLACKLIST', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "EstadoPEV" AS ENUM ('INICIADA', 'PRECALIFICADA', 'ENROLAMIENTO', 'VERIFICACION', 'APROBADA', 'RECHAZADA', 'DESEMBOLSADA');

-- CreateEnum
CREATE TYPE "EstadoCredito" AS ENUM ('ACTIVO', 'MORA', 'CANCELADO', 'CASTIGADO');

-- CreateEnum
CREATE TYPE "EstadoCuota" AS ENUM ('PENDIENTE', 'PAGADA', 'VENCIDA', 'ACTUAL');

-- CreateEnum
CREATE TYPE "EstadoVerificacion" AS ENUM ('pendiente', 'completa', 'rechazada');

-- CreateEnum
CREATE TYPE "EstadoPago" AS ENUM ('confirmado', 'pendiente', 'reversado');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" "Rol" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" TEXT NOT NULL,
    "cedula" TEXT NOT NULL,
    "nombres" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "edad" INTEGER,
    "nacimiento" TEXT,
    "tipo" "TipoCliente" NOT NULL,
    "profesion" TEXT,
    "empresa" TEXT,
    "ingreso" DOUBLE PRECISION,
    "ciudad" TEXT,
    "celular" TEXT,
    "scoreF" TEXT,
    "scoreSD" INTEGER,
    "scorePago" TEXT,
    "estadoListas" "EstadoListas" NOT NULL DEFAULT 'OK',
    "motivoBloqueo" TEXT,
    "detalleBloqueo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolicitudPEV" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "estado" "EstadoPEV" NOT NULL DEFAULT 'INICIADA',
    "matriz" TEXT,
    "cupoOfertado" DOUBLE PRECISION,
    "plazo" INTEGER,
    "entrada" DOUBLE PRECISION,
    "cuota" DOUBLE PRECISION,
    "tasa" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SolicitudPEV_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Credito" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "solicitudId" TEXT,
    "producto" TEXT NOT NULL,
    "tipo" "TipoCliente" NOT NULL,
    "cupo" DOUBLE PRECISION NOT NULL,
    "entrada" DOUBLE PRECISION NOT NULL,
    "saldo" DOUBLE PRECISION NOT NULL,
    "tasa" DOUBLE PRECISION NOT NULL,
    "plazo" INTEGER NOT NULL,
    "cuota" DOUBLE PRECISION NOT NULL,
    "diasMora" INTEGER NOT NULL DEFAULT 0,
    "estado" "EstadoCredito" NOT NULL DEFAULT 'ACTIVO',
    "verificacion" "EstadoVerificacion" NOT NULL DEFAULT 'completa',
    "desembolso" TIMESTAMP(3) NOT NULL,
    "proxVenc" TIMESTAMP(3) NOT NULL,
    "pagosRealizados" INTEGER NOT NULL DEFAULT 0,
    "profesion" TEXT,
    "empresa" TEXT,
    "ingreso" DOUBLE PRECISION,
    "ciudad" TEXT,
    "celular" TEXT,
    "matriz" TEXT,
    "scoreF" TEXT,
    "scoreSD" INTEGER,
    "scorePago" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Credito_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CuotaAmortizacion" (
    "id" TEXT NOT NULL,
    "creditoId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "capital" DOUBLE PRECISION NOT NULL,
    "interes" DOUBLE PRECISION NOT NULL,
    "cuota" DOUBLE PRECISION NOT NULL,
    "saldo" DOUBLE PRECISION NOT NULL,
    "estado" "EstadoCuota" NOT NULL DEFAULT 'PENDIENTE',
    "fechaVenc" TIMESTAMP(3) NOT NULL,
    "fechaPago" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CuotaAmortizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pago" (
    "id" TEXT NOT NULL,
    "creditoId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "canal" TEXT NOT NULL,
    "estado" "EstadoPago" NOT NULL DEFAULT 'confirmado',
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GestionCobranza" (
    "id" TEXT NOT NULL,
    "creditoId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GestionCobranza_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OTPToken" (
    "id" TEXT NOT NULL,
    "solicitudId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "canal" TEXT NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "usado" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OTPToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificacionDetalle" (
    "id" TEXT NOT NULL,
    "solicitudId" TEXT NOT NULL,
    "tipo" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "resultado" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VerificacionDetalle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationLog" (
    "id" TEXT NOT NULL,
    "adapter" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "request" JSONB,
    "response" JSONB,
    "latencyMs" INTEGER,
    "success" BOOLEAN NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntegrationLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_cedula_key" ON "Cliente"("cedula");

-- CreateIndex
CREATE UNIQUE INDEX "Credito_solicitudId_key" ON "Credito"("solicitudId");

-- CreateIndex
CREATE UNIQUE INDEX "Pago_creditoId_numero_key" ON "Pago"("creditoId", "numero");

-- AddForeignKey
ALTER TABLE "SolicitudPEV" ADD CONSTRAINT "SolicitudPEV_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudPEV" ADD CONSTRAINT "SolicitudPEV_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Credito" ADD CONSTRAINT "Credito_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Credito" ADD CONSTRAINT "Credito_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "SolicitudPEV"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuotaAmortizacion" ADD CONSTRAINT "CuotaAmortizacion_creditoId_fkey" FOREIGN KEY ("creditoId") REFERENCES "Credito"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pago" ADD CONSTRAINT "Pago_creditoId_fkey" FOREIGN KEY ("creditoId") REFERENCES "Credito"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GestionCobranza" ADD CONSTRAINT "GestionCobranza_creditoId_fkey" FOREIGN KEY ("creditoId") REFERENCES "Credito"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GestionCobranza" ADD CONSTRAINT "GestionCobranza_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OTPToken" ADD CONSTRAINT "OTPToken_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "SolicitudPEV"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificacionDetalle" ADD CONSTRAINT "VerificacionDetalle_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "SolicitudPEV"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
