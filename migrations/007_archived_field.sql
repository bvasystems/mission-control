-- Add is_archived column for soft deleting/archiving tasks out of Kanban board
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS is_archived boolean DEFAULT false;
