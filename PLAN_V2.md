# Cofare V2

V1 flows and rules in PLAN.md still apply.

## Done when
- I can search rides by radius on the map.
- Sign up sends a real OTP by SMS.
- A ride's fare can be entered and split.
- Picking and viewing locations is easy.

## Not in V2
- UI redesign (next version)
- In-app payments
- Route-overlap matching
- Government ID verification

## Parts (build in this order)
- [x] 1. Block and report
- [x] 2. Maps: open in Google Maps
- [x] 3. Maps: show my current location
- [x] 4. Maps: better place names
- [x] 5. Maps: search an address (To be reviewed later on)
- [x] 6. Fare splitting 
- [x] 7. Radius search (To be tested manually)
- [ ] 8. Real OTP (To be implemented later when I find a good provider)
- [x] 9. Safer chat

## Notes per part
### 1. Block and report
- Blocked users cannot see each other's rides, send requests or chat.
- A report saves who, whom, reason and time.

### 2. Open in Google Maps
- Button on ride details, using a Google Maps URL.
- Exact location only for the creator and accepted riders, if that rule is on.

### 3. Current location
- Ask permission. The app still works if the user says no.
- Shown on the phone only. Never sent to the server or logged.
- If the user chooses it as pickup, that pin is saved like any other.

### 4. Place names
- Tapping a shop or landmark on the map fills in its name (onPoiClick).
- Otherwise fill in the address, and let the user edit it.

### 5. Address search
- Type, tap Search, move the pin to the result, let the user adjust it.
- Start with expo-location geocodeAsync. No live suggestions yet.

### 6. Fare splitting
- Optional totalFare on Ride, in paise (whole number).
- Only the creator can set or edit it.
- Split between creator and accepted riders. Leftover paise go to the creator's share.
- Recalculate when someone joins or leaves.

### 7. Radius search
- Choose pickup, drop and a radius. Both ends must be within it.
- The server calculates the distance.

### 7.1 Reltime Map + Showing actvie rides near by
- What i want is that in the rides tab a map should also be displayed which can minimised and then a search radius would be shown on the map with the user being in the center of the circle, the radius can be increase or decreased by a slider eg, 1km 1.5km 2km ... etc. 
- it should show only the active rides in that circle  with a marker but should never show the exact location of the other user it should only show the marker of the pickup location and not the drop location
- it should also show the gender of the person who has posted the ride eg, male or female
- the marker when clicked should display the details of the ride.
- the marker should update in realtime as the user moves 
- the active ridesshould only be shown when the user clicks search in circle and if the user changes the slider it should remove all the active rides until the user presses scan again (it should not update in realtime)

### 8. Real OTP
- All sending goes through one sendOtp() function.
- Limit resends per number and per IP address.
- Keep the provider key in server/.env.

### 9. Safer chat
- Before acceptance: quick messages and answers only.
- Free chat: on mutual consent, or once the request is accepted.
- The server enforces this, not just the app.
- Quick messages are sent as an ID; the server holds the text.
- Warn on abusive words and phone numbers.
- Every chat has Report and Block.