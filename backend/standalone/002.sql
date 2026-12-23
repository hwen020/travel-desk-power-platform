ALTER TABLE accounts ADD COLUMN role_enabled boolean NOT NULL DEFAULT true;
REVOKE UPDATE(enabled) ON accounts FROM td_web;
GRANT UPDATE(role_enabled) ON accounts TO td_web;
ALTER TABLE tasks ADD COLUMN assigned timestamptz;
ALTER TABLE tasks ALTER COLUMN assigned SET DEFAULT now();
UPDATE version SET n=2;
