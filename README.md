# Hazmat Catalog Scanner

Drop in a Shopify or WooCommerce product export and see which products may be hazmat to ship.

**Live:** https://tegarradty.github.io/hazmat-catalog-scanner/

USPS charges a [$50 fee per commercial package](https://support.goshippo.com/hc/en-us/articles/15969609312539-How-to-Ship-HAZMAT-with-USPS) with undeclared or mislabelled hazmat. Many small stores sell perfume, nail polish or battery products without knowing the rules apply to them.

## What it does

1. Reads titles, types, categories, tags, options and descriptions from the CSV.
2. Sorts each product into one of four groups:
   - **Likely regulated**: usually hazmat when shipped.
   - **Needs a check**: depends on the formula, container or battery.
   - **Not enough text**: only a title, and nothing in it matched.
   - **No match**: nothing matched. This is not a clearance.
3. Shows the text it matched, the usual hazard class and UN number, and what to ask the supplier.
4. Exports a CSV report and an SDS request email.

The catalog is read in the browser and is not uploaded or stored.

## Limits

This is a screening aid, not a hazmat classification. The Safety Data Sheet (Section 14) and the carrier decide. The term list has not been reviewed by a certified hazmat specialist, and it covers English text only.

## Measured results

"First run" means the scanner had not been adjusted for those titles yet.

| Test | First run | After fixes |
|---|---|---|
| Real store titles, set 1: hazard products flagged | 20 of 29 | 29 of 29 |
| Real store titles, set 2: hazard products flagged | 3 of 14, other 11 sent to "Not enough text" | 13 of 14 |
| Tricky titles and files, round 1: problems | 63 of 110 | 0 |
| Tricky titles, round 2: problems | 11 of 100 | 0 |
| Tricky titles, round 3: problems | 1 of 90 | 0 |

About 2,000 public Amazon and Walmart listings with descriptions were also scanned and the flags read by hand. After fixes, 51 were marked "Likely regulated" and 73 "Needs a check". By our reading, about 10 of the 51 are wrong or doubtful. Unflagged listings were searched for hazard words and the misses found were fixed. Those listings were used to improve the scanner, so expect somewhat worse results on a new store. The listings are not included in this repository.

## Credits

The Archivo typeface is by The Archivo Project Authors, under the SIL Open Font License (`public/font/LICENSE.txt`).

## Run it

Needs Node.js 22 or newer. There is nothing to install.

```
npm test
npm start        # http://localhost:3002
npm run build    # writes docs/ for GitHub Pages
npm run measure
```
