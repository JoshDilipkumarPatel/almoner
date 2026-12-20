-- CreateTable
CREATE TABLE "AgentSpendRule" (
    "id" TEXT NOT NULL,
    "agentRowId" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "monthlyCapCents" INTEGER NOT NULL,
    "perCallCapCents" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentSpendRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Agent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "apiKeyHash" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "monthlyStipendCents" INTEGER,

    CONSTRAINT "Agent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vendor" (
    "userId" TEXT,
    "normalizedName" TEXT,
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "paymentEndpoint" TEXT NOT NULL,
    "dailyCap" INTEGER NOT NULL,
    "perCallCap" INTEGER NOT NULL,
    "allowTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "denyTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Authorization" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "amountUnits" INTEGER NOT NULL,
    "amountCents" INTEGER,
    "idempotencyKey" TEXT,
    "remainingUnits" BIGINT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "decision" TEXT NOT NULL DEFAULT 'allow',
    "purpose" TEXT,
    "status" TEXT NOT NULL DEFAULT 'authorized',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Authorization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PageEvent" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentExecution" (
    "id" TEXT NOT NULL,
    "providerPaymentId" TEXT NOT NULL,
    "settlementId" TEXT NOT NULL,
    "authorizationId" TEXT,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "vendor" TEXT NOT NULL,
    "amountUnits" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "provider" TEXT NOT NULL DEFAULT 'sandbox',
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "failureReason" TEXT,
    "refundId" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "reconciledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuickstartStepEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "agentId" TEXT NOT NULL,
    "email" TEXT,
    "step" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuickstartStepEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Wallet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "agentRowId" TEXT,
    "frozen" BOOLEAN NOT NULL DEFAULT false,
    "dailyCapCents" INTEGER NOT NULL,
    "perCallCapCents" INTEGER NOT NULL,
    "perToolCapCents" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletTransaction" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "ts" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amountUSDCents" INTEGER NOT NULL,
    "vendorName" TEXT NOT NULL,

    CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "kind" TEXT NOT NULL,
    "amountUnits" INTEGER NOT NULL,
    "tool" TEXT NOT NULL,
    "purpose" TEXT,
    "reason" TEXT,
    "authorizationId" TEXT,
    "settlementId" TEXT,
    "policy" JSONB NOT NULL,
    "previousHash" TEXT,
    "hash" TEXT NOT NULL,
    "signature" TEXT,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookEndpoint" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "signingKey" TEXT NOT NULL,
    "events" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebhookEndpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookDelivery" (
    "id" TEXT NOT NULL,
    "endpointId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "httpStatus" INTEGER,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),

    CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AgentSpendRule_agentRowId_idx" ON "AgentSpendRule"("agentRowId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentSpendRule_agentRowId_toolName_key" ON "AgentSpendRule"("agentRowId", "toolName");

-- CreateIndex
CREATE UNIQUE INDEX "Agent_agentId_key" ON "Agent"("agentId");

-- CreateIndex
CREATE INDEX "Agent_userId_idx" ON "Agent"("userId");

-- CreateIndex
CREATE INDEX "Agent_userId_createdAt_idx" ON "Agent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Vendor_name_idx" ON "Vendor"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Vendor_userId_normalizedName_key" ON "Vendor"("userId", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "Authorization_token_key" ON "Authorization"("token");

-- CreateIndex
CREATE INDEX "Authorization_agentId_createdAt_idx" ON "Authorization"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "Authorization_agentId_tool_createdAt_idx" ON "Authorization"("agentId", "tool", "createdAt");

-- CreateIndex
CREATE INDEX "Authorization_userId_createdAt_idx" ON "Authorization"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Authorization_status_expiresAt_idx" ON "Authorization"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Authorization_agentId_idempotencyKey_key" ON "Authorization"("agentId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "PageEvent_kind_createdAt_idx" ON "PageEvent"("kind", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentExecution_providerPaymentId_key" ON "PaymentExecution"("providerPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentExecution_settlementId_key" ON "PaymentExecution"("settlementId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentExecution_refundId_key" ON "PaymentExecution"("refundId");

-- CreateIndex
CREATE INDEX "PaymentExecution_userId_createdAt_idx" ON "PaymentExecution"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentExecution_agentId_createdAt_idx" ON "PaymentExecution"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentExecution_status_createdAt_idx" ON "PaymentExecution"("status", "createdAt");

-- CreateIndex
CREATE INDEX "QuickstartStepEvent_userId_step_createdAt_idx" ON "QuickstartStepEvent"("userId", "step", "createdAt");

-- CreateIndex
CREATE INDEX "QuickstartStepEvent_agentId_step_createdAt_idx" ON "QuickstartStepEvent"("agentId", "step", "createdAt");

-- CreateIndex
CREATE INDEX "QuickstartStepEvent_email_step_createdAt_idx" ON "QuickstartStepEvent"("email", "step", "createdAt");

-- CreateIndex
CREATE INDEX "QuickstartStepEvent_createdAt_idx" ON "QuickstartStepEvent"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_agentId_key" ON "Wallet"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_agentRowId_key" ON "Wallet"("agentRowId");

-- CreateIndex
CREATE INDEX "Wallet_userId_idx" ON "Wallet"("userId");

-- CreateIndex
CREATE INDEX "WalletTransaction_walletId_ts_idx" ON "WalletTransaction"("walletId", "ts");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_settlementId_key" ON "LedgerEntry"("settlementId");

-- CreateIndex
CREATE INDEX "LedgerEntry_userId_agentId_sequence_idx" ON "LedgerEntry"("userId", "agentId", "sequence");

-- CreateIndex
CREATE INDEX "LedgerEntry_userId_kind_createdAt_idx" ON "LedgerEntry"("userId", "kind", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_walletId_sequence_key" ON "LedgerEntry"("walletId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_authorizationId_kind_key" ON "LedgerEntry"("authorizationId", "kind");

-- CreateIndex
CREATE INDEX "WebhookEndpoint_userId_active_idx" ON "WebhookEndpoint"("userId", "active");

-- CreateIndex
CREATE INDEX "WebhookDelivery_endpointId_createdAt_idx" ON "WebhookDelivery"("endpointId", "createdAt");

-- CreateIndex
CREATE INDEX "WebhookDelivery_status_createdAt_idx" ON "WebhookDelivery"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_agentRowId_fkey" FOREIGN KEY ("agentRowId") REFERENCES "Agent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "WebhookEndpoint"("id") ON DELETE CASCADE ON UPDATE CASCADE;
