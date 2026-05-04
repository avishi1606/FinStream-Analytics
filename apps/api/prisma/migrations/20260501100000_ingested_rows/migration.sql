-- CreateTable
CREATE TABLE "IngestedRow" (
    "id" TEXT NOT NULL,
    "fileUploadId" TEXT NOT NULL,
    "dataSourceId" TEXT NOT NULL,
    "rowIndex" INTEGER NOT NULL,
    "dataJson" JSONB NOT NULL,
    "eventDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IngestedRow_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IngestedRow_dataSourceId_eventDate_idx" ON "IngestedRow"("dataSourceId", "eventDate");
CREATE INDEX "IngestedRow_fileUploadId_idx" ON "IngestedRow"("fileUploadId");

ALTER TABLE "IngestedRow" ADD CONSTRAINT "IngestedRow_fileUploadId_fkey"
  FOREIGN KEY ("fileUploadId") REFERENCES "FileUpload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IngestedRow" ADD CONSTRAINT "IngestedRow_dataSourceId_fkey"
  FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
