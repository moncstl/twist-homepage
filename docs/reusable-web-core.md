# Shared website contract: Markets, Property, Travel

A2UI 1.0 messages are produced by a deterministic local domain adapter and sent in-process. The browser implements Text, Column and Button from the Basic Catalog. Additional transports, catalogs and remote agent generation are not enabled.

- Locale is selected from a language pack by URL and browser preference. Preserve source language when a translation is unavailable. Dates, units and observations are structured rather than stored in translated prose.
- Site navigation declares parent, localized label and independent route in a manifest. Content does not choose the current screen by scroll position.
- The domain adapter maps stable object IDs and sourced edges into groups of items with kind, name, detail, source and href. Each domain validates allowable routes. The A2UI renderer consumes only generic component and data messages.
- One Source, Multi Use contract: a content record owns its stable ID, canonical URL, source and timestamp. Localized editions and card, article and distribution variants refer to the same ID. External publication requires a separately approved workflow.

| Domain | Entity IDs | Example relations | Facts to retain |
| --- | --- | --- | --- |
| Markets | Symbol, exchange, release | holding weight, sector, correlation | source, observation time, trading session |
| Property | Parcel, region, property | location, comparable transactions | asking vs completed price, registry source and date |
| Travel | Place, itinerary, route | transit, destination, nearby place | operator, timezone, service date, confirmed vs scheduled |

Only the market adapter is running. Other adapters, automatic channel distribution, and a complete translation of legacy content are not deployed. Use direct links, history, small screens, both languages, and stale/missing data as regression test cases.
