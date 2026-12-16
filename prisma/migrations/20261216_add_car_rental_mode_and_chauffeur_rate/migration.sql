-- Add per-vehicle rental mode ('self_drive' | 'chauffeur' | 'both') and optional daily chauffeur rate override
ALTER TABLE `tbl_cars`
  ADD COLUMN `rental_mode` VARCHAR(30) NOT NULL DEFAULT 'both',
  ADD COLUMN `chauffeur_rate_per_day` DECIMAL(10, 2) NULL;
