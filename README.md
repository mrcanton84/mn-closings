# Minnesota School Closings Map

**Live map:** https://mrcanton84.github.io/mn-closings/

An "official-unofficial" map of school closings, late starts and planned days off for every public school district in Minnesota. Each district is drawn with its real boundary. It's a passion project, made for fun. Always confirm with your school district.

## How it works

1. A Google Apps Script (`Code.gs`), attached to a Google Sheet, reads the closings lists from FOX 9 and WCCO every 5 minutes. If they disagree about a district, the more serious status is shown.
2. It matches each listed name to a district and works out which day the notice is for.
3. It adds planned days off from published school calendars, lists pasted in from other sources, and any corrections entered by hand in the Sheet.
4. It keeps a closing on the map until midnight, even after the stations clear their lists, and saves a record of each day.
5. The page (`index.html`, hosted on GitHub Pages) asks the script for the result and colors the map. An open page updates every 5 minutes.

## Colors

| Color | Meaning |
|---|---|
| Red | Closed |
| Purple | E-learning day |
| Yellow | Late start |
| Orange | Early dismissal |
| Blue | Activities canceled |
| Dark gray | Other notice |
| Slate blue | Planned day off |
| Off-white | No alert reported. This does **not** mean school is on. |

If closings can't be loaded, or the data is more than 45 minutes old, the page says so.

## Sources

- **Closings:** [FOX 9](https://www.fox9.com/school-closings) and [WCCO](https://www.cbsnews.com/minnesota/school-closings/). Click a district to see which one listed it. Other news sources are sometimes added by hand.
- **District boundaries:** Minnesota Department of Education, through the Metropolitan Council's public map service
- **Planned days off:** [minnesotaschoolcalendar.com](https://www.minnesotaschoolcalendar.com/) and district calendars. About 200 of the 329 districts are covered.

This project isn't affiliated with any of these sources or with any school district.

## Known limits

- A district only appears if it reports to FOX 9 or WCCO, or is added by hand. Districts far from the Twin Cities may report only to local stations.
- Only public school districts are drawn on the map. Other places the stations list may appear beside it.
- If a notice has no date and first appears after noon, the map assumes it's for the next school day and says so.

## Files

- `index.html`: the page.
- `Code.gs`: a copy of the script for reference. The working version runs in Google Apps Script, so changing the copy here doesn't change the map.
- To run your own: put `Code.gs` in a Google Sheet's Apps Script project, run `setup`, deploy it as a web app, then put that link in `SCRIPT_URL` in `index.html`.
