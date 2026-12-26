# Warehouse Slotting Lab

Open index.html locally. Start with Load sample warehouse or both CSV templates. Include every occupied location and item, plus any empty locations. Run checks with: node test.js

- Minimize picks x round-trip distance, including an optional low/high shelf penalty. When a rule-following assignment exists, the Hungarian algorithm finds the exact minimum for this model.
- Each item occupies one location. Size, matching zone (including blank zones), and entered load limits restrict destinations. Weight means the total stored load, using the same units as location limits.
- Missing item weight cannot qualify for a location with a load limit. Blank location limit means none entered; zero allows only zero load. Current rule violations are reported and may be corrected by a move.
- Unplaceable items stay in their current locations with warnings. Resolve those warnings before using the plan. Invalid rows reject the plan so occupied locations cannot silently become empty.
- Estimate walking, time and annual labor change. Download the move CSV, print all moves or save/open a JSON project. Browser saving reports failures.

CSV accepts comma, semicolon or tab separators, quoted fields, BOMs and Windows line endings. Numbers use dot decimals and grouped thousands. Templates include weight, zone and load limits. Tables show 100 rows per page.

Limits: 600 items and 1,200 locations because exact assignment has substantial processing cost. Larger inputs are rejected in full. Files are limited to 5 MiB and pasted text to 5,242,880 characters. This assumes a separate round trip per pick, one item per location, and every occupied location listed. Omitted inventory, routes, replenishment, move labor and shared shelf/rack loads are not modeled. Savings are estimates and can be negative when correcting a placement. Review product, load and storage requirements yourself. Data stays on this device unless you copy, print or save it.
