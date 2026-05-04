-- CreateEnum
CREATE TYPE "DataSourceKind" AS ENUM ('METABASE', 'GATEWAY', 'SETTLEMENT', 'TRANSACTION', 'CUSTOM');
CREATE TYPE "UploadStatus" AS ENUM ('PENDING', 'PARSING', 'PARSED', 'FAILED');
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'RETRYING');
CREATE TYPE "MetricUnit" AS ENUM ('PERCENT', 'COUNT', 'CURRENCY', 'RATIO', 'CUSTOM');
CREATE TYPE "AlertSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "AlertState" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "firstName" TEXT,
    "lastName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "permissions" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

CREATE TABLE "RoleAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,

    CONSTRAINT "RoleAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RoleAssignment_userId_roleId_key" ON "RoleAssignment"("userId", "roleId");
CREATE INDEX "RoleAssignment_userId_idx" ON "RoleAssignment"("userId");

CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

CREATE TABLE "DataSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "DataSourceKind" NOT NULL,
    "configJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "DataSource_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DataSource_kind_idx" ON "DataSource"("kind");
CREATE INDEX "DataSource_deletedAt_idx" ON "DataSource"("deletedAt");

CREATE TABLE "DataDictionaryEntry" (
    "id" TEXT NOT NULL,
    "dataSourceId" TEXT NOT NULL,
    "columnName" TEXT NOT NULL,
    "dataType" TEXT NOT NULL,
    "description" TEXT,
    "exampleValues" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "metabaseNotes" TEXT,
    "gatewayNotes" TEXT,
    "usedByMetricIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "DataDictionaryEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DataDictionaryEntry_dataSourceId_columnName_key" ON "DataDictionaryEntry"("dataSourceId", "columnName");
CREATE INDEX "DataDictionaryEntry_dataSourceId_idx" ON "DataDictionaryEntry"("dataSourceId");

CREATE TABLE "FileUpload" (
    "id" TEXT NOT NULL,
    "dataSourceId" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "status" "UploadStatus" NOT NULL DEFAULT 'PENDING',
    "errorJson" JSONB,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "FileUpload_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FileUpload_status_createdAt_idx" ON "FileUpload"("status", "createdAt");
CREATE INDEX "FileUpload_dataSourceId_idx" ON "FileUpload"("dataSourceId");

CREATE TABLE "AnalysisMethodology" (
    "id" TEXT NOT NULL,
    "metricKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "rationale" TEXT,
    "currentVersionId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "AnalysisMethodology_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnalysisMethodology_currentVersionId_key" ON "AnalysisMethodology"("currentVersionId");
CREATE INDEX "AnalysisMethodology_metricKey_isActive_idx" ON "AnalysisMethodology"("metricKey", "isActive");
CREATE INDEX "AnalysisMethodology_deletedAt_idx" ON "AnalysisMethodology"("deletedAt");

CREATE TABLE "AnalysisVersion" (
    "id" TEXT NOT NULL,
    "methodologyId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "calculationLogic" TEXT,
    "formula" TEXT,
    "inputColumnsJson" JSONB,
    "exclusionsJson" JSONB,
    "thresholdsJson" JSONB,
    "examplesJson" JSONB,
    "notes" TEXT,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalysisVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnalysisVersion_methodologyId_version_key" ON "AnalysisVersion"("methodologyId", "version");
CREATE INDEX "AnalysisVersion_methodologyId_idx" ON "AnalysisVersion"("methodologyId");

CREATE TABLE "MetricDefinition" (
    "id" TEXT NOT NULL,
    "methodologyId" TEXT NOT NULL,
    "metricKey" TEXT NOT NULL,
    "aggregationJson" JSONB NOT NULL,
    "filtersJson" JSONB,
    "groupByJson" JSONB,
    "outputUnit" "MetricUnit" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "MetricDefinition_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MetricDefinition_metricKey_isActive_idx" ON "MetricDefinition"("metricKey", "isActive");
CREATE INDEX "MetricDefinition_methodologyId_idx" ON "MetricDefinition"("methodologyId");

CREATE TABLE "MetricResult" (
    "id" TEXT NOT NULL,
    "metricDefinitionId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "dimensionsJson" JSONB,
    "value" DOUBLE PRECISION NOT NULL,
    "sourceUploadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetricResult_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MetricResult_metricDefinitionId_periodStart_idx" ON "MetricResult"("metricDefinitionId", "periodStart");
CREATE INDEX "MetricResult_periodStart_idx" ON "MetricResult"("periodStart");

CREATE TABLE "JobRun" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "payloadJson" JSONB,
    "resultJson" JSONB,
    "error" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "JobRun_status_createdAt_idx" ON "JobRun"("status", "createdAt");
CREATE INDEX "JobRun_queue_idx" ON "JobRun"("queue");

CREATE TABLE "AIInsight" (
    "id" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "contextJson" JSONB,
    "summary" TEXT NOT NULL,
    "keyTrend" TEXT,
    "anomalies" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "actions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confidence" DOUBLE PRECISION,
    "followUps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "model" TEXT,
    "latencyMs" INTEGER,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIInsight_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AIInsight_createdAt_idx" ON "AIInsight"("createdAt");

CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "metricDefinitionId" TEXT NOT NULL,
    "rule" TEXT NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "state" "AlertState" NOT NULL DEFAULT 'OPEN',
    "triggeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Alert_state_severity_idx" ON "Alert"("state", "severity");
CREATE INDEX "Alert_metricDefinitionId_idx" ON "Alert"("metricDefinitionId");

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payloadJson" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "diffJson" JSONB,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "RoleAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "RoleAssignment_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DataDictionaryEntry" ADD CONSTRAINT "DataDictionaryEntry_dataSourceId_fkey" FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FileUpload" ADD CONSTRAINT "FileUpload_dataSourceId_fkey" FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FileUpload" ADD CONSTRAINT "FileUpload_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AnalysisVersion" ADD CONSTRAINT "AnalysisVersion_methodologyId_fkey" FOREIGN KEY ("methodologyId") REFERENCES "AnalysisMethodology"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnalysisVersion" ADD CONSTRAINT "AnalysisVersion_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AnalysisMethodology" ADD CONSTRAINT "AnalysisMethodology_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "AnalysisVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MetricDefinition" ADD CONSTRAINT "MetricDefinition_methodologyId_fkey" FOREIGN KEY ("methodologyId") REFERENCES "AnalysisMethodology"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MetricResult" ADD CONSTRAINT "MetricResult_metricDefinitionId_fkey" FOREIGN KEY ("metricDefinitionId") REFERENCES "MetricDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MetricResult" ADD CONSTRAINT "MetricResult_sourceUploadId_fkey" FOREIGN KEY ("sourceUploadId") REFERENCES "FileUpload"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Alert" ADD CONSTRAINT "Alert_metricDefinitionId_fkey" FOREIGN KEY ("metricDefinitionId") REFERENCES "MetricDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
