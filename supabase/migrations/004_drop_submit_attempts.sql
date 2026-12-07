-- Migration 004: remove IP rate limiting
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run more than once: "if exists" makes it do nothing the second time.
--
-- Migration 002 added submit_attempts to limit saves per IP address. That
-- was a bad fit: on campus Wi-Fi a whole hostel shares one IP, so after an
-- exam real students would get blocked. The API now uses Cloudflare
-- Turnstile (a bot check) instead, so this table isn't used any more.
-- Dropping the table also drops its index.

drop table if exists public.submit_attempts;
