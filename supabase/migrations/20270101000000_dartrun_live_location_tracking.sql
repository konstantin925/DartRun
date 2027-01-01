-- DartRun live driver location fields.
-- Applied to the production Supabase project before this migration file was recorded.
ALTER TABLE public.dartrun_test_orders
  ADD COLUMN IF NOT EXISTS driver_status text NOT NULL DEFAULT 'waiting',
  ADD COLUMN IF NOT EXISTS driver_lat double precision,
  ADD COLUMN IF NOT EXISTS driver_lng double precision,
  ADD COLUMN IF NOT EXISTS driver_accuracy_m double precision,
  ADD COLUMN IF NOT EXISTS driver_location_at timestamptz;

UPDATE public.dartrun_test_orders
SET driver_status = 'accepted'
WHERE accepted_at IS NOT NULL AND driver_status = 'waiting';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dartrun_driver_status_check' AND conrelid = 'public.dartrun_test_orders'::regclass) THEN
    ALTER TABLE public.dartrun_test_orders ADD CONSTRAINT dartrun_driver_status_check
      CHECK (driver_status IN ('waiting', 'accepted', 'enroute', 'delivered'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dartrun_driver_lat_check' AND conrelid = 'public.dartrun_test_orders'::regclass) THEN
    ALTER TABLE public.dartrun_test_orders ADD CONSTRAINT dartrun_driver_lat_check
      CHECK (driver_lat IS NULL OR driver_lat BETWEEN -90 AND 90);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dartrun_driver_lng_check' AND conrelid = 'public.dartrun_test_orders'::regclass) THEN
    ALTER TABLE public.dartrun_test_orders ADD CONSTRAINT dartrun_driver_lng_check
      CHECK (driver_lng IS NULL OR driver_lng BETWEEN -180 AND 180);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dartrun_driver_accuracy_check' AND conrelid = 'public.dartrun_test_orders'::regclass) THEN
    ALTER TABLE public.dartrun_test_orders ADD CONSTRAINT dartrun_driver_accuracy_check
      CHECK (driver_accuracy_m IS NULL OR driver_accuracy_m BETWEEN 0 AND 5000);
  END IF;
END $$;
