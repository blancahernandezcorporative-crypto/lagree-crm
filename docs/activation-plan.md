# Activation plan

Two segments that work in the CRM and one specified journey trigger. Nothing is sent: the CRM produces the audience and defines how to tell whether it worked. Figures are those of the data as of 09/12/2026 and recompute themselves in **Segments**.

A rule common to all of them: **consent is not an optional filter**. The database always excludes anyone who has not given it, and a channel is only used if its address is valid.

## Segment 1 · Trial, no purchase (14+ days) → conversion

| | |
|---|---|
| **Condition in the data** | Requested a trial class more than 14 days ago and has never bought a pack |
| **Action** | Conversion sequence. The only audience in the studio where a discount is justified: they have not paid anything yet |
| **Saved rule** | `{"trial_no_purchase_days": 14, "exclude_pending_review": true, "holdout": "exclude"}` |
| **Size** | 71 people meet the condition → 52 with consent → 45 with no pending duplicates → **34 to send** and **11 in the control group** |

The funnel is already a finding: **19 of 71 leads (27%) cannot be contacted** because they did not tick the box on the form.

## Segment 2 · Pack almost used up (≤ 2 classes) → renewal

| | |
|---|---|
| **Condition in the data** | Has a valid pack with 2 classes or fewer left |
| **Action** | Renewal reminder at the right moment, at their usual class time. No discount: they have already decided to keep coming |
| **Saved rule** | `{"max_classes_remaining": 2}` |
| **Size** | 6 people meet the condition → **3 with consent** |

It is small because it is a one-day snapshot. The rule runs daily, and every day the people who have just used up classes enter it. It is the easiest revenue in the CRM: nobody needs convincing.

## Journey trigger · from trial class to first pack

| | |
|---|---|
| **Event that starts it** | 14 days pass since the person requested a trial class without buying any pack |
| **Who enters** | Leads with consent and a valid channel (segment 1) |
| **Who is excluded** | Anyone who buys a pack (they leave the journey at that moment); anyone without consent; anyone with a possible duplicate not yet reviewed (they might already be a client under another email); anyone who received this journey in the last 90 days |
| **Messages** | Day 14: reminder of their trial class and class times at their preferred hour. Day 21: a single discount on a first 5-class pack. Day 28: end. Anyone who neither opens nor buys is suppressed for 90 days |
| **Control group** | 20% of the people who enter receive nothing. They are chosen in a fixed way by `contact_id` (remainder of dividing by 5 equals 0), so a person never switches group between sends. In the CRM: "Exclude the control group" gives the send list and "Control group only" gives the comparison list |
| **How we know it worked** | Conversion to a first pack within the next 30 days: group that receives vs control group. If the difference does not pay for the discount, the discount goes and only the reminder stays |

**Honest limitation:** with 34 people and 11 in control, a single batch will not give a reliable difference. Several weeks of entries are needed before concluding anything.

## Other audiences prepared in the CRM

- **Café yes, classes never** (cross-sell): 67 people meet the condition, but **only 7 have consent**. Before any campaign, consent has to be asked for at the till.
- **Lapsed clients, 90+ days** (win-back with a defined stop).
- **Best clients, spend ≥ €600** (no discount: priority access to class times).
