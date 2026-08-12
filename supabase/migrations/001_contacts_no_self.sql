ALTER TABLE public.contacts ADD CONSTRAINT contacts_requester_addressee_check CHECK (requester_id <> addressee_id);
