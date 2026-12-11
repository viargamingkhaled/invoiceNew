-- CreateTable
CREATE TABLE "StatusSubscriber" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StatusSubscriber_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StatusSubscriber_email_key" ON "StatusSubscriber"("email");

-- CreateIndex
CREATE INDEX "StatusSubscriber_ipHash_createdAt_idx" ON "StatusSubscriber"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "StatusSubscriber_createdAt_idx" ON "StatusSubscriber"("createdAt");
