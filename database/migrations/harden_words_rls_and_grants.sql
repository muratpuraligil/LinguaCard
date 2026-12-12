-- Migration: Harden RLS policies and anon grants on public.words
-- Closes unauthorized anonymous INSERT/mutation access and tightens UPDATE WITH CHECK

ALTER TABLE public.words ENABLE ROW LEVEL SECURITY;

-- 1. Remove permissive global insert policy
DROP POLICY IF EXISTS "Allow public insert of global library words" ON public.words;

-- 2. Ensure public read of global library words exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'words' AND policyname = 'Allow public read of global library words'
    ) THEN
        CREATE POLICY "Allow public read of global library words" ON public.words
            FOR SELECT USING (user_id IS NULL);
    END IF;
END $$;

-- 3. Tighten UPDATE policy so authenticated users cannot reassign user_id to NULL or another user
DROP POLICY IF EXISTS "Users can update their own words" ON public.words;
CREATE POLICY "Users can update their own words" ON public.words
    FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 4. Enforce strict ownership on authenticated user mutations
DROP POLICY IF EXISTS "Users can modify their own words" ON public.words;
CREATE POLICY "Users can modify their own words" ON public.words
    FOR ALL TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 5. Restrict anon role strictly to read-only access
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.words FROM anon;
GRANT SELECT ON public.words TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.words TO authenticated;
GRANT ALL ON public.words TO service_role;
