-- Migration: Harden RLS policies and anon grants on public.words
-- Closes unauthorized anonymous INSERT access to global library words (user_id IS NULL)

ALTER TABLE public.words ENABLE ROW LEVEL SECURITY;

-- 1. Remove permissive global insert policy
DROP POLICY IF EXISTS "Allow public insert of global library words" ON public.words;

-- 2. Enforce strict ownership on authenticated user mutations
DROP POLICY IF EXISTS "Users can modify their own words" ON public.words;
CREATE POLICY "Users can modify their own words" ON public.words
    FOR ALL TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 3. Restrict anon role strictly to read-only access
REVOKE INSERT, UPDATE, DELETE ON public.words FROM anon;
GRANT SELECT ON public.words TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.words TO authenticated;
GRANT ALL ON public.words TO service_role;
