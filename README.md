# Warehouse Slotting Lab

Find where each item should sit so pickers walk less. Runs in the browser. No install, no account, no API key.

- Puts busy items close to the pack station while respecting location size
- Move list with the biggest savings first, showing what sits in each destination now
- Estimates feet walked, hours and labor cost saved
- Imports CSV or pasted rows, exports the move list, saves projects as JSON

## Run it
Download the folder and open `index.html` in a browser.

## Test it
`node test.js`

## Method
Each pick is counted as a round trip from the pack station: picks × 2 × distance, plus an optional penalty for low or high shelves. The plan is the exact cheapest one-item-per-location assignment (Hungarian algorithm), so it is optimal for this model.

Items with no size count as small. Locations with no size can hold anything.

## Limits
- Real pickers often collect several items per trip, so treat the savings as a comparison, not a promise.
- Does not know item weight, hazard rules or which products must stay apart.
- Up to 250 items and 500 locations. Data stays in your browser unless you save a file. Fonts load from jsDelivr.
