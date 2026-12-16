ALTER TABLE `Vehicle`
ADD COLUMN `movementVersion` INTEGER NOT NULL DEFAULT 0;

ALTER TABLE `BorderOperation`
ADD COLUMN `movementSequence` INTEGER NOT NULL DEFAULT 0;

WITH `orderedOperations` AS (
  SELECT
    `id`,
    ROW_NUMBER() OVER (PARTITION BY `vehicleId` ORDER BY `createdAt` ASC, `id` ASC) AS `sequence`
  FROM `BorderOperation`
)
UPDATE `BorderOperation` AS operation
INNER JOIN `orderedOperations` AS ordered ON operation.`id` = ordered.`id`
SET operation.`movementSequence` = ordered.`sequence`;

UPDATE `Vehicle` AS vehicle
INNER JOIN (
  SELECT `vehicleId`, MAX(`movementSequence`) AS `lastSequence`
  FROM `BorderOperation`
  GROUP BY `vehicleId`
) AS sequence ON vehicle.`id` = sequence.`vehicleId`
SET vehicle.`movementVersion` = sequence.`lastSequence`;

ALTER TABLE `BorderOperation`
MODIFY COLUMN `movementSequence` INTEGER NOT NULL;

CREATE UNIQUE INDEX `BorderOperation_vehicleId_movementSequence_key`
ON `BorderOperation`(`vehicleId`, `movementSequence`);
