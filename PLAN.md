# Ride Pooling App

## What the app does

A location-based app that connects people travelling to the same destination, so they can share an auto or cab and split the cost.

## Platform

Phone app, React Native (Expo), written in TypeScript. Server: Node.js and Express. Database: PostgreSQL hosted on Supabase, accessed with Prisma.

## Version 1 is done when

- Users can sign up and log in.
- A user can create a ride request with all its details, and other users can see it.
- Someone who sees it can Request to join, or Ask a question first.
- They can chat with the creator.
- The creator accepts or rejects.

## Not in version 1

- Searching for nearby riders by location
- Setting a search radius on the map
- Government ID verification
- Fare splitting or showing prices

## Data

- User: id, name, gender, dateOfBirth, phoneNumber (unique), passwordHash
- Otp: id, phoneNumber, codeHash, expiresAt, attempts
- Ride: id, creatorId, pickupName, pickupLat, pickupLng, dropName, dropLat, dropLng, departFrom, departTo, vehicle, seats (free for others), status (open / full / cancelled)
- JoinRequest: id, rideId, userId, status (chatting / pending / accepted / rejected) One per user per ride.
- Message: id, joinRequestId, senderId, text, createdAt

## Rules

- Users never see each other's phone number (the server never sends it).
- Pickup and drop are chosen on Google Maps.
- No fare prices in version 1.
- Only the ride creator can accept or reject.
- Only the creator and that one requester can read their chat.
- Sign up is 18+ only.
- Test only with friends until block and report exist.

## Parts (build in this order)

- [x] 0. Setup
- [ ] 1. Sign up and log in
- [ ] 2. Three bottom tabs: Create, Rides, Profile
- [ ] 3. Create tab: make a ride request
- [ ] 4. Rides tab: see other rides and my rides
- [ ] 5. Request or Ask, then accept or reject, and show status
- [ ] 6. Chat
- [ ] 7. Profile tab: view and edit my details

## Flows

Write each one only when you reach that part.

### Part 0: Setup

Create the Supabase project, turn off its Data API, and put the connection string in the server's .env. Done when the phone app shows "ok" from the server and Prisma connects to Supabase.

### Part 1: Sign up

1. Screen shows "Sign Up" in bold, and below it "Already have an account? Click here to Login".
2. Page one: enter name, date of birth, gender. Tap Next.
3. Keep these in the app's memory for the next page.
4. Page two: enter phone number and password. Tap Create account.
5. Server checks: is the number already used? If yes, ask the user to log in.
6. If not, server creates an OTP that expires in 5 minutes. While building, print it in the server terminal instead of sending an SMS.
7. User enters the OTP.
8. Server checks: correct, not expired, fewer than 5 wrong tries.
9. Only now save the user (password hashed). User is logged in.

### Part 1: Log in

1. Enter phone number and password.
2. Number not found: ask the user to sign up.
3. Wrong password: show an error.
4. Correct: user is logged in. No OTP.