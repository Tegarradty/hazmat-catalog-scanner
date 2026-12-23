# Problems expected, and what was done about them

| Problem | What the scanner does |
|---|---|
| A seller reads "no match" as "safe" | The group is never called safe, and the warning is on the page, in the CSV and in the summary |
| A colour name hides a nail polish | Type, tags and description are read. If only a title exists, the product goes to "Not enough text" |
| "Phone case for iPhone" is flagged | Accessories are recognised and listed as ignored |
| "Acetone-free" or "batteries not included" is flagged | Negations are read, but never across a sentence |
| "Contains acetone. Free shipping" is read as "acetone-free" | Fixed and covered by a test |
| Shopify changes its column names | Old and new Shopify headers and WooCommerce headers are accepted. The page says which columns it used |
| "No Chip Nail Polish" is read as "no nail polish" | "No" counts only right before the hazard word |
| "Stylus for iPad" is flagged as an iPad | Compatibility wording and the product category are read |
| "Cognac" boots or "Bourbon" candles are flagged as alcohol | Colour, scent and flavour uses are recognised |
| One strange product stops the scan | It is listed under "Not enough text" and the rest continues |
| The catalog is not in English | A warning is shown |
| A browser mixes old and new files after an update | Every file name carries a version |
| An orders export is chosen by mistake | Refused, with instructions |
| The wrong file is chosen | Excel, empty, broken and binary files each get a clear message |
| A product title contains HTML or a spreadsheet formula | Shown as text on the page and neutralised in the CSV |
| A huge catalog freezes the page | Work is split into batches. Tested in a browser with 5,000 products |
| The catalog leaks | No upload, storage or analytics. The page's security policy blocks connections to other sites |

## Still open

- Tested in Chromium only. Safari and Firefox are untested.
- Bundles and unusual product names can still be missed or flagged by mistake.
- A certified hazmat specialist has not reviewed the term list.
- Quantity limits and carrier exceptions are not checked.
- Text in other languages and text inside images is not read.
