CREATE TABLE "OwnerInvitationDraft" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shopName" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "cancelledBy" TEXT,
    "state" TEXT NOT NULL DEFAULT 'DRAFT',
    "authUserId" TEXT,
    "requestedAt" TIMESTAMP(3),
    "requestedBy" TEXT,
    "firstOwnerLoginAt" TIMESTAMP(3),
    CONSTRAINT "OwnerInvitationDraft_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OwnerInvitationDraft_authUserId_key" ON "OwnerInvitationDraft"("authUserId");
CREATE INDEX "OwnerInvitationDraft_email_idx" ON "OwnerInvitationDraft"("email");
CREATE INDEX "OwnerInvitationDraft_createdAt_idx" ON "OwnerInvitationDraft"("createdAt");
CREATE UNIQUE INDEX "owner_invitation_active_email_key" ON "OwnerInvitationDraft"("email") WHERE "cancelledAt" IS NULL;
CREATE TABLE "OwnerAccessAudit" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OwnerAccessAudit_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OwnerAccessAudit_ownerUserId_createdAt_idx" ON "OwnerAccessAudit"("ownerUserId", "createdAt");
