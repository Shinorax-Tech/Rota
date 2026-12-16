-- Null means the owner has not yet configured admission capacity.
ALTER TABLE households ADD COLUMN member_limit INTEGER CHECK (member_limit IS NULL OR member_limit BETWEEN 2 AND 1000);
