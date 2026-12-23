# Put your site online

This takes about 40 minutes. You do it once. You need three accounts for Phase 1. All three can be opened with your email.

| Account | What it does | Cost |
|---|---|---|
| Supabase | Database, your login, thumbnails | Has a free plan |
| Bunny | Stores and plays your videos | Pay for what you use, card needed. Check bunny.net/pricing |
| Vercel | Puts the website online | Free plan is for personal use. Vercel asks commercial sites to use a paid plan. Check vercel.com/pricing |

Vercel gets the code from GitHub, so you also need a free GitHub account.
Later phases add Resend (email alerts, Phase 5) and Calendly or Cal.com (booking, Phase 4).

Keep a private note open while you do this. You will copy 7 values into it. **Never post the ones marked SECRET anywhere, including in a chat.**

## 1. Supabase

1. Go to supabase.com and create a **New project**. Choose the region closest to most of your clients. Save the database password it gives you.
2. Open **SQL Editor**, choose **New query**. Open the file `supabase/migrations/20261223000001_phase1.sql`, copy everything, paste it and press **Run**. It should say "Success".
3. Open **Authentication**, then the sign-in settings. Turn **off** "Allow new users to sign up". Leave "Confirm email" and "Secure email change" **on**.
4. Open **Authentication > Users > Add user > Create new user**. Enter your email and a password of at least 10 characters. Tick "Auto confirm user".
5. Go back to **SQL Editor**, new query. Paste this with your own email and press **Run**:

   ```sql
   select make_admin('you@example.com');
   ```

6. Open **Authentication > Emails** (email templates):
   - "Reset password": replace the message with everything in `supabase/templates/recovery.html`.
   - "Change email address": replace the message with everything in `supabase/templates/email_change.html`.

   This makes the links work even when you open the email on a different device.
7. Open **Project Settings > API Keys** and copy into your note:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - Publishable key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Secret key → `SUPABASE_SECRET_KEY` (**SECRET**)

## 2. Bunny

1. Go to bunny.net, create an account and add a payment method.
2. Open **Stream > Add Video Library**. Give it a name and choose the storage regions closest to your clients.
3. In the library, open **API** and copy into your note:
   - Video Library ID → `BUNNY_LIBRARY_ID`
   - CDN Hostname (starts with `vz-`) → `BUNNY_CDN_HOSTNAME`
   - API Key → `BUNNY_API_KEY` (**SECRET**)
   - Read-Only API Key → `BUNNY_READONLY_API_KEY` (**SECRET**)
4. In **Encoding**, tick 360p, 720p and 1080p. More sizes use more storage.

You come back to Bunny in step 4.

## 3. Vercel

1. Go to vercel.com and sign up with your GitHub account.
2. Choose **Add New > Project** and pick the repository with this code.
3. Before you press Deploy, open **Environment Variables**. Add the 7 values from your note, using the exact names.
4. Press **Deploy**. After a few minutes you get an address such as `https://your-site.vercel.app`.
5. Add one more variable: `NEXT_PUBLIC_SITE_URL` with that address and no slash at the end. Then open **Deployments** and choose **Redeploy** on the newest one.

## 4. Connect them

Use your real address in place of `your-site.vercel.app`.

1. **Supabase > Authentication > URL Configuration**
   - Site URL: `https://your-site.vercel.app`
   - Redirect URLs, add: `https://your-site.vercel.app/**`
2. **Bunny > your library > Security**: add `your-site.vercel.app` to **Allowed domains**. This stops other websites from using your videos. If you leave "Block direct URL file access" on, this list must not be empty.
3. **Bunny > your library > API > Webhook URL**: `https://your-site.vercel.app/api/webhooks/bunny`

If you add your own domain later, change it in these three places and in `NEXT_PUBLIC_SITE_URL`.

## 5. Check it

Open `https://your-site.vercel.app/admin`, log in and upload a short video.

| If you see | Do this |
|---|---|
| "Connect the database first" | A Supabase value is missing in Vercel. Add it and redeploy. |
| "Bunny refused the API key" | `BUNNY_LIBRARY_ID` and `BUNNY_API_KEY` must come from the same library. |
| The upload finishes but the video does not play | Check Allowed domains in step 4. |
| "Bunny is preparing it" only finishes while the admin is open | Check the webhook URL in step 4 and `BUNNY_READONLY_API_KEY`. |
| No reset email | Look in spam. Supabase's built-in email is limited to a few per hour. Phase 5 replaces it with Resend. |
