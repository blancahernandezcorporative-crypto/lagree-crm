# AI use log

**Tool:** Claude (Anthropic), in chat. The AI wrote almost all of the code, the SQL and the drafts of these documents, and guided me step by step through the deployment (GitHub, Vercel and Supabase). I made the business decisions and the rules about what a customer is, and I checked the results on the live site at every step.

## What I asked for and worked first time

- The app structure, the Vercel deployment and the tables, starting from the padel-club model in the brief.
- The cleaning functions (email, mobile, name and dates), on the condition that they return empty instead of guessing.
- The invented data, with defects injected on purpose and the exact list of which and how many. When it was loaded on the site, the numbers matched that list: exactly the 12 duplicate bookings and 8 duplicate tickets were discarded.

## What went wrong and how it was caught

1. **The "same email → same person" rule.** The guide suggested merging automatically when the email matches, and the starting schema did not allow two people to share an email. When the AI asked me whether a couple booking with the same email was one person or two, I answered two, and that each of them should book separately. With that answer, the guide's rule no longer worked: it would have merged the 8 couples in my data. We changed the rule (same email with different mobiles goes to review) and removed that constraint. **This is the decision that carries the most weight in the project.**

2. **The data did not have the defect it claimed to have.** The AI said it had injected 10 people with two emails and the same mobile, but when the rule ran only 1 appeared. The AI itself caught it by comparing the count with its own defect list: almost all of them stopped coming before changing email. It was fixed and now all 10 appear.

3. **Missing database permissions.** Pressing "Load data" returned *permission denied*. New Supabase projects do not grant automatic access to tables, and the AI had not anticipated it. Permissions were granted to the server side only, never to the public.

4. **The export sent out more data than needed.** I exported the segment CSV and, on review, some rows with channel "email" also carried the mobile. The AI spotted it. Now there is a single channel per person and only its address.

5. **A name without accents.** "Begona Sanchez Pastor" appeared in the segment list. The AI pointed out that the CRM took the name from the first system where the person appeared, even if it was badly typed. Now it prefers the booking-app name. Begoña still appears without the accent because she only exists in the trial form and typed it that way, and the CRM does not invent data.

6. **Dates depended on the clock.** The AI realised that, with fixed data, every passing day would expire packs and empty the segments before marking. Now "today" is the date of the latest data point (09/12/2026).

7. **The rebuild button lacked permission.** Pressing it returned *must be owner of sequence*. Nothing was lost because the whole operation rolled back, and it was fixed with a small SQL change.

8. **Chrome's translator changed the code.** Copying the SQL from a translated page pasted "DEVUELVE texto" instead of "returns text", and it failed. Since then I copy with GitHub's copy button, which copies the original.

9. **A mistake of mine.** I misspelled the two variable names in Vercel ("SUPBASE" instead of "SUPABASE") and the site could not connect. We found it by looking at the list of variables.

## What I decided

- The business: a Lagree studio with a café, and its three data sources.
- Dropping subscriptions and keeping only class packs, because it was simpler.
- That a couple with the same email are two people.
- That two different mobiles, with no other data in common, are not merged.
- The main audience: people who requested a trial class more than 14 days ago and did not buy.
- Accepting the AI's proposal that giving a mobile at the till to collect points is not permission to send marketing (Spanish Law 34/2002, LSSI, art. 21).
- In the review queue, merging Eva Mora: she requested the trial 23 days before signing up in the app, and the client record had no trial of its own.

## One thing I now understand that I did not before

Having someone's mobile number does not mean you can write to them. The studio has the mobile of almost every café customer, because they give it to collect loyalty points, but almost half of the base (95 of 205 people) cannot be contacted because they never gave permission to receive messages. Before building any campaign, the first job of a CRM is to know who you are actually allowed to talk to.
