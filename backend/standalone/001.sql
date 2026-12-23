CREATE SCHEMA desk;
SET search_path=desk;
CREATE TABLE version (n integer PRIMARY KEY);
INSERT INTO version VALUES(1);
CREATE TABLE accounts(
 id uuid PRIMARY KEY, login text UNIQUE NOT NULL, verifier text NOT NULL,
 role text NOT NULL CHECK(role IN ('Employee','Manager','Finance','Administrator')),
 enabled boolean NOT NULL DEFAULT true, dept text NOT NULL, manager uuid REFERENCES accounts DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE sessions(token text PRIMARY KEY, person uuid REFERENCES accounts NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE departments(id text PRIMARY KEY,budget integer NOT NULL CHECK(budget>=0),finance uuid NOT NULL REFERENCES accounts);
CREATE TABLE policies(id uuid PRIMARY KEY,dept text REFERENCES departments NOT NULL,rev integer DEFAULT 1 NOT NULL, data jsonb NOT NULL);
CREATE UNIQUE INDEX policy_name ON policies(dept,lower(data->>'name'));
CREATE TABLE trips(id uuid PRIMARY KEY,owner_id uuid NOT NULL REFERENCES accounts, dept text NOT NULL REFERENCES departments,
 destination text NOT NULL,purpose text NOT NULL,starts date NOT NULL,ends date NOT NULL,amount integer NOT NULL CHECK(amount>0),
 status text NOT NULL DEFAULT 'Draft',version integer NOT NULL DEFAULT 0,rev integer NOT NULL DEFAULT 1,snapshot jsonb,updated timestamptz DEFAULT now(),CHECK(ends>=starts));
CREATE TABLE expenses(id uuid PRIMARY KEY,trip uuid NOT NULL REFERENCES trips,label text NOT NULL,amount integer NOT NULL CHECK(amount>0),receipt text);
CREATE INDEX expense_parent ON expenses(trip);
CREATE TABLE tasks(id uuid PRIMARY KEY,trip uuid NOT NULL REFERENCES trips,version integer NOT NULL,
 stage text NOT NULL CHECK(stage IN ('Manager','Finance')),assignee uuid NOT NULL REFERENCES accounts,
 outcome text CHECK(outcome IN ('Approve','Reject','Return')),note text,decided timestamptz,UNIQUE(trip,version,stage));
CREATE INDEX assigned ON tasks(assignee) WHERE outcome IS NULL;
CREATE TABLE audit(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),at timestamptz DEFAULT clock_timestamp(),actor uuid REFERENCES accounts,
 kind text NOT NULL,subject uuid,detail jsonb NOT NULL);
CREATE TABLE replay(actor uuid REFERENCES accounts, key text, digest text NOT NULL,result jsonb NOT NULL,PRIMARY KEY(actor,key));
CREATE TABLE outbox(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),recipient uuid NOT NULL REFERENCES accounts,event uuid NOT NULL REFERENCES audit,
 body text NOT NULL,state text DEFAULT 'pending',failures integer DEFAULT 0,due timestamptz DEFAULT now(),UNIQUE(recipient,event));
CREATE TABLE inbox(id uuid PRIMARY KEY REFERENCES outbox,recipient uuid NOT NULL REFERENCES accounts,body text NOT NULL,delivered timestamptz DEFAULT now());
REVOKE ALL ON SCHEMA desk FROM PUBLIC;
