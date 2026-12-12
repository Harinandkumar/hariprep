# Current affairs pages

One file per day: `YYYY-MM-DD.json`. The site reads this folder at startup; adding a file and pushing is all it takes to publish a day.

## Rules for a day's page

1. Only facts you have read in a source, in full. Never a headline alone, never a summary site's paraphrase of a wire copy you did not open.
2. Every item carries the source name, the source URL and the date the source published it. The page prints all three, so a wrong item can be checked.
3. Eight to ten items, spread across categories: national, a state story, international, economy, science or health, defence, awards, sports.
4. Each item in English and Hindi. Hindi is a translation of the English line, not a second version with extra facts.
5. If a later report corrects an earlier one, use the corrected fact.
6. If fewer than eight items can be verified, publish what is verified. The page prints the count; never pad with unverified items.
7. Never write a fact you cannot point at in a source. A blank page is survivable; an invented one is not.
8. Quiz questions come from the day's own items, five of them, with the answer and a one-line reason.

## Shape

```json
{
 "date": "YYYY-MM-DD",
 "updated": "YYYY-MM-DDTHH:MM:SS+05:30",
 "items": [
  {"id":"ca-YYYYMMDD-1","cat":{"en":"...","hi":"..."},"en":"...","hi":"...",
   "src":{"name":"...","url":"https://...","date":"YYYY-MM-DD"}}
 ],
 "quiz": [
  {"q":{"en":"...","hi":"..."},"opts":{"en":["...","...","...","..."],"hi":["..."]},
   "ans":0,"why":{"en":"...","hi":"..."}}
 ]
}
```

## Sources that have worked

- The Hindu Morning Digest (published around 6:30am IST, one page with the day's main stories)
- PTI highlights bulletins (midday and evening)
- Akashvani / News On AIR (government broadcaster, good for sports and official events)
- PIB releases for scheme, appointment and award items

## Adding a day

1. Add the JSON file.
2. Check the page locally: `/current-affairs` shows the newest file, `/current-affairs/<date>` the day, `/current-affairs/archive` the list.
3. Push. The site redeploys and the new day is the front page of the section.
