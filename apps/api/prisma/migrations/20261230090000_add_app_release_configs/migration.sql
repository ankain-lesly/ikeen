-- CreateTable
CREATE TABLE "app_release_configs" (
    "platform" VARCHAR(20) NOT NULL,
    "activeVersion" VARCHAR(50),
    "minRequiredVersion" VARCHAR(50),
    "mandatory" BOOLEAN NOT NULL DEFAULT false,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_release_configs_pkey" PRIMARY KEY ("platform")
);
