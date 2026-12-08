# Supabase setup

## Fresh project
1. In the Supabase dashboard, open **SQL editor** and run each file in `migrations/` in order (`0001` → `0010`).
2. Run `seed.sql` to load mock data for testing. It is safe to run more than once.

## Project that already has the original tables
Run any migrations it hasn't had yet, in order. A project that already has `0005` needs only
`migrations/0006_execution.sql`, `migrations/0007_instagram_cache.sql`, `migrations/0008_talent_lists.sql`, `migrations/0009_audience.sql` and `migrations/0010_instagram_login.sql` (deliverables, content review, brand sharing, payouts, invoices and the
private `deliverables` storage bucket; `0008` adds creator lists, `0009` audience demographics and benchmarks, `0010` Instagram Login connections), then `seed.sql`. `0006` is safe to run more than once.

With the Supabase CLI linked to the project, `supabase db push` applies the migrations and
`supabase db reset` (local only) applies migrations plus `seed.sql`.

## Test accounts (password for all: `VigorTest123!`)

| Email | What it opens |
| --- | --- |
| `admin@vigor.test` | Super admin + Vigor Marketing owner: admin screening, CRM, cockpit |
| `screener@vigor.test` | HR screener: admin screening queue |
| `manager@vigor.test` | Campaign manager in the agency CRM |
| `scout@vigor.test` | Read-only scout in the agency CRM |
| `aanyaeats@creators.test` | Approved Gold creator with briefs, a confirmed booking and stats |
| `zoyagrwm@creators.test` | Creator still in screening |
| `arjunlaughs@creators.test` | Pending creator (shows up in the screening queue) |
| `djdevm@creators.test` | Approved Platinum event talent (DJ) |
| `brand@vigor.test` | Brand admin for Brewhouse: brand portal with a shared shortlist, a draft to review and a report |

Every seeded creator follows the pattern `<handle without dots>@creators.test`.

The seed includes 12 talent (approved, pending, screening, rejected, suspended), 9 Instagram
accounts with six months of snapshots and recent posts, 3 campaigns, 5 briefs (open, draft,
closed), 14 pipeline entries across every stage, CRM notes and 4 brand enquiries. It also seeds
one brand workspace linked to a campaign, a shortlist shared with that brand, deliverables in review
and live with metrics, two creator payouts (one paid) and two invoices.

To remove the mock data later, delete the `@vigor.test` and `@creators.test` users under
**Authentication → Users**; their profiles, talent rows and pipeline entries go with them. The seeded campaigns, briefs and enquiries stay and can be deleted from the Table editor.

## Audience estimates

`0009_audience.sql` stores verified Instagram insights and vendor estimates (`audience_demographics`)
and benchmark scores (`audience_benchmarks`). Creators without insights get an estimate learned from
those who have them (`lib/audience/model.ts`). Once 10+ creators have verified insights, run
`npm run audience:benchmark` quarterly: it scores the model (leave-one-out) and any vendor against
verified numbers and saves the result, which sets the ± margins shown in the app.

## Instagram Login (verified insights)

`0010_instagram_login.sql` adds `instagram_connections`: one connected Instagram professional
account per creator, with its token encrypted by the app. Setup:

1. In the Meta App Dashboard, add the **Instagram** product and choose *API setup with Instagram login*.
2. Under *Business login settings*, add the OAuth redirect URI `<site>/api/instagram/callback`, the
   Deauthorize callback `<site>/api/instagram/deauthorize` and the Data deletion request URL
   `<site>/api/instagram/data-deletion`.
3. Request `instagram_business_basic` and `instagram_business_manage_insights`. Until Meta's app
   review grants Advanced Access, only accounts added as testers in the dashboard can connect.
4. Set `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_TOKEN_KEY` and `CRON_SECRET` on Vercel.

Creators connect from **Profile > Audience**. Their follower demographics land in
`audience_demographics` as `instagram_insights` (Verified), and a daily job (`vercel.json`) refreshes
tokens before their 60 days run out and re-reads the insights. Disconnecting, removing the app in
Instagram, or a data deletion request deletes the connection and its insights.
