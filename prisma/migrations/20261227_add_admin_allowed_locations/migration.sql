-- Add optional hub/location scoping array to administrator accounts
-- NULL = unrestricted global access across all operational hubs
ALTER TABLE `tbl_admin_users`
  ADD COLUMN `allowed_location_ids` JSON NULL AFTER `permissions`;
