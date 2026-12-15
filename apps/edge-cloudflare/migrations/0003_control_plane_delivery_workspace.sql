-- The workspace a delivery belongs to.
--
-- The worker records which workspace a delivery was made for, so the list
-- of the deliveries can be narrowed to one workspace. Without the column
-- the list was of every workspace — so a caller of one workspace read the
-- whole body of the deliveries of every other workspace.
--
-- A migration that has been applied is never changed, so the column comes
-- with a migration of its own.
ALTER TABLE webhook_deliveries ADD COLUMN workspace_id TEXT NOT NULL DEFAULT '';
