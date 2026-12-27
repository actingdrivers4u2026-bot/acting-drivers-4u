# Adding Google Maps later

## Today (free)
- Customers type pickup and drop freely. An area name inside the text (list: `src/data/areas.json`, Admin → Settings → Areas) gives its position.
- The admin's driver list is ordered by straight-line distance (`src/lib/nearby.ts`).

## When Maps is added
1. Google Cloud project with billing; an API key restricted to our site, with a daily quota and a budget alert.
2. On the pickup and drop boxes in `src/components/BookForm.tsx`, add Places Autocomplete **using session tokens**
   (min. 3 letters, about 0.3 s pause), and fetch only Essentials fields (address, location). Free typing stays possible.
3. Send the picked position with the booking and save it in `bookings.pickup_lat` / `pickup_lng`.
   The admin list already prefers these over the area position.
4. Optional: a map pin to adjust the pickup; a driver "I am here now" button for `drivers.base_lat` / `base_lng`.
5. Keep the area list as the fallback when Maps fails or the quota is used up.

Check before building: Google's current prices, and its terms on how long coordinates from Places may be stored.
