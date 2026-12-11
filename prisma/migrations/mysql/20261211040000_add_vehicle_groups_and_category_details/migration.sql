-- CreateTable
CREATE TABLE `VehicleGroup` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(32) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `VehicleGroup_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Seed initial dynamic group records with stable IDs
INSERT INTO `VehicleGroup` (`id`, `code`, `name`, `description`, `active`, `updatedAt`) VALUES
    ('70000000-0000-4000-8000-000000000001', 'TWO_WHEELERS', 'Two-wheelers', NULL, true, CURRENT_TIMESTAMP(3)),
    ('70000000-0000-4000-8000-000000000002', 'LIGHT_VEHICLES', 'Light vehicles', NULL, true, CURRENT_TIMESTAMP(3)),
    ('70000000-0000-4000-8000-000000000003', 'PASSENGER_TRANSPORT', 'Passenger transport', NULL, true, CURRENT_TIMESTAMP(3)),
    ('70000000-0000-4000-8000-000000000004', 'GOODS_TRANSPORT', 'Goods transport', NULL, true, CURRENT_TIMESTAMP(3)),
    ('70000000-0000-4000-8000-000000000005', 'SPECIAL_VEHICLES', 'Special vehicles', NULL, true, CURRENT_TIMESTAMP(3));

-- Add nullable fields first so existing category rows can be retained and backfilled
ALTER TABLE `VehicleCategory`
    ADD COLUMN `description` TEXT NULL,
    ADD COLUMN `groupId` VARCHAR(191) NULL;

-- Provide an explicit review bucket for existing codes outside the proposed internal catalog
INSERT INTO `VehicleGroup` (`id`, `code`, `name`, `description`, `active`, `updatedAt`)
SELECT '70000000-0000-4000-8000-000000000006', 'LEGACY_UNCLASSIFIED', 'Legacy unclassified',
       'Existing category code needs administrator review and assignment to an appropriate group.', true, CURRENT_TIMESTAMP(3)
FROM DUAL
WHERE EXISTS (
    SELECT 1 FROM `VehicleCategory`
    WHERE UPPER(`code`) NOT IN (
        'MOTO', 'CAR', 'SUV', 'PICKUP', 'MICROBUS', 'MINIBUS', 'BUS',
        'RIGID_TRUCK', 'SEMI_TRAILER', 'FULL_TRAILER', 'TRACTOR', 'SPECIAL'
    )
);

-- Backfill recognized proposed codes and keep all other historical categories in the review group
UPDATE `VehicleCategory` AS category
JOIN `VehicleGroup` AS vehicle_group
  ON vehicle_group.`code` = CASE UPPER(category.`code`)
    WHEN 'MOTO' THEN 'TWO_WHEELERS'
    WHEN 'CAR' THEN 'LIGHT_VEHICLES'
    WHEN 'SUV' THEN 'LIGHT_VEHICLES'
    WHEN 'PICKUP' THEN 'LIGHT_VEHICLES'
    WHEN 'MICROBUS' THEN 'PASSENGER_TRANSPORT'
    WHEN 'MINIBUS' THEN 'PASSENGER_TRANSPORT'
    WHEN 'BUS' THEN 'PASSENGER_TRANSPORT'
    WHEN 'RIGID_TRUCK' THEN 'GOODS_TRANSPORT'
    WHEN 'SEMI_TRAILER' THEN 'GOODS_TRANSPORT'
    WHEN 'FULL_TRAILER' THEN 'GOODS_TRANSPORT'
    WHEN 'TRACTOR' THEN 'SPECIAL_VEHICLES'
    WHEN 'SPECIAL' THEN 'SPECIAL_VEHICLES'
    ELSE 'LEGACY_UNCLASSIFIED'
  END
SET category.`groupId` = vehicle_group.`id`;

-- Enforce the required group relationship after every existing row has a group
ALTER TABLE `VehicleCategory`
    MODIFY COLUMN `groupId` VARCHAR(191) NOT NULL,
    ADD INDEX `VehicleCategory_groupId_active_idx`(`groupId`, `active`),
    ADD CONSTRAINT `VehicleCategory_groupId_fkey`
        FOREIGN KEY (`groupId`) REFERENCES `VehicleGroup`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
