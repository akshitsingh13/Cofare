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
- [x] 1. Sign up and log in
- [x] 2. Three bottom tabs: Create, Rides, Profile
- [x] 3. Create tab: make a ride request
- [x] 4. Rides tab: see other rides and my rides
- [x] 5. Request or Ask, then accept or reject, and show status
- [x] 6. Chat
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

### Part 1.1: Date of Birth Selection
1. Instead of manually entering the date of birth, provide a button to open a calendar interface.
2. The calendar should allow the user to select the date, month, and year.
3. The selected date should be displayed in the DD-MM-YYYY format.
4. Use three separate fields for day, month, and year for better user experience.

### Part 1.2: Forget Password   
1. In the login page, add a "Forgot Password?" button.
2. Tap on the button, user should be taken to a new page where he can enter his phone number.
3. Server should generate a new OTP and send it to the user.
4. User enters the OTP and is able to reset his password. Generate a new random password for the user.
5. The new password should be displayed to the user after successful reset. And the user should be logged in with the new password.

### Part 1.2.1: Reset Password
1. After the OTP verification I dont want the server generating a new password i want the user to create a new password and confirm it by re typing it in a new feild below the password field
2. After the password and confirm password field has been filled tap on submit, this should reset the password and the user should be logged in with the new password.

### Part 1.3: Password Confirmation
1. While creating the password user should also view the password and retype it below to confirm the password

### Part 2: Bottom Navigation Bar
1. Create a bottom navigation bar with three tabs: Create, Rides, and Profile.
2. The Create tab should be the default tab after login 
3. For now each tab should show a simple text. Tapping on a tab should switch between them.

### Part 2.1: Floating Bar
1. The bottom navigation bar should be floating

### Part 3: Create a ride

Screen (in this order)
1. Pickup: tap the map to drop a pin, then type a short name
2. Drop: same as pickup
3. Date
4. Time: "from" and "to" (the same value means an exact time)
5. Vehicle: Auto or Cab
6. Seats free for others
7. "Create ride" button

On tap
1. App checks nothing is empty
2. Button is disabled until the server replies
3. App sends the details to the server
4. Server takes creatorId from the logged-in user, not from the app
5. Server checks the rules below
6. Save the ride with status "open"
7. Show "Ride created" and open it in the Rides tab

Server rules
- "from" is in the future, and at most 7 days ahead
- "to" is not before "from", and at most 2 hours after it
- Pickup and drop have valid coordinates and are not the same place
- Seats: Auto 1-2, Cab 1-3
- No other open ride by this user at an overlapping time

If something fails
- Show which field is wrong and keep what the user typed

### Part 3.1: Location Grant Access and By Default City
1. So i want that the user gives access to their location.
2. Based on that the by default city selected should be that city.
3. Based on the city selected the map should zoom into that city.
4. Provide a search bar to search for a different city.
5. Based on the city selected the pickup and drop locations should be within that city.
6. The maps UX experience is pretty bad it doesnt feel nice like we can only see the pin after clicking somwhere the pin should move along with the map and should also show the name of that location.

### Part 4: Rides tab

Find rides
- Shows other people's rides that are open and not yet over
- Soonest first, pull down to refresh
- Card: pickup → drop, date and time range, vehicle, seats left,
  creator's first name
- Tap a card: map with both pins, creator's name, age and gender
- Empty state: "No rides yet. Create one."

My rides
- Rides I created: status, and a Cancel button
- Rides I asked about or requested: status of my request

Server rules
- Only logged-in users can see rides
- Never send phone numbers or password hashes
- Send age, not date of birth
- Only the creator can cancel their ride

### Part 5: Request, accept, reject

Requester
1. Open ride details, tap "Request to join"
2. Status shows "pending" under My rides
3. Can withdraw while pending, or leave after being accepted

Creator
1. My rides shows the number of pending requests on each ride
2. Tap a ride to see each requester's name, age and gender
3. Tap Accept or Reject

Status changes
- pending → accepted or rejected (creator only)
- pending or accepted → withdrawn (requester only)

Server rules
- Cannot request your own ride
- One request per user per ride; no asking again after rejected
- Ride must be open and not yet over
- On Accept: check a seat is still free, inside a transaction
- When seats run out, ride becomes "full"
- If an accepted person leaves, ride becomes "open" again
- If the creator cancels, requesters see "ride cancelled"

### Part 6: Chat
1. When person 1 adds a request and person 2 can view it I want that there should be two buttons when we click the request. The first one is already there that is to "Request to join", the other button should be "ask a question". 
2. Tapping on "ask a question" opens a chat interface to communicate with the creator.
3. Only the creator and the person who asked the question can view and send messages in the chat. 
4. If the creator accepts the request, the chat should be locked for future messages. 
5. While chatting with the person, the interface should look like whatsapps but instead on top profile and name should be there and a tick or cross (icon buttons) to either accept or reject and the chat should be norma simple clean interface. 

### Part 7: Profile
### Part 7: Profile tab

Screen
- Name, gender, age
- My phone number (visible only to me)
- "Edit profile" button
- "Change password" button
- "Log out" button

Edit profile
- Can change: name, gender
- Cannot change: date of birth, phone number

Change password
1. Enter current password, then new password twice
2. Server checks the current one is correct
3. New password is at least 8 characters
4. Save it hashed

Log out
- Remove the saved login token from the phone
- Go back to the Sign Up screen

Server rules
- A user can view and edit only their own profile
- Take the user's id from the login token, never from the app
- Never return passwordHash