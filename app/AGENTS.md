# Instructions for the agent

## About me
I am a student. I know React and React Native. I am learning backend and TypeScript.
I want to understand everything we build.

## Stack
- App: React Native with Expo, TypeScript
- Maps: react-native-maps
- Server: Node.js, Express, TypeScript
- Database: Supabase (PostgreSQL) with Prisma ORM 7 (NOT Prisma 8).
  Use the `prisma7` command, never `prisma` or `prisma orm init`.
- Supabase is used only as the database. The app talks to our server, never to Supabase.
- Login and OTP are our own code, not Supabase Auth.
- Folders: /app (phone app), /server (backend)

## How to work
- Read PLAN.md before doing anything.
- Work only on the part I name.
- Show a short plan first and wait for my approval.
- Do not run terminal commands. Give them to me and explain each one.
- Explain new concepts in simple words.
- After coding, list the files you changed, why, and how to test on my phone.
- Then ask me 2 questions to check that I understood.
- When there is a bug, give me a hint before the fix.
- When a part works, remind me to commit and tick it off in PLAN.md.

## TypeScript
- Keep types simple. Avoid advanced generics.
- Do not use `any` to silence an error.
- Explain each new type or type error in one or two lines.

## Security
- Check all input on the server, even if the app already checked it.
- Check that the logged-in user is allowed to do the action.
- Hash passwords. Never return passwordHash or another user's phoneNumber.
- Keep secrets in .env and keep .env out of git.
- Never put the database connection string or Supabase service key in the app.
- Keep the Supabase Data API off.

## Do not
- Add features that are not in PLAN.md.
- Change PLAN.md without asking me.
- Install a package without telling me why.