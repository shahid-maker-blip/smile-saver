<img src="assets/smile-saver-logo.png" alt="Smile Saver Dental Clinic" width="320">

# Smile Saver Dental Clinic

> ### ⏳ Waiting for the doctor to choose the domain
> The website is built. It will go live once the clinic picks its domain name.

![Front page](docs/front-page.png)

Plain HTML, CSS and JavaScript. No build step. The database, logins and picture storage run on Supabase.

Until `js/config.js` is filled in, the site runs in preview mode: sample content, no passwords, everything saved in one browser only.

## Put it live

1. **Supabase**: create a new project. Open SQL Editor, paste all of `supabase/schema.sql`, press Run. Run it once only.
2. **Keys**: in Supabase open Settings > API. Copy the Project URL and the `anon` public key into `js/config.js`. Never use the `service_role` key.
3. **GitHub and Vercel**: push this folder to a new repo, then import it in Vercel. Framework: Other. Leave the build command empty.
4. **Login links**: in Supabase open Authentication > URL Configuration and set Site URL to your Vercel address. When the domain is connected, change Site URL to the domain.
5. **Doctor accounts**: each doctor signs up on the site as a new patient and opens the link in their email. Then run this in the SQL Editor with their real emails:

```sql
select make_doctor('ali-email@example.com', 'ali');
select make_doctor('sami-email@example.com', 'sami');
```

6. **First login as a doctor**: fill in Clinic details, schedules, qualifications and photos. The live site starts with no contact details.

Supabase's built-in email sender is limited. Before real patients sign up, add your own SMTP sender under Authentication > Emails.

## Files

- `index.html`: every section and its original text
- `styles.css`: design and animations
- `js/store.js`: reading and saving (preview and live)
- `js/app.js`: front page and booking
- `js/portal.js`: find my booking, patient account, doctor account
- `supabase/schema.sql`: tables, booking rules and who can see or change what (new database)
- `supabase/upgrade.sql`: only for a database made with an earlier `schema.sql`
- `assets/`: pictures and logo (`smile-saver-logo.png` and others are transparent)

## WhatsApp

Confirm on WhatsApp opens WhatsApp with the message ready, addressed to the number the patient gave. The doctor presses Send. Sending with no tap at all needs the paid WhatsApp Business API and a small server function.
