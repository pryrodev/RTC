ALTER TABLE "Vehicle"
ADD COLUMN "movementVersion" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "BorderOperation"
ADD COLUMN "movementSequence" INTEGER NOT NULL DEFAULT 0;

WITH "orderedOperations" AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "vehicleId" ORDER BY "createdAt" ASC, "id" ASC)::INTEGER AS "sequence"
  FROM "BorderOperation"
)
UPDATE "BorderOperation" AS operation
SET "movementSequence" = ordered."sequence"
FROM "orderedOperations" AS ordered
WHERE operation."id" = ordered."id";

UPDATE "Vehicle" AS vehicle
SET "movementVersion" = COALESCE(sequence."lastSequence", 0)
FROM (
  SELECT "vehicleId", MAX("movementSequence") AS "lastSequence"
  FROM "BorderOperation"
  GROUP BY "vehicleId"
) AS sequence
WHERE vehicle."id" = sequence."vehicleId";

ALTER TABLE "BorderOperation"
ALTER COLUMN "movementSequence" DROP DEFAULT;

CREATE UNIQUE INDEX "BorderOperation_vehicleId_movementSequence_key"
ON "BorderOperation"("vehicleId", "movementSequence");
