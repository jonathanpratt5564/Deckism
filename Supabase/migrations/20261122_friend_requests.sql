-- A friendship is a request that has been accepted.  Keeping both states in
-- one table preserves a useful audit trail while making the friends list cheap
-- to load.
CREATE TABLE public.friend_requests (
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  PRIMARY KEY (requester_id, recipient_id),
  CHECK (requester_id <> recipient_id)
);

CREATE INDEX friend_requests_recipient_pending_idx
  ON public.friend_requests(recipient_id, created_at DESC)
  WHERE status = 'pending';
CREATE INDEX friend_requests_requester_pending_idx
  ON public.friend_requests(requester_id, created_at DESC)
  WHERE status = 'pending';

ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;
-- The API uses the service role, but these policies keep direct authenticated
-- access constrained if it is ever added later.
CREATE POLICY friend_requests_read_participants ON public.friend_requests
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IN (requester_id, recipient_id));
